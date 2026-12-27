import { z } from "zod";
export const cats = [
  "Housing",
  "Food",
  "Transport",
  "Bills & subscriptions",
  "Savings",
  "Safety margin",
  "Other",
];
export const profiles = ["Relaxed", "Balanced", "Mindful"];
export const reasons = ["Need", "Replacement", "Upgrade", "Pleasure"];
export const duration = ["Today", "A few days", "Weeks", "Months"];
export const uses = ["Once", "Occasionally", "Weekly", "Daily"];
export const similar = ["No", "Something similar", "Yes"];
export const types = [
  "General",
  "Clothing",
  "Beauty",
  "Electronics",
  "Home",
  "Hobbies",
  "Books",
  "Collectibles",
];
export const prompts = [
  "Would you still want it without a discount?",
  "Does it go with clothes you already own?",
  "Have you finished your current equivalent?",
  "Does it solve a limitation of your current device?",
  "Do you already have a place for it?",
  "Is this a hobby you already practise?",
  "Do you expect to read it this month?",
  "Would you want it without a limited release?",
];
export const questions = (type: string) => [
  { q: "Why do you want it?", options: reasons },
  { q: "How long have you wanted it?", options: duration },
  { q: "How often will you use it?", options: uses },
  { q: "Do you own an equivalent?", options: similar },
  { q: prompts[types.indexOf(type)], options: ["Yes", "Unsure", "No"] },
];
const cash = z.number().int().min(0).max(999999999);
const url = z.union([
  z.literal(""),
  z
    .url({ protocol: /^https$/ })
    .max(4096)
    .refine((u) => {
      const x = new URL(u);
      return !x.username && !x.password;
    }),
]);
const budget = z
  .object({
    income: cash.positive(),
    expenses: z.array(cash).length(cats.length),
    mode: z.number().int().min(0).max(2),
  })
  .refine((b) => b.income >= b.expenses.reduce((a, v) => a + v, 0));
export type Budget = z.infer<typeof budget>;
const answer = z.number().int().min(0).max(3);
const product = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(300),
    type: z.enum(types),
    url,
    price: cash.nullable(),
    shipping: cash.nullable(),
    notes: z.string().max(8000),
    created: z.number().int().nonnegative(),
    answers: z
      .tuple([answer, answer, answer, answer.max(2), answer.max(2)])
      .optional(),
    reflected: z.number().int().nonnegative().optional(),
    state: z.enum(["wish", "bought", "archive"]),
    bought: z.iso.date().optional(),
    paid: cash.optional(),
    review: z.string().max(200).optional(),
  })
  .refine((i) => i.state !== "bought" || (i.bought && i.paid != null));
export type Item = z.infer<typeof product>;
export const schema = z
  .object({
    rev: z.number().int().nonnegative(),
    budget: budget.nullable(),
    items: z.array(product).max(10000),
  })
  .refine((s) => new Set(s.items.map((x) => x.id)).size === s.items.length);
export type State = z.infer<typeof schema>;
export const empty = (): State => ({ rev: 0, budget: null, items: [] });
export const newItem = (): Item => ({
  id: crypto.randomUUID(),
  name: "",
  type: "General",
  url: "",
  notes: "",
  price: null,
  shipping: null,
  created: Date.now(),
  state: "wish",
});
export const allowance = (b: Budget): number =>
  b.income - b.expenses.reduce((a, v) => a + v, 0);
export const money = (n: number | null) =>
  n == null
    ? "Unknown"
    : new Intl.NumberFormat("en-IE", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: n % 100 ? 2 : 0,
      }).format(n / 100);
export const ratio = (n: number | null, d: number) =>
  !d || n == null ? "—" : Number(((n * 100) / d).toFixed(1)) + "%";
export const date = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const cost = (i: Item) =>
  i.price == null ? null : i.price + (i.shipping ?? 0);
export const label = (i: Item) =>
  (i.price != null && i.shipping == null ? "≥ " : "") + money(cost(i));
export function totals(s: State, day = date()) {
  const limit = s.budget ? allowance(s.budget) : 0;
  const spent = s.items
    .filter(
      (i) => i.state === "bought" && i.bought?.slice(0, 7) === day.slice(0, 7),
    )
    .reduce((a, i) => a + (i.paid ?? 0), 0);
  return { limit, spent, left: limit - spent };
}
export function delay(i: Item, b: Budget) {
  const n = cost(i);
  if (!i.answers || n === null || !allowance(b) || b.mode === 0) return 0;
  const f = n / allowance(b),
    [reason, time, , duplicate, fit] = i.answers;
  let h = f < 0.05 ? 0 : f < 0.15 ? 12 : f < 0.3 ? 24 : f < 0.5 ? 72 : 168;
  if (time >= 2) h /= 2;
  if (reason === 1 && duplicate === 0) h /= 2;
  if (time === 0 && (duplicate === 2 || fit === 2)) h += 24;
  return Math.round(h * (b.mode === 2 ? 1.5 : 1));
}
export function assess(
  i: Item,
  s: State,
  now = Date.now(),
  sum = totals(s, date(new Date(now))),
): [string, string] {
  const { limit, left } = sum,
    n = cost(i);
  const a = i.answers;
  const until =
    (i.reflected ?? 0) + (s.budget ? delay(i, s.budget) : 0) * 3600000;
  if (n == null) return ["Check price", "Add the price to see how this fits."];
  if (n > left)
    return [
      "Save up",
      money(n - left) +
        " above this month’s remaining budget." +
        (limit > 0
          ? " At the full monthly allowance, that gap takes " +
            Math.ceil((n - left) / limit) +
            " more month(s) to cover."
          : ""),
    ];
  if (i.shipping == null)
    return ["Check shipping", "Confirm delivery costs before deciding."];
  if (!a)
    return ["Reflect", "Answer five quick questions to weigh this purchase."];
  if (until > now)
    return [
      "Wait",
      "Revisit " +
        new Date(until).toLocaleString("en-GB", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }) +
        ". You can still decide sooner.",
    ];
  if (a[3] === 2 && a[0] !== 1 && a[2] < 2)
    return [
      "Reconsider",
      "You already own an equivalent and expect occasional use. What would this add?",
    ];
  if (a[4] === 2 && a[1] === 0)
    return [
      "Reconsider",
      "This caught your eye today and may be a poor fit. Give it another look later.",
    ];
  if (n > left / 2)
    return [
      "Consider carefully",
      "This uses more than half of what’s left. You’d have " +
        money(left - n) +
        " for other wishes.",
    ];
  return [
    "Fits your budget",
    "You’d have " +
      money(left - n) +
      " left. " +
      (a[0] === 3
        ? "Enjoyment counts too."
        : "Check the exact model and delivered price."),
  ];
}
const legacy = z.array(
  z.object({
    id: z.uuid(),
    name: z.string(),
    url,
    notes: z.string(),
    price: z.number().nullable(),
    shipping: z.number().nullable(),
    checked: z.iso.date(),
    bought: z.literal(""),
    offers: z.array(z.unknown()).length(0),
  }),
);
const toCents = (v: number | null) => (v == null ? null : Math.round(v * 100));
export function readBackup(raw: unknown): State {
  if (Array.isArray(raw))
    return schema.parse({
      ...empty(),
      items: legacy
        .parse(raw)
        .map((x) => ({
          ...newItem(),
          id: x.id,
          name: x.name,
          url: x.url,
          notes: x.notes,
          price: toCents(x.price),
          shipping: toCents(x.shipping),
          created: Date.parse(x.checked),
        })),
    });
  z.object({ format: z.literal("savvy-1") }).parse(raw);
  return schema.parse(raw);
}
