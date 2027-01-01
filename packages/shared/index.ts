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
          .array(
            z.object({
              user: z.boolean(),
              text: z.string().max(1800),
              entryId: id.optional(),
            }),
          )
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
export const privateMessage = (text: string) =>
  /\b(?:otp|pin|cvv|password|ifsc|debited|credited|refno|a\/c)\b|\d{10,}|(?:\d[ -]?){13,}/i.test(
    text,
  );

function categoryFor(q: string) {
  const aliases: Record<string, RegExp> = {
    Dining: /\b(food|coffee|caf[eé]|dinner|lunch|eating out|khana)\b/i,
    Housing: /\brent\b/i,
    Transport: /\b(cab|fuel|petrol)\b/i,
    Groceries: /\bgrocery\b/i,
    Subscriptions: /\bsubscription\b/i,
  };
  return categories.find(
    (c) => new RegExp("\\b" + c + "\\b", "i").test(q) || aliases[c]?.test(q),
  );
}

const buying =
  /\b(afford|buy|purchase|can i spend(?=\s*(?:₹|rs|inr|\d))|if i spend|spend .*instead|kharid|khareed)\b/i;
const alternative =
  /^(?:what (?:if|about) |how about |instead |aur )?(?:₹|rs\.?|inr)?\s*[\d,.]+k?(?: instead)?[?.!]*$/i;
const expense =
  /^(?:i (?:just )?)?(?:spent|paid|bought)\b|^(?:add|record|log) (?:an? )?expense\b/i;

