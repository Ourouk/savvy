// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import InputNumber from "primevue/inputnumber";
import App from "../src/App.vue";
import { read, write } from "../src/storage";
import {
  newItem,
  assess,
  date,
  totals,
  readBackup,
  empty,
  delay,
} from "../src/model";
const budget = {
  income: 110000,
  expenses: [40000, 20000, 6000, 9000, 15000, 5000, 0],
  mode: 1,
};
const item = { ...newItem(), price: 7500, shipping: 0, name: "Jacket" };
const state = { ...empty(), budget, items: [item] };
it("handles affordability, unknown costs, reflection and a budget reset", () => {
  expect(totals(state).left).toBe(15000);
  expect(assess({ ...item, shipping: null }, state)[0]).toBe("Check shipping");
  expect(assess({ ...item, price: 16000 }, state)[0]).toBe("Save up");
  const now = Date.now();
  const wish = {
    ...item,
    answers: [0, 1, 2, 0, 0],
    reflected: now,
  } as typeof item;
  expect(delay(wish, budget)).toBe(168);
  expect(assess(wish, state, now)[0]).toBe("Wait");
  expect(assess(wish, state, now + 169 * 3600000)[0]).toBe("Fits your budget");
  expect(delay(wish, { ...budget, mode: 0 })).toBe(0);
  const paid = {
    ...state,
    items: [
      { ...item, state: "bought" as const, paid: 6450, bought: "2026-12-25" },
    ],
  };
  expect(totals(paid, "2026-12-31").left).toBe(8550);
  expect(totals(paid, "2027-01-01").left).toBe(15000);
});
it("round trips the backup and rejects hostile links", () => {
  expect(readBackup({ ...state, format: "savvy-1" })).toEqual(state);
  expect(() =>
    readBackup({
      ...state,
      format: "savvy-1",
      items: [{ ...item, url: "javascript:alert(1)" }],
    }),
  ).toThrow();
});
it(
  "sets the allowance and stores an idea and purchase locally",
  { timeout: 15000 },
  async () => {
    window.scrollTo = vi.fn();
    window.matchMedia = vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as any;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const wrapper = mount(App, {
      attachTo: document.body,
      global: {
        plugins: [[PrimeVue, { unstyled: true }]],
        stubs: { teleport: true },
      },
    });
    const click = async (label: string) => {
      const b = wrapper
        .findAll("button")
        .filter((v) => v.text().trim() === label)
        .at(-1);
      expect(
        b,
        "Button missing " + label + " " + wrapper.text().slice(-300),
      ).toBeDefined();
      await b!.trigger("click");
      await flushPromises();
    };
    const fill = async (n: number, value: number) => {
      wrapper
        .findAllComponents(InputNumber)
        [n].vm.$emit("update:modelValue", value);
      await flushPromises();
    };
    await vi.waitFor(() => expect(wrapper.text()).toContain("Monthly income"));
    await fill(0, 1100);
    await click("Continue");
    const icons = wrapper.findAll(".expense-icon");
    expect(icons).toHaveLength(7);
    expect(icons[0].text()).toBe("🏠⚡💧");
    await fill(0, 950);
    expect(wrapper.text()).toContain("€150");
    await click("Continue");
    await click("Save budget");
    await vi.waitFor(() => expect(wrapper.text()).toContain("My wishlist"));
    await click("Add idea");
    await vi.waitFor(
      () =>
        expect(
          wrapper.find('input[placeholder="What caught your eye?"]').exists(),
        ).toBe(true),
      { timeout: 4000 },
    );
    await wrapper
      .get('input[placeholder="What caught your eye?"]')
      .setValue("Jacket");
    await fill(0, 55);
    await fill(1, 0);
    await click("Save & reflect");
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain("Why do you want it?"),
    );
    await click("Need");
    await click("Weeks");
    await click("Weekly");
    await wrapper.findAll("fieldset")[3].get("button").trigger("click");
    await wrapper.findAll("fieldset")[4].get("button").trigger("click");
    await vi.waitFor(() =>
      expect(
        wrapper
          .findAll("button")
          .find((v) => v.text() === "See assessment")
          ?.attributes("disabled"),
      ).toBeUndefined(),
    );
    await click("See assessment");
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain("Days of allowance"),
    );
    await click("Compare & buy");
    expect(wrapper.get("a").attributes("href")).toContain("idealo.de");
    await fill(0, 53);
    await vi.waitFor(() =>
      expect(
        wrapper
          .findAll("button")
          .find((v) => v.text() === "Record purchase")
          ?.attributes("disabled"),
      ).toBeUndefined(),
    );
    await click("Record purchase");
    await vi.waitFor(() => expect(wrapper.text()).toContain("€97"));
    const saved = await read();
    expect(saved.items[0].bought).toBe(date());
    expect(saved.items[0].paid).toBe(5300);
    await expect(write(state)).rejects.toThrow("Another tab");
    wrapper.unmount();
  },
);
