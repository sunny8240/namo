import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  answer,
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
  const server = createApp(repo, async (token) =>
    ["a", "b"].includes(token) ? token : null,
  ).listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const url =
      "http://127.0.0.1:" +
      (server.address() as { port: number }).port +
      "/api/v1/";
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
