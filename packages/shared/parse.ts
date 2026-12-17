import { amount, row, uid, type Row } from "./index";
export type Cell = { x: number; y: number; t: string };
function category(n: string) {
  for (const [regex, k] of [
    [/rent|housing/, "Housing"],
    [/grocery|grocer/, "Groceries"],
    [/metro|uber|fuel/, "Transport"],
    [/electric|water bill/, "Bills"],
    [/netflix|subscription/, "Subscriptions"],
    [/cafe|swiggy|restaurant/, "Dining"],
    [/clothing|amazon/, "Shopping"],
  ] as const)
    if (regex.test(n.toLowerCase())) return k;
  return "Other";
}
export function parseLines(lines: Cell[][]) {
  const out: Row[] = [];
  let debit: number | undefined,
    credit: number | undefined,
    skipped = 0;
  for (const line of lines) {
    const text = line.map((i) => i.t).join(" ");
    if (/debit|withdrawal/i.test(text) && /credit|deposit/i.test(text)) {
      debit = line.find((i) => /debit|withdrawal/i.test(i.t))?.x;
      credit = line.find((i) => /credit|deposit/i.test(i.t))?.x;
      continue;
    }
    const m = text.match(/^(\d{4}-\d\d-\d\d|\d\d[/-]\d\d[/-]\d{4})\s+(.+)$/);
    if (!m) {
      if (
        out.length &&
        line.length === 1 &&
        /^[a-z][a-z ]{2,30}$/i.test(text) &&
        !/balance|page|total|statement/i.test(text)
      )
        out.at(-1)!.name += " " + text;
      continue;
    }
    const date =
      m[1].length === 10 && m[1][4] === "-"
        ? m[1]
        : m[1].split(/[/-]/).reverse().join("-");
    let name = "",
      v = "",
      inflow = false;
    const sign = m[2].match(/^(.+?)\s+([+-]?[\d,]+\.\d\d)\s*(CR|DR)\b/i);
    if (sign) {
      name = sign[1];
      v = sign[2].replace(/^[+-]/, "");
      inflow = sign[3].toUpperCase() === "CR";
    } else if (debit != null && credit != null && debit !== credit) {
      const cell = line
        .slice(1)
        .find(
          (c) =>
            /^[\d,]+\.\d\d$/.test(c.t) && Number(c.t.replace(/,/g, "")) > 0,
        );
      if (
        !cell ||
        Math.min(Math.abs(cell.x - debit), Math.abs(cell.x - credit)) >
          Math.abs(debit - credit) * 0.55
      ) {
        skipped++;
        continue;
      }
      name = line
        .slice(1, line.indexOf(cell))
        .map((i) => i.t)
        .join(" ")
        .replace(/\s*[-–]?\s*(0\.00)?$/, "")
        .trim();
      v = cell.t;
      inflow = Math.abs(cell.x - credit) < Math.abs(cell.x - debit);
    }
    try {
      out.push(
        row.parse({
          id: uid(),
          name,
          date,
          value: amount(v),
          source: "PDF",
          type: /internal transfer|self transfer/i.test(name)
            ? "Transfer"
            : inflow
              ? /refund/i.test(name)
                ? "Refund"
                : "Income"
              : "Expense",
          cat: inflow && !/refund/i.test(name) ? "Income" : category(name),
        }),
      );
    } catch {
      skipped++;
    }
  }
  return { rows: out, skipped };
}
