import { Asset } from "expo-asset";
import { localPdf } from "./offlinePdf";
import { File } from "expo-file-system";
import React, { useState } from "react";
import { Alert, Image, View } from "react-native";
import * as Picker from "expo-document-picker";
import * as FS from "expo-file-system/legacy";
import {
  amount,
  cash,
  categories,
  iso,
  uid,
  row,
  same,
  importRows,
  type Row,
  type Space,
  sum,
} from "@nemo/shared";
import {
  Btn,
  Box,
  Field,
  T,
  Picks,
  Sheet,
  Line,
  Busy,
  muted,
  red,
  confirm,
  fail,
} from "./ui";
import { uploadFile } from "./runtime";
import type { Ctx } from "./types";
export const cats = [...categories, "Debt", "Commitments"];
export function Money({
  label,
  v,
  on,
}: {
  label: string;
  v: number;
  on: (v: number) => void;
}) {
  const [text, set] = useState(v ? String(v / 100) : "");
  return (
    <Field
      label={label}
      money
      hint="0"
      v={text}
      set={(s) => {
        if (/^\d{0,9}(\.\d{0,2})?$/.test(s)) {
          set(s);
          on(s && s !== "." ? Math.round(Number(s) * 100) : 0);
        }
      }}
    />
  );
}
export function Entry({
  initial,
  done,
  remove,
}: {
  initial: Partial<Row>;
  done: (r: Row) => void;
  remove?: () => void;
}) {
  const [name, N] = useState(initial.name || ""),
    [date, D] = useState(initial.date || iso()),
    [value, V] = useState(initial.value || 0),
    [type, Y] = useState<Row["type"]>(initial.type || "Expense"),
    [cat, C] = useState(
      initial.cat === "Income" ? "Other" : initial.cat || "Other",
    );
  function submit() {
    const res = row.safeParse({
      name: name.trim(),
      value,
      date,
      type,
      cat: type === "Income" ? "Income" : cat,
      id: initial.id || uid(),
      source: initial.source || "Manual",
    });
    if (!res.success || date > iso()) {
      Alert.alert(
        "Check details",
        "Enter a name, positive amount and valid date through today.",
      );
      return;
    }
    done(res.data);
  }
  return (
    <>
      <Picks
        labels={["Expense", "Income", "Transfer", "Refund"]}
        value={type}
        on={(x) => Y(x as Row["type"])}
      />
      <Money label="Amount" v={value} on={V} />
      <Field label="Description" v={name} set={N} hint="e.g. Metro pass" />
      <Field label="Date · YYYY-MM-DD" v={date} set={D} />
      {type !== "Income" && <Picks labels={cats} value={cat} on={C} />}
      <Btn
        title={
          initial.source === "PDF" && !remove
            ? "Apply correction"
            : "Save transaction"
        }
        on={submit}
      />
      {remove && (
        <Btn
          kind="danger"
          title="Delete payment"
          on={() => confirm("Delete this payment?", remove, "Delete")}
        />
      )}
    </>
  );
}
export async function upload<T extends object>(
  uri: string,
  name: string,
  type: string,
  path: string,
  parameters: Record<string, string> = {},
) {
  return uploadFile<T>(uri, name, type, path, parameters);
}
export function Import({
  s,
  save,
  demo,
  close,
}: {
  s: Space;
  save: Ctx["save"];
  demo: boolean;
  close: () => void;
}) {
  const [busy, B] = useState(false),
    [rows, R] = useState<Row[]>([]),
    [skip, S] = useState<string[]>([]),
    [hash, H] = useState(""),
    [image, I] = useState(""),
    [plain, Z] = useState(""),
    [index, E] = useState(-1),
    [note, N] = useState("");
  async function pick(example = false) {
    let file = "";
    try {
      if (example) {
        B(true);
        const asset = await Asset.fromModule(
          require("../assets/example.pdf"),
        ).downloadAsync();
        if (!asset.localUri) throw Error("Sample unavailable.");
        const sample = localPdf(await new File(asset.localUri).bytes());
        if (s.imports.includes(sample.hash))
          throw Error("Already imported. No changes made.");
        Z(sample.text);
        H(sample.hash);
        I(sample.preview);
        R(sample.rows);
        S(
          sample.rows
            .filter((r) => s.rows.some((t) => same(t, r)))
            .map((r) => r.id),
        );
        N("Sample · December 2026. Check rows before importing.");
        return;
      }
      const res = await Picker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
      });
      if (res.canceled) return;
      const a = res.assets[0];
      file = a.uri;
      if ((a.size || 0) > 5242880) throw Error("Choose a file under 5 MB.");
      if (demo && (a.size || 0) > 524288)
        throw Error("Local preview supports up to 512 KB.");
      B(true);
      N("Reading " + a.name);
      const data = demo
        ? localPdf(await new File(file).bytes())
        : await upload<{
            hash: string;
            text: string;
            preview: string;
            rows: Row[];
            skipped: number;
          }>(a.uri, a.name, "application/pdf", "/statement");
      if (s.imports.includes(data.hash))
        throw Error("Already imported. No changes made.");
      Z(data.text || "");
      H(data.hash);
      I(data.preview);
      R(data.rows);
      S(
        data.rows
          .filter((r: Row) => s.rows.some((t) => same(t, r)))
          .map((r: Row) => r.id),
      );
      N(
        data.skipped + " rows unreadable. Check all amounts before confirming.",
      );
    } catch (e) {
      N("Choose another document or enter payments manually.");
      fail(e);
    } finally {
      B(false);
      if (file)
        await FS.deleteAsync(file, { idempotent: true }).catch(() => {});
    }
  }
  const allowed = rows.filter((r) => !skip.includes(r.id));
  async function commit() {
    try {
      B(true);
      if (await save(importRows(s, hash, allowed))) close();
    } catch (e) {
      fail(e);
    } finally {
      B(false);
    }
  }
  return (
    <Sheet
      title={index >= 0 ? "Correct row" : "Review statement"}
      close={() => (index >= 0 ? E(-1) : close())}
    >
      {index >= 0 ? (
        <Entry
          initial={rows[index]}
          done={(r) => {
            R(rows.map((x, i) => (index === i ? r : x)));
            E(-1);
          }}
        />
      ) : (
        <>
          <T color={muted}>
            {demo
              ? "Local import · Use the sample PDF on a blank plan. Only simple text layouts up to 512 KB are supported."
              : "The API reads an unlocked text PDF in memory. Only approved entries and a duplicate check are saved. No raw document goes to AI."}
          </T>
          {!busy && (
            <Btn
              title={image ? "Replace PDF" : "Choose PDF"}
              on={() => pick()}
            />
          )}
          {!busy && demo && (
            <Btn
              kind="soft"
              title="Read bundled sample PDF"
              on={() => pick(true)}
            />
          )}
          <T>{note}</T>
          {busy ? (
            <Busy />
          ) : image ? (
            <>
              {plain ? (
                <Box>
                  <T size={12}>{plain}</T>
                </Box>
              ) : (
                <Image
                  source={{ uri: image }}
                  style={{ width: "100%", height: 320 }}
                  resizeMode="contain"
                  accessibilityLabel="First page"
                />
              )}
              <T b>
                {allowed.length} selected ·{" "}
                {cash(
                  sum(
                    allowed
                      .filter((r) => r.type === "Income")
                      .map((r) => r.value),
                  ),
                )}{" "}
                in ·{" "}
                {cash(
                  sum(
                    allowed
                      .filter((r) => r.type === "Expense")
                      .map((r) => r.value),
                  ),
                )}{" "}
                expenses
              </T>
              {rows.map((r, i) => (
                <Box key={r.id}>
                  <T b>
                    {r.name} · {cash(r.value)}
                  </T>
                  <T>
                    {r.date} · {r.cat} · {r.type}
                  </T>
                  {(s.rows.some((t) => same(t, r)) ||
                    rows.slice(0, i).some((t) => same(t, r))) && (
                    <T color={red}>
                      Possible duplicate. Check before including.
                    </T>
                  )}
                  <Line>
                    <Btn title="Edit" kind="soft" on={() => E(i)} />
                    <Btn
                      title={skip.includes(r.id) ? "Include" : "Exclude"}
                      kind="bare"
                      on={() =>
                        S(
                          skip.includes(r.id)
                            ? skip.filter((id) => id !== r.id)
                            : [...skip, r.id],
                        )
                      }
                    />
                  </Line>
                </Box>
              ))}
              <Btn
                disabled={!allowed.length}
                title={"Import " + allowed.length + " entries"}
                on={commit}
              />
            </>
          ) : null}
        </>
      )}
    </Sheet>
  );
}
