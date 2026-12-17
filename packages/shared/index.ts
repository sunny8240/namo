import { z } from "zod";
export const categories = [
  "Housing",
  "Groceries",
  "Transport",
  "Bills",
  "Shopping",
  "Dining",
  "Entertainment",
  "Subscriptions",
  "Health",
  "Other",
];
export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2);
export function iso(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const cash = (n: number) =>
  "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export function amount(text: string) {
  const v = text.trim().replace(/[₹, ]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(v))
    throw Error("Use a positive amount with up to two decimals.");
  return Math.round(Number(v) * 100);
}
const money = z.number().int().min(0).max(99999999999),
  short = z.string().max(150),
  id = z.string().min(1).max(100);
export const row = z.object({
  id,
  date: z.iso.date(),
  name: short.min(1),
  type: z.enum(["Income", "Expense", "Refund", "Transfer"]),
  cat: short,
  value: money.positive(),
  source: z.enum(["Manual", "PDF"]),
  ref: short.optional(),
});
export type Row = z.infer<typeof row>;
export const source = z.object({
  id,
  name: short.min(1),
  value: money.positive(),
  frequency: z.enum(["Monthly", "Annual", "Weekly", "Fortnightly"]),
});
export const monthly = (s: z.infer<typeof source>) =>
  Math.round(
    (s.value *
      { Monthly: 12, Annual: 1, Weekly: 52, Fortnightly: 26 }[s.frequency]) /
      12,
  );
const limits = z.record(short, money);
export const profile = z.object({
  name: short,
  age: short,
  job: short,
  role: short,
  payday: short,
  priority: short,
  challenge: short,
  sources: z.array(source).max(30),
  planned: limits,
  savings: money,
  debt: money,
  emi: money,
  bills: money,
  reserve: money,
});
export const goal = z.object({
  id,
  name: short.min(1),
  target: money.positive(),
  date: z.iso.date(),
  entries: z
    .array(z.object({ date: z.iso.date(), value: money.positive() }))
    .max(300),
});
export const space = z.object({
  profile,
  step: z.number().int().min(0).max(6),
  ready: z.boolean(),
  rows: z.array(row).max(4000),
  imports: z.array(short).max(500),
  budgets: z.record(z.string().regex(/^\d{4}-\d\d$/), limits),
  goals: z.array(goal).max(100),
  threads: z
    .array(
      z.object({
        id,
        messages: z
          .array(z.object({ user: z.boolean(), text: z.string().max(1800) }))
          .max(100),
      }),
    )
    .max(50),
  prefs: z.object({
    budget: z.boolean(),
    saving: z.boolean(),
    summary: z.boolean(),
    alerts: z.boolean(),
  }),
  alerts: z.array(short).max(600),
});
export type Space = z.infer<typeof space>;
export type Profile = Space["profile"];
export type Goal = Space["goals"][number];
export function blank(): Space {
  return {
    profile: {
      name: "",
      age: "",
      job: "",
      role: "",
      payday: "",
      priority: "",
      challenge: "",
      sources: [],
      planned: {},
      savings: 0,
      debt: 0,
      emi: 0,
      bills: 0,
      reserve: 0,
    },
    step: 0,
    ready: false,
    rows: [],
    imports: [],
    budgets: {},
    goals: [],
    threads: [],
    prefs: { budget: false, saving: false, summary: false, alerts: false },
    alerts: [],
  };
}
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export function summary(s: Space, period: string, today = iso()) {
  const p = s.profile,
    rows = s.rows.filter((r) => r.date.startsWith(period)),
    by: Record<string, number> = {};
  let income = 0,
    spent = 0;
  for (const r of rows) {
    if (r.type === "Income") income += r.value;
    if (r.type === "Expense" || r.type === "Refund") {
      const v = r.type === "Refund" ? -r.value : r.value;
      spent += v;
      by[r.cat] = (by[r.cat] || 0) + v;
    }
  }
  const expected = sum(p.sources.map(monthly)),
    plan = { ...p.planned, Debt: p.emi, Commitments: p.bills };
  const unpaid = sum(
    Object.entries(plan).map(([k, v]) =>
      Math.max(0, v - Math.max(0, by[k] || 0)),
    ),
  );
  const net = income - spent,
    projected = Math.max(expected, income) - spent - unpaid - p.reserve;
  const [y, m] = period.split("-").map(Number),
    days =
      period < today.slice(0, 7)
        ? 0
        : new Date(y, m, 0).getDate() -
          (period === today.slice(0, 7) ? Number(today.slice(-2)) - 1 : 0);
  const largest = Object.keys(by)
    .filter((k) => by[k] > 0)
    .sort((a, b) => by[b] - by[a])[0];
  return {
    income,
    expected,
    spent,
    net,
    by,
    unpaid,
    reserve: p.reserve,
    projected,
    days,
    daily: allowance(projected, days),
    largest,
  };
}
export const allowance = (left: number, days: number) =>
  days > 0 ? Math.max(0, Math.floor(left / days)) : 0;
