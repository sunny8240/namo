import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  answer,
  chat,
  bankDraft,
  recentQuestions,
  blank,
  importRows,
  simulate,
  summary,
  amount,
  monthly,
  space,
  type Row,
} from "@nemo/shared";
import { parseLines } from "@nemo/shared/parse";
import { localPdf } from "../apps/mobile/src/offlinePdf";
import { extract } from "../apps/api/src/pdf";
import { createApp, type Repository } from "../apps/api/src/index";
const bytes = readFileSync("kit/Nemo_Demo_Statement.pdf");
const expected = JSON.parse(readFileSync("kit/expected.json", "utf8"));
const month = "2026-12",
  today = "2026-12-17";
const sample = localPdf(bytes);
function compare(rows: Row[]) {
  assert.deepEqual(
    rows.map(({ name, date, value, type }) => ({
      date,
      description: name,
      amountPaise: value,
      type: type.toLowerCase(),
    })),
    expected,
  );
}
test("Offline import matches all eight rows", () => compare(sample.rows));
test("PDF.js import gives same rows and rendered page", async () => {
  const data = await extract(bytes);
  compare(data.rows);
  assert.equal(data.hash, sample.hash);
  assert.ok(data.preview.startsWith("data:image/png;base64,"));
  assert.equal(data.skipped, 0);
});
test("CR and DR layout ignores last balance", () => {
  const input = [
    "01/12/2026 Salary 10,000.00 CR 21,000.00",
    "02/12/2026 Metro 250.00 DR 20,750.00",
  ];
  const r = parseLines(input.map((t) => [{ x: 0, y: 0, t }]));
  assert.deepEqual(
    r.rows.map((i) => [i.date, i.value, i.type]),
    [
      ["2026-12-01", 1000000, "Income"],
      ["2026-12-02", 25000, "Expense"],
    ],
  );
});
test("Invalid upload and reimport rejected", async () => {
  await assert.rejects(extract(Buffer.from("no")));
  assert.throws(() => localPdf(new Uint8Array()));
  assert.throws(() => importRows(data, sample.hash, sample.rows));
});
const data = importRows(blank(), sample.hash, sample.rows);
data.profile.reserve = 1000000;
data.profile.sources = [
  { id: "sal", name: "Salary", value: 5000000, frequency: "Monthly" },
];
data.profile.planned.Housing = 1200000;
test("Plan offsets paid housing and does not double salary", () => {
  const r = summary(data, month, today);
  assert.deepEqual(
    [r.income, r.spent, r.net, r.projected, r.days, r.daily, r.unpaid],
    [5000000, 2500000, 2500000, 1500000, 15, 100000, 0],
  );
});
test("Editing a category updates its breakdown", () => {
  const edit = structuredClone(data);
  edit.rows[7].cat = "Other";
  assert.equal(summary(edit, month).by.Other, 100000);
  assert.equal(summary(edit, month).net, 2500000);
});
test("Purchase alternatives do not mutate actual payments", () => {
  assert.equal(simulate(data, month, 400000, today).after, 1100000);
  assert.equal(simulate(data, month, 250000, today).after, 1250000);
  assert.equal(data.rows.length, 8);
  assert.match(
    answer(data, month, "What about 2500 instead?", ["Can I afford 4000?"]),
    /12,500/,
  );
});
test("Refund, transfer, unpaid spending, deficit and boundary", () => {
  const e = structuredClone(data);
  e.rows.push(
    { ...e.rows[7], id: "new", type: "Refund" },
    { ...e.rows[3], id: "manual", type: "Transfer" },
  );
  e.profile.bills = 2000000;
  const a = summary(e, month, today);
  assert.equal(a.spent, 2400000);
  assert.equal(a.daily, 0);
  assert.equal(a.projected, -400000);
  assert.equal(summary(e, "2024-02", "2024-02-01").days, 29);
  assert.equal(summary(e, "2027-01", today).income, 0);
});
test("Amounts and periodic conversion", () => {
  assert.equal(amount("₹1,25,000.50"), 12500050);
  assert.throws(() => amount("1.123"));
  assert.equal(
    monthly({
      ...data.profile.sources[0],
      frequency: "Annual",
      value: 60000000,
    }),
    5000000,
  );
  assert.equal(
    space.safeParse({ ...data, rows: [{ ...data.rows[0], value: -1 }] })
      .success,
    false,
  );
});
test("HTTP authentication, user isolation, conflicts, chat and statement upload", async () => {
  const db = new Map<string, { rev: number; data: typeof data }>();
  const repo: Repository = {
    read: async (k) => db.get(k) || null,
    save: async (k, s) => {
      if (s.rev !== (db.get(k)?.rev || 0)) return false;
      db.set(k, { ...s, rev: s.rev + 1 });
      return true;
    },
  };
  const prompts: string[] = [];
  let classification: unknown = { topic: "category", category: "Housing" };
  const server = createApp(
    repo,
    async (token) => {
      if (token === "outage") throw Error("Provider unavailable");
      return ["a", "b"].includes(token) ? token : null;
    },
    async (prompt) => {
      prompts.push(prompt);
      return classification;
    },
  ).listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const url =
      "http://127.0.0.1:" +
      (server.address() as { port: number }).port +
      "/api/v1/";
    const outage = await fetch(url + "workspace", {
      headers: { authorization: "Bearer outage" },
    });
    assert.equal(outage.status, 503);
    const health = await fetch(new URL("/health", url));
    const service = await health.json();
    assert.equal(service.apiVersion, "money-1");
    assert.equal(typeof service.geminiConfigured, "boolean");
    assert.deepEqual(Object.keys(service).sort(), [
      "apiVersion",
      "features",
      "geminiConfigured",
      "ok",
    ]);
    const headers = {
      authorization: "Bearer a",
      "Content-Type": "application/json",
    };
    const write = {
      method: "PUT",
      headers,
      body: JSON.stringify({ data, rev: 0, owner: "b" }),
    };
    assert.equal((await fetch(url + "workspace")).status, 401);
    assert.equal((await fetch(url + "workspace", write)).status, 200);
    assert.equal((await fetch(url + "workspace", write)).status, 409);
    const read = async (user: string) =>
      (
        await fetch(url + "workspace", {
          headers: { authorization: "Bearer " + user },
        })
      ).json();
    assert.equal((await read("b")).data, null);
    assert.equal((await read("a")).data.rows.length, 8);
    const response = await fetch(url + "chat", {
      method: "POST",
      headers,
      body: JSON.stringify({
        thread: "new",
        question: "Where did I spend most?",
        period: month,
      }),
    });
    assert.match((await response.json()).reply, /Housing/);
    const send = (question: string) =>
      fetch(url + "chat", {
        method: "POST",
        headers,
        body: JSON.stringify({ thread: "new", period: month, question }),
      });
    assert.equal(
      (await send("Dear UPI user A/C X4821 debited by 120")).status,
      400,
    );
    assert.equal(prompts.length, 0);
    const classified = await (await send("Ghar ka hisaab 4500")).json();
    assert.match(classified.reply, /Housing/);
    assert.equal(prompts.length, 1);
    assert.doesNotMatch(prompts[0], /4500|5000000|Salary|2026-12/);
    classification = { topic: "overview", reply: "Invented number 999" };
    const failed = await send("Explain this");
    assert.equal(failed.status, 503);
    assert.match((await failed.json()).error, /unavailable/);
    const receipt = (bytes: number[]) => {
      const body = new FormData();
      body.append(
        "file",
        new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }),
        "test.jpg",
      );
      return fetch(url + "receipt", {
        method: "POST",
        headers: { authorization: "Bearer a" },
        body,
      });
    };
    assert.equal((await receipt([1, 2, 3])).status, 415);
    assert.equal((await receipt([255, 216, 255, 224])).status, 422);
    classification = {
      name: "Cafe",
      cat: "Dining",
      value: 34000,
      date: "2026-12-26",
    };
    assert.deepEqual(
      await (await receipt([255, 216, 255, 224])).json(),
      classification,
    );
    assert.equal((await read("a")).data.rows.length, 8);
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
      "test.pdf",
    );
    const result = await fetch(url + "statement", {
      method: "POST",
      headers: { authorization: "Bearer a" },
      body: form,
    });
    compare((await result.json()).rows);
  } finally {
    server.close();
  }
});
test("Headphones preview, alternatives and context reset", () => {
  const q = "Can I afford headphones for 8000?";
  assert.equal(chat(data, month, "Can I spend ₹4,000?").value, 400000);
  assert.match(chat(data, month, q).reply, /7,000/);
  assert.equal(chat(data, month, "2.5k", [q]).value, 250000);
  assert.equal(
    chat(data, month, "2500", [q, "How much is left?"]).action,
    undefined,
  );
  assert.match(
    chat(data, month, "Can I buy it for 16000?").reply,
    /1,000 over/,
  );
  assert.equal(chat(data, month, "How much can I spend?").action, "activity");
  assert.equal(
    chat(data, month, "Am I spending more than I earn?").reply.startsWith(
      "No.",
    ),
    true,
  );
});
test("Corrections make a reviewable draft without writing to the ledger", () => {
  const before = structuredClone(data);
  const r = chat(data, month, "I spent 400 on coffee, no wait, 500");
  assert.equal(r.action, "expense");
  assert.equal(r.value, 50000);
  assert.equal(r.category, "Dining");
  assert.equal(r.description, "coffee");
  assert.equal(chat(data, month, "I spent 450 on dinner").value, 45000);
  assert.deepEqual(data, before);
});
test("Ambiguous or invalid amounts never produce a preview", () => {
  for (const text of [
    "₹-500",
    "₹1,2",
    "₹0",
    "₹.50",
    "₹0.005",
    "$50",
    "₹200 or 400",
    "2 lakh",
    "3 kg",
    "4kilo",
    "₹9999999999",
  ])
    assert.equal(
      chat(data, month, "Can I buy this for " + text + "?").action,
      undefined,
      text,
    );
});
test("Only consecutive messages in the selected month supply context", () => {
  const thread = [
    { user: true, text: "How much for rent?" },
    { user: false, text: month + "  ·  old reply" },
  ];
  assert.deepEqual(recentQuestions(thread, "2027-01"), []);
  const s = structuredClone(data);
  s.budgets[month] = { Housing: 1100000 };
  assert.match(
    chat(s, month, "How much is left?", recentQuestions(thread, month)).reply,
    /1,000 over budget/,
  );
  assert.match(chat(s, month, "How much is left?").reply, /15,000/);
});
test("Only the stated bank amount enters review, never identifiers or codes", () => {
  const sms =
    "Dear UPI user A/C X4821 debited by 120.00 on date 26Dec26 to sample Refno 9876543210";
  const draft = bankDraft(sms);
  assert.deepEqual(draft, {
    value: 12000,
    date: "2026-12-26",
    cat: "Other",
    name: "Bank payment",
    type: "Expense",
  });
  assert.equal(bankDraft("OTP 482133 " + sms), undefined);
  assert.equal(bankDraft("failed " + sms), undefined);
  assert.equal(bankDraft(sms + " credited by 200"), undefined);
  assert.equal(bankDraft("Account credited by INR 1,200")?.type, "Income");
});
test("Transaction references survive a workspace round trip", () => {
  const t = {
    id: "coffee",
    messages: [{ user: false, text: "Receipt", entryId: data.rows[0].id }],
  };
  assert.deepEqual(space.parse({ ...data, threads: [t] }).threads, [t]);
});
