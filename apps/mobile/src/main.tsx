import * as Picker from "expo-document-picker";
import * as FS from "expo-file-system/legacy";
import { VoiceInput } from "./voice";
import { upload } from "./forms";
import { bankDraft, receiptDraft, chat, same } from "@nemo/shared";
import React, { useState, useRef, useEffect } from "react";
import {
  TextInput,
  ScrollView,
  View,
  Pressable,
  BackHandler,
  Alert,
  Switch,
} from "react-native";
import {
  House,
  Camera,
  Mic,
  SquarePen,
  ArrowUp,
  UserRound,
  Eye,
  EyeOff,
  Plus,
  Minus,
  FileUp,
  Calculator,
  ChevronLeft,
  ChevronRight,
  ChevronRight as Next,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  History,
} from "lucide-react-native";
import * as Notifications from "expo-notifications";
import {
  privateMessage,
  type ChatResult,
  cash,
  iso,
  uid,
  summary,
  simulate,
  insight,
  sum,
  goal,
  type Row,
  type Goal,
  type Space,
} from "@nemo/shared";
import {
  Line,
  Box,
  Btn,
  Field,
  Meter,
  Nemo,
  Picks,
  T,
  Sheet,
  Busy,
  fail,
  confirm,
  styles,
  muted,
  teal,
  ink,
  mint,
  red,
  gold,
} from "./ui";
import { ui, call, schedule } from "./runtime";
import { Entry, Import, Money, cats } from "./forms";
import type { Ctx } from "./types";
const tabs = ["Home", "Activity", "Nemo", "Plan", "Profile"] as const;
type Tab = (typeof tabs)[number];
type Panel =
  | "voice"
  | "receipt"
  | "payment"
  | "import"
  | "budget"
  | "goal"
  | "contribute"
  | "simulate"
  | "history"
  | "privacy"
  | "math"
  | "reminders"
  | null;