export function simulate(
  s: Space,
  period: string,
  value: number,
  today = iso(),
) {
  const a = summary(s, period, today),
    after = a.projected - value;
  return { before: a.projected, after, daily: allowance(after, a.days) };
}
export function importRows(s: Space, hash: string, rows: Row[]) {
  if (s.imports.includes(hash))
    throw Error("Already imported. No changes made.");
  if (!rows.length) throw Error("Select at least one row.");
  return space.parse({
    ...s,
    imports: [...s.imports, hash],
    rows: [...rows, ...s.rows],
  });
}
export const same = (r: Row, t: Row) =>
  r.date === t.date && r.value === t.value && r.type === t.type;
export function insight(s: Space, period: string) {
  const a = summary(s, period),
    limits = s.budgets[period] || {};
  for (const [cat, v] of Object.entries(limits)) {
    const spent = cat === "Total" ? a.spent : a.by[cat] || 0;
    if (spent > v)
      return (
        cat +
        " is " +
        cash(spent - v) +
        " over budget. Review those payments together."
      );
  }
  if (!a.largest) return "Add a payment to see your biggest spending category.";
  return (
    a.largest +
    " leads this month at " +
    cash(a.by[a.largest]) +
    ". Tap to explore your activity."
  );
}
export const topics = [
  "overview",
  "purchase",
  "category",
  "budget",
  "goals",
  "subscriptions",
  "largest",
  "commitments",
  "help",
] as const;
export type Topic = (typeof topics)[number];
export function answer(
  s: Space,
  period: string,
  q: string,
  history: string[],
  intent?: Topic,
) {
  const a = summary(s, period),
    low = q.toLowerCase(),
    c = categories.find((x) => low.includes(x.toLowerCase())),
    num = q.match(/\d[\d,]*(?:\.\d{1,2})?/),
    wasBuy = history
      .slice(-2)
      .some((t) => /buy|afford|purchase|spend|instead/i.test(t));
  if (
    num &&
    (/buy|afford|purchase|spend|instead|what about/i.test(q) ||
      wasBuy ||
      intent === "purchase")
  ) {
    const v = amount(num[0]),
      r = simulate(s, period, v);
    return (
      "At " +
      cash(v) +
      ", your estimate moves from " +
      cash(r.before) +
      " to " +
      cash(r.after) +
      ". " +
      (r.after < 0
        ? "That exceeds your current plan. Try a lower amount."
        : "Daily room would be " + cash(r.daily) + ".") +
      " No purchase recorded."
    );
  }
  if (/subscription/i.test(q) || intent === "subscriptions")
    return (
      "Subscriptions recorded this month: " +
      cash(a.by.Subscriptions || 0) +
      ". Check recurring charges in Activity."
    );
  if (c)
    return (
      c +
      " totals " +
      cash(a.by[c] || 0) +
      " this month. " +
      (s.budgets[period]?.[c] != null
        ? "Budget: " + cash(s.budgets[period][c]) + "."
        : "You can set a limit in Plan.")
    );
  if (/largest|most|where|reduce/i.test(q) || intent === "largest")
    return a.largest
      ? "Your highest category is " +
          a.largest +
          " at " +
          cash(a.by[a.largest]) +
          ". Review these entries in Activity."
      : "I need expense records to compare categories.";
  if (/goal|sav/i.test(q) || intent === "goals")
    return (
      "Monthly savings set aside in the plan: " +
      cash(a.reserve) +
      ". " +
      s.goals
        .slice(0, 4)
        .map(
          (g) =>
            g.name +
            " " +
            cash(sum(g.entries.map((e) => e.value))) +
            " of " +
            cash(g.target),
        )
        .join(" · ")
    );
  if (/budget/i.test(q) || intent === "budget") {
    const limit = s.budgets[period]?.Total;
    return limit == null
      ? "Set a total budget in Plan first."
      : "Your spending budget has " + cash(limit - a.spent) + " remaining.";
  }
  if (/commit|bill|debt/i.test(q) || intent === "commitments")
    return (
      "Estimated obligations left: " +
      cash(a.unpaid) +
      ". Your monthly debt payment plan is " +
      cash(s.profile.emi) +
      "."
    );
  if (/afford|buy|purchase/i.test(q) || intent === "purchase")
    return "What price in rupees should I check?";
  if (intent === "help")
    return "Can you specify a spending category, a purchase amount or a savings goal?";
  return (
    "Recorded income " +
    cash(a.income) +
    ", spending " +
    cash(a.spent) +
    ", net " +
    cash(a.net) +
    ". With expected income, remaining plans and savings, your estimated room is " +
    cash(a.projected) +
    "."
  );
}
