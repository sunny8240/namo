import React, { useState, useRef, useEffect } from "react";
import {
  ScrollView,
  View,
  Pressable,
  BackHandler,
  Alert,
  Switch,
  TextInput,
  type ScrollViewInstance,
} from "react-native";
import {
  House,
  ArrowLeftRight,
  ChartPie,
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
  Send,
  History,
} from "lucide-react-native";
import * as Notifications from "expo-notifications";
import {
  answer,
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
export function Main(ctx: Ctx) {
  const { s, save, demo, edit, logout } = ctx,
    p = s.profile;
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
    [action, X] = useState(""),
    [limit, U] = useState(30);
  const hidden = ui((u) => u.hidden),
    toggle = ui((u) => u.toggle);
  const ref = useRef<ScrollViewInstance>(null);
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
  function nav(t: Tab) {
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
      if (tab !== "Home") {
        nav("Home");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [tab]);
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
  async function ask(q: string) {
    if (!q.trim() || busy) return;
    if (q.length > 500)
      return Alert.alert("Keep the question under 500 characters.");
    B(true);
    try {
      const result = demo
        ? {
            reply: answer(
              s,
              period,
              q,
              messages.filter((m) => m.user).map((m) => m.text),
            ),
            mode: "Offline calculator",
          }
        : await call("/chat", { period, question: q, thread });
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
        W("");
        L(result.mode);
        X(result.action || "");
      }
    } catch (e) {
      fail(e);
    } finally {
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
        onPress={() => change(-1)}
      >
        <ChevronLeft color={teal} />
      </Pressable>
      <Pressable onPress={() => H(iso().slice(0, 7))}>
        <T size={16} b>
          {label}
        </T>
      </Pressable>
      <Pressable
        accessibilityLabel="Next month"
        style={{ padding: 11 }}
        onPress={() => change(1)}
      >
        <ChevronRight color={teal} />
      </Pressable>
    </Line>
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 9 }}>
        <Line>
          <View style={{ flex: 1 }}>
            <T color={teal} b size={12}>
              {demo ? "NEMO   /   OFFLINE DEMO" : "NEMO   /   PERSONAL"}
            </T>
            <T size={25} b>
              {tab === "Home"
                ? "Hi, " + (p.name.split(" ")[0] || "there")
                : tab === "Nemo"
                  ? "Ask Nemo"
                  : tab}
            </T>
          </View>
          {tab === "Nemo" ? (
            <Pressable
              disabled={busy}
              accessibilityLabel="Chat history"
              onPress={history}
              style={{ padding: 12 }}
            >
              <History color={teal} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => nav("Profile")}
              style={{ backgroundColor: mint, padding: 14, borderRadius: 25 }}
            >
              <UserRound color={teal} size={21} />
            </Pressable>
          )}
        </Line>
        {tab !== "Profile" && monthPicker}
      </View>
      <ScrollView
        ref={ref}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingTop: 6 }]}
        onContentSizeChange={() => {
          if (tab === "Nemo" && messages.length) ref.current?.scrollToEnd();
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
              <Pressable onPress={() => nav("Plan")}>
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
            {quick}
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
        {tab === "Plan" && (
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
            <Btn title="Try a purchase" kind="yellow" on={purchase} />
          </>
        )}
        {tab === "Nemo" && (
          <>
            {!messages.length && (
              <View
                style={{
                  backgroundColor: mint,
                  borderRadius: 26,
                  padding: 20,
                  gap: 16,
                  overflow: "hidden",
                }}
              >
                <View
                  style={{ alignItems: "center", flexDirection: "row", gap: 12 }}
                >
                  <Nemo mood="wave" size={92} />
                  <View style={{ flex: 1, gap: 5 }}>
                    <T size={21} b>
                      What’s on your mind?
                    </T>
                    <T size={13} color={muted}>
                      {demo
                        ? "Ask about this month using your saved offline numbers."
                        : "Nemo combines this month’s ledger with your plans and goals."}
                    </T>
                  </View>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {[
                    "Where am I spending most?",
                    "Can I afford ₹4,000?",
                    "How much is left?",
                    "Show my savings goals",
                  ].map((q) => (
                    <Pressable
                      key={q}
                      disabled={busy}
                      accessibilityRole="button"
                      onPress={() => ask(q)}
                      style={({ pressed }) => ({
                        width: "47.5%",
                        minHeight: 58,
                        borderRadius: 16,
                        backgroundColor: "white",
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        justifyContent: "center",
                        opacity: pressed ? 0.72 : busy ? 0.45 : 1,
                      })}
                    >
                      <T size={13} b>
                        {q}
                      </T>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {messages.map((m, i) => (
              <View
                key={i}
                style={{
                  flexDirection: m.user ? "row-reverse" : "row",
                  alignItems: "flex-end",
                  gap: 8,
                }}
              >
                {!m.user && <Nemo mood="idle" size={34} />}
                <View
                  style={{
                    maxWidth: "78%",
                    backgroundColor: m.user ? teal : "white",
                    borderRadius: m.user ? 19 : 19,
                    borderBottomRightRadius: m.user ? 5 : 19,
                    borderBottomLeftRadius: m.user ? 19 : 5,
                    paddingHorizontal: 15,
                    paddingVertical: 12,
                    borderWidth: m.user ? 0 : 1,
                    borderColor: "#DCE9E4",
                  }}
                >
                  <T color={m.user ? "white" : ink}>{m.text}</T>
                </View>
              </View>
            ))}
            {busy ? (
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
                <Nemo mood="think" size={38} />
                <View
                  style={{
                    backgroundColor: "white",
                    borderRadius: 19,
                    borderBottomLeftRadius: 5,
                    borderWidth: 1,
                    borderColor: "#DCE9E4",
                    paddingHorizontal: 15,
                    paddingVertical: 12,
                  }}
                >
                  <T color={muted}>Checking your numbers…</T>
                </View>
              </View>
            ) : messages.length > 0 ? (
              <>
                <View style={{ alignItems: "flex-start", gap: 8 }}>
                  <T color={muted} size={12}>
                    {mode || "Saved conversation"} · Estimates only
                  </T>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      action === "plan"
                        ? nav("Plan")
                        : action === "activity"
                          ? nav("Activity")
                          : purchase()
                    }
                    style={{
                      backgroundColor: "#DBF1E9",
                      borderRadius: 14,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                    }}
                  >
                    <T b size={13} color={teal}>
                      {action === "plan"
                        ? "Open plan"
                        : action === "activity"
                          ? "Check activity"
                          : "Try a price"}
                    </T>
                  </Pressable>
                </View>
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
        <View
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
            backgroundColor: "rgba(242,247,244,0.96)",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 8,
              backgroundColor: "white",
              borderWidth: 1,
              borderColor: "#C6DDD5",
              borderRadius: 22,
              paddingLeft: 15,
              paddingRight: 6,
              paddingVertical: 6,
            }}
          >
            <TextInput
              accessibilityLabel="Ask about this month"
              value={question}
              onChangeText={W}
              placeholder="Ask about this month…"
              placeholderTextColor="#729089"
              multiline
              onSubmitEditing={() => void ask(question)}
              style={{
                flex: 1,
                minHeight: 42,
                maxHeight: 96,
                color: ink,
                fontSize: 16,
                paddingVertical: 9,
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send"
              disabled={busy || !question.trim()}
              onPress={() => ask(question)}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: teal,
                alignItems: "center",
                justifyContent: "center",
                opacity: busy || !question.trim() ? 0.45 : pressed ? 0.7 : 1,
              })}
            >
              <Send size={19} color="white" />
            </Pressable>
          </View>
        </View>
      )}
      <View
        style={{
          flexDirection: "row",
          paddingVertical: 7,
          backgroundColor: "white",
          alignItems: "center",
        }}
      >
        {tabs.map((t, i) => {
          const Icon = [House, ArrowLeftRight, Wallet, ChartPie, UserRound][i],
            active = tab === t;
          return (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              disabled={busy}
              onPress={() => nav(t)}
              style={{ flex: 1, alignItems: "center", gap: 3 }}
            >
              {i === 2 ? (
                <Nemo size={39} mood="idle" />
              ) : (
                <View
                  style={{
                    padding: 7,
                    paddingHorizontal: 13,
                    borderRadius: 22,
                    backgroundColor: active ? mint : "transparent",
                  }}
                >
                  <Icon size={21} color={active ? teal : muted} />
                </View>
              )}
              <T size={12} b={active} color={active ? teal : muted}>
                {t}
              </T>
            </Pressable>
          );
        })}
      </View>
      {panel === "import" && <Import {...ctx} close={() => M(null)} />}
      {panel && panel !== "import" && (
        <Sheet
          close={() => M(null)}
          title={
            {
              math: "Your monthly estimate",
              payment: draft.id ? "Edit transaction" : "Record transaction",
              simulate: "Can I afford it?",
              budget: "Monthly limit",
              goal: "Savings goal",
              contribute: "Add savings",
              privacy: "Privacy and data",
              history: "Conversations",
              reminders: "Reminders",
            }[panel]
          }
        >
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
                if (
                  await write({
                    rows: [r, ...s.rows.filter((x) => x.id !== r.id)],
                  })
                )
                  H(r.date.slice(0, 7));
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
                  X("");
                  W("");
                  nav("Nemo");
                }}
              />
              {s.threads.map((t) => (
                <Box key={t.id}>
                  <T b>{t.messages[0]?.text}</T>
                  <Line>
                    <Btn
                      title="Continue"
                      kind="soft"
                      on={() => {
                        J(t.id);
                        L("");
                        X("");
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
                  : "Your account uses Supabase. Financial records, budgets and chat history are saved on your API server. The API processes PDFs in memory. Audio, recent chat text and financial summaries may be shared with Gemini when you use voice or chat."}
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