function Progress({ item }: { item: Goal }) {
  const n = sum(item.entries.map((e) => e.value));
  return (
    <>
      <Line>
        <View style={{ flex: 1 }}>
          <T b>{item.name}</T>
          <T color={muted} size={13}>
            By {item.date}
          </T>
        </View>
        <T b color={teal}>
          {Math.round((n / item.target) * 100)}%
        </T>
      </Line>
      <Meter value={Math.min(n, item.target)} total={item.target} />
      <T>
        {cash(n)} of {cash(item.target)}
      </T>
    </>
  );
}
function Pair({
  label,
  value,
  color = ink,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <Line>
      <View style={{ flex: 1 }}>
        <T color={muted}>{label}</T>
      </View>
      <T color={color} b>
        {value}
      </T>
    </Line>
  );
}
function entrySummary(s: Space, id: string) {
  const row = s.rows.find((r) => r.id === id);
  return row
    ? row.name + " · " + cash(row.value) + " · " + row.cat + " · " + row.date
    : "Entry removed";
}
export function Main(ctx: Ctx) {
  const { s, save, demo, edit, logout } = ctx,
    p = s.profile;
  const [goals, showGoals] = useState(false);
  const [scanning, scan] = useState(false);
  const [tab, A] = useState<Tab>("Home"),
    [panel, M] = useState<Panel>(null),
    [period, H] = useState(iso().slice(0, 7)),
    [draft, D] = useState<Partial<Row>>({}),
    [search, Q] = useState(""),
    [cat, C] = useState("All"),
    [budget, K] = useState("Total"),
    [value, V] = useState(0),
    [g, G] = useState<Goal>(),
    [newName, N] = useState(""),
    [date, F] = useState(""),
    [prefs, P] = useState(s.prefs),
    [thread, J] = useState(s.threads[0]?.id || uid()),
    [question, W] = useState(""),
    [busy, B] = useState(false),
    [mode, L] = useState(""),
    [action, X] = useState<
      (ChatResult & { period: string; thread: string }) | null
    >(null),
    [pending, setPending] = useState(""),
    [limit, U] = useState(30);
  const hidden = ui((u) => u.hidden),
    toggle = ui((u) => u.toggle);
  const sending = useRef(false);
  const ref = useRef<React.ElementRef<typeof ScrollView>>(null);
  const a = summary(s, period),
    rows = s.rows
      .filter((r) => r.date.startsWith(period))
      .sort((l, r) => r.date.localeCompare(l.date)),
    budgets = s.budgets[period] || {},
    sim = simulate(s, period, value),
    messages = s.threads.find((t) => t.id === thread)?.messages || [];
  const label = new Date(period + "-15T12:00:00").toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
  const show = (n: number) => (hidden ? "••••" : cash(n));
  function change(m: number) {
    const d = new Date(period + "-15T12:00:00");
    d.setMonth(d.getMonth() + m);
    H(iso(d).slice(0, 7));
    U(30);
  }
  function nav(t: Tab, goalPage = false) {
    showGoals(goalPage);
    M(null);
    A(t);
    Q("");
    C("All");
    U(30);
    ref.current?.scrollTo({ y: 0, animated: false });
  }
  useEffect(() => {
    function open(r: Notifications.NotificationResponse | null) {
      const tab = r?.notification.request.content.data?.tab as Tab;
      if (tabs.includes(tab)) {
        nav(tab);
        void Notifications.clearLastNotificationResponseAsync();
      }
    }
    void Notifications.getLastNotificationResponseAsync().then(open);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (busy) return true;
      if (tab !== "Home") {
        nav("Home");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [tab, busy]);
  function entry(r: Partial<Row>) {
    D(r);
    M("payment");
  }
  async function write(delta: Partial<Space>) {
    if (await save({ ...s, ...delta })) {
      M(null);
      return true;
    }
    return false;
  }
  function purchase() {
    V(0);
    M("simulate");
  }
  function openGoal(t?: Goal, v = 0) {
    G(t);
    N(t?.name || "");
    V(t?.target || v);
    F(t?.date || "");
    M("goal");
  }
  function openBudget(k = "Total") {
    K(k);
    V(budgets[k] || 0);
    M("budget");
  }
  const filtered = rows.filter(
    (r) =>
      (cat === "All" || r.cat === cat) &&
      [r.name, r.type, r.date, r.cat]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const list = (records: Row[]) => (
    <Box>
      {!records.length ? (
        <T color={muted}>
          No matching payments. Add a transaction or choose a different month.
        </T>
      ) : (
        records.map((r) => {
          const plus = ["Income", "Refund"].includes(r.type);
          return (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              onPress={() => entry(r)}
              style={{ paddingVertical: 5 }}
            >
              <Line>
                <View
                  style={{
                    borderRadius: 15,
                    backgroundColor: plus ? mint : "#F4F0E7",
                    padding: 10,
                  }}
                >
                  {plus ? (
                    <ArrowDownLeft color={teal} size={19} />
                  ) : (
                    <ArrowUpRight color={ink} size={19} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <T b>{r.name}</T>
                  <T color={muted} size={12}>
                    {r.cat} · {r.date.slice(-2)} {label.slice(0, 3)}
                  </T>
                </View>
                <T b color={plus ? teal : ink}>
                  {plus ? "+" : r.type === "Transfer" ? "" : "−"}
                  {show(r.value)}
                </T>
              </Line>
            </Pressable>
          );
        })
      )}
    </Box>
  );
  const quick = (
    <Line>
      {(["Expense", "Income", "PDF", "Try price"] as const).map((k, i) => {
        const Icon = [Minus, Plus, FileUp, Calculator][i];
        return (
          <Pressable
            key={k}
            accessibilityRole="button"
            style={{ flex: 1, alignItems: "center", gap: 6 }}
            onPress={() =>
              k === "PDF"
                ? M("import")
                : k === "Try price"
                  ? purchase()
                  : entry({ type: k })
            }
          >
            <View
              style={{
                padding: 13,
                borderRadius: 19,
                backgroundColor: i === 3 ? gold : "white",
              }}
            >
              <Icon color={ink} size={22} />
            </View>
            <T b size={12}>
              {k}
            </T>
          </Pressable>
        );
      })}
    </Line>
  );
  async function receipt() {
    let uri = "";
    scan(true);
    try {
      const r = await Picker.getDocumentAsync({
        type: ["image/jpeg", "image/png"],
        copyToCacheDirectory: true,
      });
      if (r.canceled) return;
      const file = r.assets[0];
      uri = file.uri;
      if (
        !file.mimeType ||
        !["image/jpeg", "image/png"].includes(file.mimeType) ||
        (file.size || 0) > 5242880
      )
        throw Error("Select a PNG or JPEG up to 5 MB.");
      const data = receiptDraft.parse(
        await upload(
          uri,
          "receipt" + (file.mimeType === "image/png" ? ".png" : ".jpg"),
          file.mimeType,
          "/receipt",
        ),
      );
      entry({
        name: data.name,
        value: data.value,
        cat: data.cat,
        date: data.date || iso(),
        type: "Expense",
      });
    } catch (e) {
      fail(e);
    } finally {
      scan(false);
      if (uri) void FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }
  }
  async function ask(q: string) {
    q = q.trim();
    if (!q || sending.current) return;
    const sms = bankDraft(q);
    if (sms) {
      W("");
      entry(sms);
      return;
    }
    if (privateMessage(q))
      return Alert.alert(
        "Remove private details",
        "Use just an amount and description. Do not paste bank messages or private codes.",
      );
    if (q.length > 500)
      return Alert.alert("Keep the question under 500 characters.");
    sending.current = true;
    setPending(q);
    W("");
    B(true);
    try {
      const draft = chat(s, period, q);
      const result =
        draft.action === "expense"
          ? { ...draft, mode: "Review before saving" }
          : await call("/chat", { period, question: q, thread });
      if (typeof result?.reply !== "string" || !result.reply.trim())
        throw Error("No reply received. Please try again.");
      if (/unavailable|offline|fallback|calculator/i.test(result.mode || ""))
        throw Error("Gemini is unavailable. Your message is ready to retry.");
      const updated = {
        id: thread,
        messages: [
          ...messages,
          { user: true, text: q },
          { user: false, text: period + "  ·  " + result.reply },
        ].slice(-100),
      };
      if (
        await save({
          ...s,
          threads: [updated, ...s.threads.filter((t) => t.id !== thread)].slice(
            0,
            50,
          ),
        })
      ) {
        L(result.mode);
        X({ ...result, period, thread });
      } else {
        W(q);
      }
    } catch (e) {
      W(q);
      fail(e);
    } finally {
      sending.current = false;
      setPending("");
      B(false);
    }
  }
  function history() {
    M("history");
  }
  const monthPicker = (
    <Line>
      <Pressable
        accessibilityLabel="Previous month"
        style={{ padding: 11 }}
        disabled={busy}
        onPress={() => change(-1)}
      >
        <ChevronLeft color={teal} />
      </Pressable>
      <Pressable disabled={busy} onPress={() => H(iso().slice(0, 7))}>
        <T size={16} b>
          {label}
        </T>
      </Pressable>
      <Pressable
        accessibilityLabel="Next month"
        style={{ padding: 11 }}
        disabled={busy}
        onPress={() => change(1)}
      >
        <ChevronRight color={teal} />
      </Pressable>
    </Line>
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 }}>
        {tab === "Nemo" ? (
          <Line>
            <Nemo size={58} mood={busy ? "think" : "idle"} />
            <View style={{ flex: 1 }}>
              <T size={21} b>
                Nemo
              </T>
              <T color={muted} size={12}>
                {busy ? "Checking your numbers…" : label}
              </T>
            </View>
            <Pressable
              disabled={busy}
              accessibilityLabel="Past chats"
              hitSlop={8}
              style={{ padding: 9 }}
              onPress={history}
            >
              <History size={22} color={teal} />
            </Pressable>
            <Pressable
              disabled={busy}
              accessibilityLabel="New chat"
              hitSlop={6}
              style={{ padding: 9 }}
              onPress={() => {
                J(uid());
                L("");
                X(null);
                W("");
              }}
            >
              <SquarePen size={22} color={teal} />
            </Pressable>
          </Line>
        ) : (
          <>
            <Line>
              <View style={{ flex: 1 }}>
                <T b size={26}>
                  {tab === "Home"
                    ? "Hi, " + (p.name.split(" ")[0] || "there")
                    : tab === "Profile"
                      ? "Me"
                      : "Money"}
                </T>
              </View>
              {tab !== "Profile" && (
                <Pressable
                  accessibilityLabel="Import statement"
                  style={{ padding: 10 }}
                  onPress={() => M("import")}
                >
                  <FileUp color={teal} size={22} />
                </Pressable>
              )}
            </Line>
            {(tab === "Activity" || tab === "Plan") && (
              <View
                style={{
                  flexDirection: "row",
                  backgroundColor: "#D7EBE5",
                  padding: 4,
                  borderRadius: 28,
                  marginVertical: 8,
                }}
              >
                {["Activity", "Budgets", "Goals"].map((t, i) => {
                  const selected =
                    tab === "Activity" ? i === 0 : goals ? i === 2 : i === 1;
                  return (
                    <Pressable
                      key={t}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      onPress={() =>
                        nav(i === 0 ? "Activity" : "Plan", i === 2)
                      }
                      style={{
                        flex: 1,
                        paddingVertical: 12,
                        backgroundColor: selected ? "white" : "transparent",
                        borderRadius: 24,
                      }}
                    >
                      <T center b={selected} size={14}>
                        {t}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
            )}
            {tab !== "Profile" && monthPicker}
          </>
        )}
      </View>
      <ScrollView
        ref={ref}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingTop: 6 }]}
        onContentSizeChange={() => {
          if (tab === "Nemo" && (messages.length || busy))
            ref.current?.scrollToEnd();
        }}
      >
        {tab === "Home" && (
          <>
            <Box color="#073F3B">
              <Line>
                <T b color={mint}>
                  Estimated room to spend
                </T>
                <Pressable
                  accessibilityLabel="Hide or show amounts"
                  hitSlop={12}
                  onPress={toggle}
                >
                  {hidden ? (
                    <EyeOff color={mint} size={20} />
                  ) : (
                    <Eye color={mint} size={20} />
                  )}
                </Pressable>
              </Line>
              <T size={36} color="white" b>
                {show(a.projected)}
              </T>
              <T size={14} color={mint}>
                {a.days
                  ? show(a.daily) + " / day · " + a.days + " days left"
                  : "Closed month"}{" "}
              </T>
              <View style={{ height: 1, backgroundColor: "#397369" }} />
              <Line>
                {[
                  ["Received", a.income],
                  ["Spent", a.spent],
                  ["Set aside", a.reserve],
                ].map(([k, v]) => (
                  <View key={k}>
                    <T size={12} color={mint}>
                      {k}
                    </T>
                    <T color="white" b size={14}>
                      {show(Number(v))}
                    </T>
                  </View>
                ))}
              </Line>
              <Pressable onPress={() => M("math")}>
                <T color={gold} b size={13}>
                  How this is calculated ›
                </T>
              </Pressable>
            </Box>
            {quick}
            <Pressable onPress={() => nav("Activity")}>
              <Box color={mint}>
                <Line>
                  <Nemo size={78} mood={a.projected < 0 ? "sad" : "wave"} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <T b>Nemo noticed</T>
                    <T size={14}>
                      {hidden
                        ? "Review your spending privately."
                        : insight(s, period)}
                    </T>
                  </View>
                </Line>
              </Box>
            </Pressable>
            {a.largest && (
              <Box>
                <T size={18} b>
                  Where it went
                </T>
                {Object.entries(a.by)
                  .filter(([, v]) => v > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v], i) => (
                    <Pressable
                      key={k}
                      style={{ gap: 7 }}
                      onPress={() => {
                        nav("Activity");
                        C(k);
                      }}
                    >
                      <Pair label={k} value={show(v)} />
                      <Meter
                        value={v}
                        total={Math.max(a.spent, v)}
                        color={
                          ["#118E7B", "#E9AE44", "#659CC1", "#AC8FD1"][i % 4]
                        }
                      />
                    </Pressable>
                  ))}
              </Box>
            )}
            {!hidden && s.goals[0] && (
              <Pressable onPress={() => nav("Plan", true)}>
                <Box>
                  <Progress item={s.goals[0]} />
                </Box>
              </Pressable>
            )}
            <Line>
              <T b size={19}>
                Recent activity
              </T>
              <Btn title="See all" kind="bare" on={() => nav("Activity")} />
            </Line>
            {list(rows.slice(0, 5))}
          </>
        )}
        {tab === "Activity" && (
          <>
            <Line>
              {(["Expense", "Income"] as const).map((t, i) => (
                <Pressable
                  key={t}
                  onPress={() => entry({ type: t })}
                  style={{
                    flex: 1,
                    backgroundColor: i ? "#C3F0E0" : "#D3F4E9",
                    borderRadius: 26,
                    padding: 15,
                  }}
                >
                  <T center b>
                    {i ? "+ Income" : "− Expense"}
                  </T>
                </Pressable>
              ))}
            </Line>
            <Line>
              <T b color={teal}>
                In {show(a.income)}
              </T>
              <T b>Out {show(a.spent)}</T>
            </Line>
            <Field
              label="Search payments"
              v={search}
              set={Q}
              hint="Name, type or YYYY-MM-DD"
            />
            <Picks
              labels={["All", ...new Set(rows.map((r) => r.cat))]}
              value={cat}
              on={C}
            />
            <T b>{filtered.length} transactions · Tap to edit</T>
            {list(filtered.slice(0, limit))}
            {filtered.length > limit && (
              <Btn title="Show more" on={() => U(limit + 30)} />
            )}
          </>
        )}
        {tab === "Plan" && !goals && (
          <>
            <Line>
              <T b size={20}>
                Spending limits
              </T>
              <Btn title="+ Budget" on={() => openBudget()} />
            </Line>
            {!Object.keys(budgets).length && (
              <T>Choose a monthly cap or a category limit.</T>
            )}
            {Object.entries(budgets).map(([k, v]) => {
              const used = k === "Total" ? a.spent : a.by[k] || 0;
              return (
                <Pressable key={k} onPress={() => openBudget(k)}>
                  <Box>
                    <Pair label={k} value={cash(used) + " / " + cash(v)} />
                    <Meter value={used} total={v} />
                    <T color={used > v ? red : teal}>
                      {cash(Math.abs(v - used))}{" "}
                      {used > v ? "over" : "remaining"}
                    </T>
                  </Box>
                </Pressable>
              );
            })}
          </>
        )}
        {tab === "Plan" && goals && (
          <>
            <Line>
              <T size={20} b>
                Savings goals
              </T>
              <Btn title="+ Goal" on={() => openGoal()} />
            </Line>
            <T color={muted}>
              Contributions track progress within your planned savings. They do
              not deduct another expense.
            </T>
            {s.goals.map((t) => (
              <Box key={t.id}>
                <Progress item={t} />
                {sum(t.entries.map((e) => e.value)) >= t.target && (
                  <Line>
                    <Nemo mood="cheer" size={58} />
                    <T b color={teal}>
                      You made it!
                    </T>
                  </Line>
                )}
                <Line>
                  <Btn title="Edit goal" kind="bare" on={() => openGoal(t)} />
                  <Btn
                    title="Contribute"
                    kind="soft"
                    on={() => {
                      G(t);
                      V(0);
                      M("contribute");
                    }}
                  />
                </Line>
              </Box>
            ))}
          </>
        )}
        {tab === "Nemo" && (
          <>
            {!messages.length && !busy && (
              <View style={{ gap: 11, paddingTop: 26 }}>
                <T size={22} b center>
                  What’s on your mind{p.name ? ", " + p.name.split(" ")[0] : ""}
                  ?
                </T>
                <View style={{ height: 3 }} />
                {[
                  "How much do I have left this month?",
                  "Where am I spending the most?",
                  "How much should I save from my pay?",
                  "Am I spending more than I earn?",
                ].map((q) => (
                  <Pressable
                    key={q}
                    disabled={busy || !!question.trim()}
                    onPress={() => ask(q)}
                    style={{
                      backgroundColor: "white",
                      padding: 16,
                      borderRadius: 19,
                    }}
                  >
                    <Line>
                      <View style={{ flex: 1 }}>
                        <T b size={14}>
                          {q}
                        </T>
                      </View>
                      <View
                        style={{
                          backgroundColor: teal,
                          borderRadius: 15,
                          padding: 4,
                        }}
                      >
                        <ArrowUp color="white" size={15} />
                      </View>
                    </Line>
                  </Pressable>
                ))}
                <T center color={muted} size={12}>
                  Gemini may process your question. Keep private codes out of
                  chat.
                </T>
              </View>
            )}
            {(pending
              ? [...messages, { user: true, text: pending }]
              : messages
            ).map((m, i) => (
              <View
                key={i}
                style={{
                  maxWidth: "92%",
                  alignSelf: m.user ? "flex-end" : "flex-start",
                }}
              >
                <View
                  style={{
                    padding: 14,
                    gap: 5,
                    borderRadius: 21,
                    backgroundColor: m.user ? teal : "white",
                    borderBottomRightRadius: m.user ? 5 : 21,
                    borderBottomLeftRadius: m.user ? 21 : 5,
                  }}
                >
                  {!m.user && /^\d{4}-\d{2} +·/.test(m.text) && (
                    <T size={12} b color={teal}>
                      Nemo · {m.text.slice(0, 7)}
                    </T>
                  )}
                  <T color={m.user ? "white" : ink}>
                    {"entryId" in m && m.entryId
                      ? entrySummary(s, m.entryId)
                      : m.user
                        ? m.text
                        : m.text.replace(/^\d{4}-\d{2} +· +/, "")}
                  </T>
                  {"entryId" in m &&
                    m.entryId &&
                    s.rows.some((r) => r.id === m.entryId) && (
                      <Btn
                        title="Undo entry"
                        kind="bare"
                        disabled={busy}
                        on={() =>
                          confirm(
                            "Remove this entry from Activity?",
                            () =>
                              void write({
                                rows: s.rows.filter((r) => r.id !== m.entryId),
                              }),
                            "Remove",
                          )
                        }
                      />
                    )}
                </View>
              </View>
            ))}
            {busy ? (
              <Line>
                <Nemo mood="think" size={68} />
                <T>Checking your numbers…</T>
              </Line>
            ) : messages.length > 0 ? (
              <>
                <T color={muted} size={12}>
                  {mode || "Saved conversation"} · Estimates only
                </T>
                {action?.period === period &&
                  action.thread === thread &&
                  action.action && (
                    <Btn
                      kind="soft"
                      title={
                        action.action === "expense"
                          ? "Review expense"
                          : action.action === "plan"
                            ? "Open plan"
                            : action.action === "activity"
                              ? "View activity"
                              : "Review price"
                      }
                      on={() => {
                        switch (action.action) {
                          case "expense":
                            entry({
                              type: "Expense",
                              value: action.value,
                              cat: action.category,
                              name: action.description,
                              date: iso().startsWith(period)
                                ? iso()
                                : period + "-01",
                            });
                            X(null);
                            break;
                          case "plan":
                            nav("Plan");
                            break;
                          case "activity":
                            nav("Activity");
                            break;
                          case "simulate":
                            V(action.value || 0);
                            M("simulate");
                            break;
                        }
                      }}
                    />
                  )}
              </>
            ) : null}
          </>
        )}
        {tab === "Profile" && (
          <>
            <Box>
              <Line>
                <Nemo size={76} />
                <View style={{ flex: 1 }}>
                  <T b size={22}>
                    {p.name}
                  </T>
                  <T>{p.priority || "My financial space"}</T>
                </View>
              </Line>
              <Pair label="Starting savings" value={cash(p.savings)} />
              <Pair label="Debt" value={cash(p.debt)} />
              <Btn
                title="Edit profile and income"
                kind="soft"
                on={() => edit(true)}
              />
            </Box>
            <Btn
              title="Reminders"
              kind="soft"
              on={() => {
                P(s.prefs);
                M("reminders");
              }}
            />
            <Btn title="Conversations" kind="soft" on={history} />
            <Btn title="Privacy and data" kind="soft" on={() => M("privacy")} />
            <Btn
              title={demo ? "Leave demo" : "Sign out"}
              kind="danger"
              on={logout}
            />
          </>
        )}
      </ScrollView>
      {tab === "Nemo" && (
        <View style={{ paddingHorizontal: 14, paddingVertical: 10 }}>
          <Line>
            <Pressable
              accessibilityLabel="Add receipt"
              disabled={busy}
              style={{ padding: 8 }}
              onPress={() => M("receipt")}
            >
              <Camera color={teal} size={24} />
            </Pressable>
            <TextInput
              accessibilityLabel="Message Nemo"
              editable={!busy}
              value={question}
              onChangeText={W}
              maxLength={500}
              multiline
              placeholderTextColor={muted}
              placeholder="Ask or paste a bank SMS"
              style={{
                flex: 1,
                backgroundColor: "white",
                color: ink,
                fontSize: 15,
                minHeight: 50,
                maxHeight: 118,
                paddingHorizontal: 17,
                paddingVertical: 12,
                borderRadius: 25,
              }}
            />
            <Pressable
              accessibilityLabel={question.trim() ? "Send" : "Voice message"}
              disabled={busy}
              style={{
                padding: 14,
                borderRadius: 27,
                backgroundColor: busy ? muted : "#073F3B",
              }}
              onPress={() => (question.trim() ? ask(question) : M("voice"))}
            >
              {question.trim() ? (
                <ArrowUp size={22} color="white" />
              ) : (
                <Mic size={22} color="white" />
              )}
            </Pressable>
          </Line>
        </View>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "white",
          padding: 6,
          borderRadius: 36,
          marginHorizontal: 12,
          marginBottom: 9,
          elevation: 3,
        }}
      >
        {(["Home", "Activity", "Nemo", "Profile"] as const).map((t, i) => {
          const Icon = [House, Wallet, Wallet, UserRound][i],
            active = tab === t || (t === "Activity" && tab === "Plan");
          return (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              disabled={busy}
              onPress={() => nav(t)}
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                height: 56,
                gap: 3,
                borderRadius: 30,
                backgroundColor: active ? "#D2F6EA" : "transparent",
              }}
            >
              {i === 2 ? (
                <View style={{ height: 24, justifyContent: "flex-end" }}>
                  <Nemo size={44} mood="idle" />
                </View>
              ) : (
                <Icon color={active ? teal : muted} size={22} />
              )}
              <T b={active} size={12} color={active ? teal : muted}>
                {["Home", "Money", "Ask Nemo", "Me"][i]}
              </T>
            </Pressable>
          );
        })}
      </View>
      {panel === "import" && <Import {...ctx} close={() => M(null)} />}
      {panel && panel !== "import" && (
        <Sheet
          close={() => {
            if (!scanning) M(null);
          }}
          title={
            {
              math: "Your monthly estimate",
              voice: "Voice message",
              receipt: "Add a receipt",
              payment: draft.id ? "Edit transaction" : "Record transaction",
              simulate: "Can I afford it?",
              budget: "Monthly limit",
              goal: "Savings goal",
              contribute: "Add savings",
              privacy: "Privacy and data",
              history: "Past chats",
              reminders: "Reminders",
            }[panel]
          }
        >
          {panel === "voice" && (
            <VoiceInput
              question="Transcribe my chat message exactly"
              chatMode
              apply={(v) => {
                W(v.transcript.slice(0, 500));
                M(null);
              }}
            />
          )}
          {panel === "receipt" && (
            <>
              <View style={{ alignItems: "center" }}>
                <Nemo size={126} />
              </View>
              <T b center size={21}>
                Choose a receipt or payment screenshot.
              </T>
              <Box>
                <T b>Before you send it</T>
                <T>
                  Gemini reads the image through your backend. Crop private
                  details first. You can review every field before saving.
                </T>
              </Box>
              {scanning ? (
                <Busy />
              ) : (
                <Btn title="Choose a photo" on={receipt} />
              )}
              <Btn
                disabled={scanning}
                kind="soft"
                title="Enter manually"
                on={() => entry({ type: "Expense" })}
              />
            </>
          )}
          {panel === "math" && (
            <>
              <T>Recorded cash flow</T>
              <Pair label="Received" value={cash(a.income)} />
              <Pair label="Expenses less refunds" value={cash(a.spent)} />
              <Pair label="Net recorded" value={cash(a.net)} />
              <T b>Estimated plan</T>
              <Pair
                label="Larger of expected or received"
                value={cash(Math.max(a.expected, a.income))}
              />
              <Pair label="Less spending" value={cash(a.spent)} />
              <Pair label="Less unpaid estimates" value={cash(a.unpaid)} />
              <Pair label="Less protected savings" value={cash(a.reserve)} />
              <Pair label="Estimated room" value={cash(a.projected)} />
              <T color={muted}>
                Each payment offsets its matching planned category. Use Debt or
                Commitments when paying those bills. This plan is distinct from
                your bank balance.
              </T>
            </>
          )}
          {panel === "payment" && (
            <Entry
              initial={draft}
              done={async (r) => {
                const commit = async () => {
                  const rows = [r, ...s.rows.filter((x) => x.id !== r.id)];
                  const threads =
                    tab === "Nemo" && !draft.id
                      ? [
                          {
                            id: thread,
                            messages: [
                              ...messages,
                              { user: true, text: "Record " + r.name },
                              {
                                user: false,
                                text:
                                  r.date.slice(0, 7) +
                                  "  ·  " +
                                  cash(r.value) +
                                  " · " +
                                  r.name,
                                entryId: r.id,
                              },
                            ].slice(-100),
                          },
                          ...s.threads.filter((t) => t.id !== thread),
                        ].slice(0, 50)
                      : s.threads;
                  if (await write({ rows, threads })) {
                    H(r.date.slice(0, 7));
                    X(null);
                    L("");
                  }
                };
                if (!draft.id && s.rows.some((item) => same(item, r)))
                  confirm(
                    "A similar payment exists. Save another?",
                    commit,
                    "Save another",
                  );
                else await commit();
              }}
              remove={
                draft.id
                  ? () =>
                      write({ rows: s.rows.filter((x) => x.id !== draft.id) })
                  : undefined
              }
            />
          )}
          {panel === "budget" && (
            <>
              <Picks
                labels={["Total", ...cats]}
                value={budget}
                on={openBudget}
              />
              <Money key={budget} label="Monthly limit" v={value} on={V} />
              <Btn
                title="Save budget"
                disabled={!value}
                on={() =>
                  write({
                    budgets: {
                      ...s.budgets,
                      [period]: { ...budgets, [budget]: value },
                    },
                  })
                }
              />
              {budgets[budget] != null && (
                <Btn
                  title="Remove limit"
                  kind="danger"
                  on={() =>
                    confirm("Remove this limit?", () => {
                      const copy = { ...budgets };
                      delete copy[budget];
                      void write({ budgets: { ...s.budgets, [period]: copy } });
                    })
                  }
                />
              )}
            </>
          )}
          {panel === "goal" && (
            <>
              <Field label="What are you saving for?" v={newName} set={N} />
              <Money label="Target" v={value} on={V} />
              <Field label="Target date · YYYY-MM-DD" v={date} set={F} />
              <Btn
                title="Save goal"
                on={() => {
                  const t = goal.safeParse({
                    id: g?.id || uid(),
                    name: newName.trim(),
                    date,
                    target: value,
                    entries: g?.entries || [],
                  });
                  if (!t.success)
                    return Alert.alert("Enter a name, target and valid date.");
                  void write({
                    goals: [t.data, ...s.goals.filter((x) => x.id !== g?.id)],
                  });
                }}
              />
              {g && (
                <Btn
                  kind="danger"
                  title="Delete goal"
                  on={() =>
                    confirm("Delete goal and contributions?", () =>
                      write({ goals: s.goals.filter((t) => t.id !== g.id) }),
                    )
                  }
                />
              )}
            </>
          )}
          {panel === "contribute" && g && (
            <>
              <Progress item={g} />
              <Money label="Amount saved today" v={value} on={V} />
              <Btn
                title="Confirm contribution"
                disabled={!value}
                on={() =>
                  write({
                    goals: s.goals.map((t) =>
                      t.id === g.id
                        ? {
                            ...t,
                            entries: [...t.entries, { date: iso(), value }],
                          }
                        : t,
                    ),
                  })
                }
              />
            </>
          )}
          {panel === "simulate" && (
            <>
              <Money label="Purchase price" v={value} on={V} />
              <Box color={sim.after < 0 ? "#FCE8E4" : mint}>
                <Nemo mood={sim.after < 0 ? "sad" : "think"} />
                <Pair label="Before" value={cash(sim.before)} />
                <Pair label="After purchase" value={cash(sim.after)} />
                <Pair label="Per remaining day" value={cash(sim.daily)} />
                <Pair label="Protected savings" value={cash(a.reserve)} />
              </Box>
              <T>
                Preview only. Assumes a new purchase outside your planned
                expenses. Change the amount to compare.
              </T>
              <Btn
                title="Review as expense"
                disabled={!value}
                on={() =>
                  entry({
                    value,
                    name: "Purchase",
                    cat: "Shopping",
                    type: "Expense",
                  })
                }
              />
              <Btn
                title="Create a goal instead"
                kind="soft"
                disabled={!value}
                on={() => openGoal(undefined, value)}
              />
            </>
          )}
          {panel === "history" && (
            <>
              <Btn
                title="+ New chat"
                on={() => {
                  J(uid());
                  L("");
                  X(null);
                  W("");
                  nav("Nemo");
                }}
              />
              {s.threads.map((t) => (
                <Box key={t.id}>
                  <T b>{t.messages[0]?.text}</T>
                  <T size={13} color={muted}>
                    {t.messages.at(-1)?.entryId
                      ? entrySummary(s, t.messages.at(-1)!.entryId!)
                      : t.messages.at(-1)?.text.slice(0, 110)}
                  </T>
                  <Line>
                    <Btn
                      title="Continue"
                      kind="soft"
                      on={() => {
                        J(t.id);
                        L("");
                        X(null);
                        W("");
                        nav("Nemo");
                      }}
                    />
                    <Btn
                      title="Delete"
                      kind="danger"
                      on={() =>
                        confirm("Delete this chat?", async () => {
                          if (
                            (await write({
                              threads: s.threads.filter((x) => x.id !== t.id),
                            })) &&
                            thread === t.id
                          )
                            J(uid());
                        })
                      }
                    />
                  </Line>
                </Box>
              ))}
            </>
          )}
          {panel === "reminders" && (
            <>
              {(["budget", "saving", "summary", "alerts"] as const).map(
                (k, i) => (
                  <Line key={k}>
                    <View style={{ flex: 1 }}>
                      <T>
                        {
                          [
                            "Budget review · 15th",
                            "Savings goals · 5th",
                            "Monthly summary · 1st",
                            "80% and 100% limit alerts",
                          ][i]
                        }
                      </T>
                    </View>
                    <Switch
                      value={prefs[k]}
                      onValueChange={(v) => P({ ...prefs, [k]: v })}
                    />
                  </Line>
                ),
              )}
              <T color={muted}>
                Monthly reminders at 9 am local time. Limit alerts run when
                records change.
              </T>
              <Btn
                title="Save preferences"
                on={async () => {
                  try {
                    await schedule(prefs);
                    if (!(await write({ prefs }))) await schedule(s.prefs);
                  } catch (e) {
                    fail(e);
                  }
                }}
              />
            </>
          )}
          {panel === "privacy" && (
            <>
              <T>
                {demo
                  ? "Local preview uses device storage, without account encryption. Use fictional information. Restore sample data from the welcome screen to replace entries."
                  : "Your account uses Supabase. Financial records, budgets and chat history are saved on your API server. The API processes PDFs in memory. Setup audio, chat and financial context may be shared with Gemini."}
              </T>
              <T>
                Estimates depend on your records. No payments are executed.
                Delete chats from Conversations.
              </T>
            </>
          )}
        </Sheet>
      )}
    </View>
  );
}