function price(q: string) {
  const corrected = q.split(/\b(?:no wait|actually|i mean|sorry)\b/i).at(-1)!;
  if (/\d\s*[-–/]\s*\d|\d\.\d+\.\d/.test(corrected)) return;
  const numbers = corrected
    .match(/[\d,]+(?:\.\d+)?k?/gi)
    ?.filter((x) => /\d/.test(x));
  if (
    numbers?.length !== 1 ||
    /[-−]\s*₹?\s*\d|\d\s*(?:lakh|crore|thousand|million|hundred|%|usd)|[$€£]|(?:^|[^\d])\.\d|\.\d{3}|\d[a-jl-z]|\dk[a-z]|\d\s+(?:k|kg|kilograms?|g|km|litres?|items?|units?|months?|days?|years?|pieces?)\b/i.test(
      corrected,
    )
  )
    return;
  const token = numbers[0];
  if (
    !/^(?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?k?$/i.test(
      token,
    )
  )
    return;
  try {
    const value =
      amount(token.replace(/k$/i, "")) * (/k$/i.test(token) ? 1000 : 1);
    if (value > 0 && value <= 99999999999) return value;
  } catch {
    return;
  }
}

export type ChatResult = {
  reply: string;
  action?: "plan" | "activity" | "simulate" | "expense";
  value?: number;
  category?: string;
  description?: string;
  unknown?: boolean;
};
export function chat(
  s: Space,
  period: string,
  input: string,
  history: string[] = [],
  intent?: Topic,
  classifiedCategory?: string,
): ChatResult {
  const q = input.trim(),
    prev = history.at(-1) || "",
    a = summary(s, period);
  if (privateMessage(q))
    return {
      reply:
        "Please remove bank messages and private codes. Enter just the amount and description.",
    };
  if (/\b(last month|yesterday|last week|this week|today|last year)\b/i.test(q))
    return {
      reply:
        "I can check one full month at a time. Select the month above and ask again.",
    };
  const cat =
    categoryFor(q) ||
    (/^(?:and |what about )?(?:how much )?(?:is )?(?:left|remaining|budget|its limit|how much more)\b/i.test(
      q,
    )
      ? categoryFor(prev)
      : undefined) ||
    classifiedCategory;
  const value = price(q);
  if (expense.test(q) && !q.endsWith("?")) {
    if (!value)
      return {
        reply:
          "What did you spend? Include one price, for example “I spent ₹450 on dinner”.",
      };
    return {
      reply: `Review ${cash(value)}${cat ? " for " + cat : ""} before saving. Nothing has been recorded.`,
      action: "expense",
      value,
      category: cat,
      description: q
        .match(
          /\b(?:on|for)\s+([^,!.?]+?)(?:\s+(?:no wait|actually|sorry)\b|[,!.?]|$)/i,
        )?.[1]
        ?.trim()
        .slice(0, 150),
    };
  }
  if (
    buying.test(q) ||
    (alternative.test(q) &&
      [...history]
        .reverse()
        .find((t) => !alternative.test(t))
        ?.match(buying)) ||
    intent === "purchase"
  ) {
    if (!value) return { reply: "What single price in rupees should I check?" };
    const after = a.projected - value;
    return {
      reply:
        (after < 0
          ? `That’s ${cash(-after)} over your plan.`
          : `You’d have ${cash(after)} left in your plan.`) +
        ` Before this purchase: ${cash(a.projected)}. Price: ${cash(value)}.` +
        (a.expected > a.income ? " This includes expected income." : "") +
        " Nothing was recorded.",
      action: "simulate",
      value,
    };
  }
  if (/\b(most|largest|biggest|highest)\b/i.test(q) || intent === "largest")
    return {
      reply: a.largest
        ? `${a.largest} is your biggest expense category at ${cash(a.by[a.largest])}.`
        : "No positive expenses to compare yet.",
      action: "activity",
    };
  if (cat || intent === "subscriptions") {
    const key = cat || "Subscriptions",
      spent = a.by[key] || 0,
      limit = s.budgets[period]?.[key];
    return {
      reply:
        `${key}: ${cash(spent)} net spending.` +
        (limit == null
          ? " No limit set."
          : ` ${cash(Math.abs(limit - spent))} ${spent > limit ? "over budget" : "left"} of ${cash(limit)}.`),
      action: limit == null ? "plan" : "activity",
    };
  }
  if (/\bbudget\b/i.test(q) || intent === "budget") {
    const limit = s.budgets[period]?.Total;
    return {
      reply:
        limit == null
          ? "No total budget set yet."
          : `${cash(Math.abs(limit - a.spent))} ${a.spent > limit ? "over budget" : "left in your budget"}.`,
      action: "plan",
    };
  }
  if (/\b(spending more than i earn|spend more than i earn)\b/i.test(q))
    return {
      reply:
        a.net < 0
          ? "Yes. Spending exceeds recorded income by " + cash(-a.net) + "."
          : "No. Recorded income minus spending is " + cash(a.net) + ".",
      action: "activity",
    };
  if (/\b(goal\w*|sav\w*|bachat)\b/i.test(q) || intent === "goals")
    return {
      reply:
        `Planned savings: ${cash(a.reserve)} per month. ` +
        (s.goals
          .slice(0, 4)
          .map(
            (g) =>
              g.name +
              ": " +
              cash(sum(g.entries.map((e) => e.value))) +
              " of " +
              cash(g.target),
          )
          .join(" · ") || "No savings goals yet."),
      action: "plan",
    };
  if (
    /\b(commitments?|debt|emi|obligations?)\b/i.test(q) ||
    intent === "commitments"
  )
    return {
      reply: `Unpaid plans: ${cash(a.unpaid)}. Monthly debt payment plan: ${cash(s.profile.emi)}.`,
      action: "plan",
    };
  if (
    /\b(left|remaining|balance|available|bacha|bache|overview|summary|income|earn|spent|spending|spend|kharcha|net|kitna)\b/i.test(
      q,
    ) ||
    intent === "overview"
  )
    return {
      reply:
        (a.projected < 0
          ? `Projected shortfall: ${cash(-a.projected)}.`
          : `Estimated room to spend: ${cash(a.projected)}.`) +
        ` Recorded income: ${cash(a.income)}. Net spending: ${cash(a.spent)}.` +
        (a.expected > a.income
          ? ` Includes ${cash(a.expected - a.income)} in expected income beyond receipts.`
          : "") +
        ` Unpaid plans: ${cash(a.unpaid)}. Savings reserved: ${cash(a.reserve)}.`,
      action: "activity",
    };
  return {
    reply: "Do you want to check spending, a budget or a purchase price?",
    unknown: true,
  };
}

export function answer(
  s: Space,
  period: string,
  q: string,
  history: string[],
  intent?: Topic,
) {
  return chat(s, period, q, history, intent).reply;
}

// The previous reply carries the month in both legacy and updated threads.
export function recentQuestions(
  messages: { user: boolean; text: string }[],
  period: string,
) {
  const history: string[] = [];
  for (let i = messages.length - 1; i > 0 && history.length < 4; i -= 2) {
    const reply = messages[i],
      question = messages[i - 1];
    if (reply.user || !question.user || !reply.text.startsWith(period + " "))
      break;
    history.unshift(question.text);
  }
  return history;
}

// Parse only explicit bank amounts. Never persist the raw SMS, account or reference.
export function bankDraft(text: string): Partial<Row> | undefined {
  if (
    /\b(?:otp|pin|password|cvv|failed|declined|reversed|pending)\b/i.test(text)
  )
    return;
  const matches = [
    ...text.matchAll(
      /\b(debited|credited)\s*(?:by|for|with|of)?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)(?![\d.])/gi,
    ),
  ];
  if (matches.length !== 1) return;
  const [, verb, raw] = matches[0];
  if (
    !/^(?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(
      raw,
    )
  )
    return;
  const day = text.match(
    /\b(\d{1,2})(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(\d{2}|\d{4})\b/i,
  );
  const date = day
    ? [
        day[3].padStart(4, "20"),
        String(
          1 +
            "jan feb mar apr may jun jul aug sep oct nov dec"
              .split(" ")
              .indexOf(day[2].toLowerCase()),
        ).padStart(2, "0"),
        day[1].padStart(2, "0"),
      ].join("-")
    : undefined;
  try {
    const value = amount(raw);
    if (!value) return;
    return {
      value,
      type: verb.toLowerCase() === "debited" ? "Expense" : "Income",
      name: "Bank payment",
      cat: "Other",
      date: z.iso.date().safeParse(date).success ? date : undefined,
    };
  } catch {
    return;
  }
}

export const receiptDraft = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((v) => !privateMessage(v)),
    value: z.number().int().positive().max(99999999999),
    cat: z.string().refine((c) => categories.includes(c)),
    date: z.iso.date().optional(),
  })
  .strict();
