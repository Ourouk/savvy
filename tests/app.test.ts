// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import InputNumber from "primevue/inputnumber";
import App from "../src/App.vue";
import * as storage from "../src/storage";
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
function dom() {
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
  if (!File.prototype.text)
    File.prototype.text = function () {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsText(this);
      });
    };
}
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
    dom();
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
it("keeps the edit screen open when a save fails", async () => {
  dom();
  const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
  vi.spyOn(storage, "read").mockResolvedValue({ ...state, rev: 1 });
  const failed = vi
    .spyOn(storage, "write")
    .mockRejectedValue(Error("Another tab changed the wishlist."));
  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [[PrimeVue, { unstyled: true }]],
      stubs: { teleport: true },
    },
  });
  try {
    await vi.waitFor(() => expect(wrapper.text()).toContain("Add idea"));
    await wrapper
      .findAll("button")
      .find((b) => b.text().trim() === "Add idea")!
      .trigger("click");
    await vi.waitFor(() =>
      expect(
        wrapper.find('input[placeholder="What caught your eye?"]').exists(),
      ).toBe(true),
    );
    await wrapper
      .get('input[placeholder="What caught your eye?"]')
      .setValue("Jacket");
    await wrapper
      .findAll("button")
      .find((b) => b.text().trim() === "Save & reflect")!
      .trigger("click");
    await flushPromises();
    expect(wrapper.text()).not.toContain("Why do you want it?");
    expect(wrapper.text()).toContain("Product name");
    expect(alert.mock.calls[0][0]).toContain("Another tab");
    expect(failed).toHaveBeenCalledTimes(1);
  } finally {
    wrapper.unmount();
    vi.restoreAllMocks();
  }
});
it("merges legacy imports and surfaces write errors", async () => {
  dom();
  const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
  window.confirm = vi.fn(() => true);
  vi.spyOn(storage, "read").mockResolvedValue({ ...state, rev: 1 });
  const stored = vi
    .spyOn(storage, "write")
    .mockImplementation(async (s) => ({ ...s, rev: s.rev + 1 }));
  const legacy = [
    {
      id: item.id,
      name: "Jacket",
      url: "",
      notes: "old",
      price: 75,
      shipping: 0,
      checked: "2026-12-01",
      bought: "",
      offers: [],
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Lamp",
      url: "",
      notes: "legacy",
      price: 49.99,
      shipping: 0,
      checked: "2026-12-02",
      bought: "",
      offers: [],
    },
  ];
  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [[PrimeVue, { unstyled: true }]],
      stubs: { teleport: true },
    },
  });
  try {
    await vi.waitFor(() => expect(wrapper.text()).toContain("My wishlist"));
    const input = wrapper.get('input[type="file"]');
    const file = new File([JSON.stringify(legacy)], "old.json", {
      type: "application/json",
    });
    Object.defineProperty(input.element, "files", {
      value: [file],
      configurable: true,
    });
    await input.trigger("change");
    await vi.waitFor(() => expect(stored).toHaveBeenCalledTimes(1));
    const merged = stored.mock.calls[0][0];
    expect(merged.items).toHaveLength(2);
    expect(merged.items[0]).toEqual(item);
    expect(merged.items[1].name).toBe("Lamp");
    expect(merged.items[1].price).toBe(4999);
    stored.mockRejectedValue(Error("Another tab changed the wishlist."));
    Object.defineProperty(input.element, "files", {
      value: [file],
      configurable: true,
    });
    await input.trigger("change");
    await vi.waitFor(() =>
      expect(alert.mock.calls.at(-1)?.[0]).toContain("Another tab"),
    );
  } finally {
    wrapper.unmount();
    vi.restoreAllMocks();
  }
});
it("accepts precomputed totals and stays fast on large lists", () => {
  const now = Date.now();
  const sum = totals(state, date(new Date(now)));
  expect(assess(item, state, now, sum)).toEqual(assess(item, state, now));
  const big = {
    ...state,
    items: Array.from({ length: 5000 }, (_, k) => ({
      ...item,
      id: String(k).padStart(36, "0"),
      name: "Item " + k,
    })),
  };
  const t = performance.now();
  const start = totals(big, date(new Date(now)));
  const verdicts = big.items.map((i) => assess(i, big, now, start));
  expect(performance.now() - t).toBeLessThan(200);
  expect(verdicts).toHaveLength(5000);
});
