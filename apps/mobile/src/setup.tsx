import React, { useState, useRef } from "react";
import { View, ScrollView, Alert, type ScrollViewInstance } from "react-native";
import {
  uid,
  categories,
  cash,
  sum,
  monthly,
  profile,
  type Profile,
} from "@nemo/shared";
import type { Ctx } from "./types";
import {
  Field,
  T,
  Box,
  Btn,
  Line,
  Nemo,
  Picks,
  Meter,
  Sheet,
  Busy,
  fail,
  confirm,
  muted,
  styles,
  teal,
} from "./ui";
import { Import, Money } from "./forms";
import { VoiceInput, type Voice } from "./voice";
type Source = Profile["sources"][number];
const prompts = [
  "What should I call you?",
  "How are you paid?",
  "What do you usually spend?",
  "What are you setting aside?",
  "What matters most?",
  "Add a bank statement?",
  "Does this look right?",
];
export function Setup({ s, save, demo, edit, logout }: Ctx) {
  const [p, P] = useState(s.profile),
    [step, J] = useState(s.ready ? 0 : s.step),
    [voice, V] = useState(false),
    [show, F] = useState(false),
    [version, K] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const patch = (x: Partial<Profile>) => P((old) => ({ ...old, ...x }));
  function source(index: number, delta: Partial<Source>) {
    patch({
      sources: p.sources.map((a, i) => (i === index ? { ...a, ...delta } : a)),
    });
  }
  function apply(v: Voice) {
    const next = { ...p, planned: { ...p.planned }, sources: [...p.sources] };
    if (v.name) next.name = v.name;
    if (v.ageRange) next.age = v.ageRange;
    if (v.employmentStatus) next.job = v.employmentStatus;
    if (v.occupation) next.role = v.occupation;
    if (v.payday) next.payday = v.payday;
    const income = v.monthlyIncome ?? v.salary;
    if (income != null) {
      next.sources[0] = {
        id: p.sources[0]?.id || uid(),
        name: v.incomeSource || "Income",
        value: Math.round(income * 100),
        frequency: "Monthly",
      };
    }
    const planned: Record<string, number | undefined> = {
      Housing: v.housing ?? v.rent,
      Groceries: v.groceries,
      Transport: v.transportation,
      Bills: v.bills ?? v.electricity ?? v.utilities,
      Shopping: v.shopping,
      Dining: v.dining,
      Entertainment: v.entertainment,
      Subscriptions: v.subscriptions,
      Health: v.healthcare,
      Other: v.otherExpenses,
    };
    for (const [category, amount] of Object.entries(planned))
      if (amount != null) next.planned[category] = Math.round(amount * 100);
    if (v.existingSavings != null) next.savings = Math.round(v.existingSavings * 100);
    if (v.outstandingDebt != null) next.debt = Math.round(v.outstandingDebt * 100);
    if (v.monthlyEMI != null) next.emi = Math.round(v.monthlyEMI * 100);
    if (v.monthlySavingsTarget != null)
      next.reserve = Math.round(v.monthlySavingsTarget * 100);
    if (v.financialChallenges) next.challenge = v.financialChallenges;
    if (v.financialGoals) next.priority = v.financialGoals;
    P(next);
    K(version + 1);
    V(false);
  }
  async function move(n: number, quit = false) {
    if (!p.name.trim()) return Alert.alert("Enter your first name.");
    if (!profile.safeParse(p).success)
      return Alert.alert(
        "Check your details",
        "Each added income source needs a name and a positive amount. Remove unused sources.",
      );
    if (
      !(await save({
        ...s,
        profile: p,
        step: Math.min(6, n),
        ready: s.ready || n === 7,
      }))
    )
      return;
    if (quit) {
      if (s.ready) edit(false);
      else logout();
      return;
    }
    if (n === 7) {
      edit(false);
      return;
    }
    J(n);
    scroll.current?.scrollTo({ y: 0 });
  }
  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.page}
    >
      <Line>
        <T color={teal} b>
          STEP {step + 1} / 7
        </T>
        <Btn kind="bare" title="Save & exit" on={() => move(step, true)} />
      </Line>
      <Meter value={step + 1} total={7} />
      <Line>
        <View style={{ flex: 1 }}>
          <T size={25} b>
            {prompts[step]}
          </T>
        </View>
        <Nemo mood={step === 6 ? "cheer" : "wave"} />
      </Line>
      {!demo && (
        <Btn
          title={voice ? "Switch to typing" : "Use voice for amounts"}
          kind="soft"
          on={() => V(!voice)}
        />
      )}
      {voice &&       <VoiceInput apply={apply} question={prompts[step]} />}
      <View key={version + "-" + step} style={{ gap: 14 }}>
        {step === 0 && (
          <>
            <Field
              label="First name"
              v={p.name}
              set={(name) => patch({ name })}
            />
            <T>Age range</T>
            <Picks
              labels={["18–24", "25–34", "35–49", "50+", "Prefer not to say"]}
              value={p.age}
              on={(age) => patch({ age })}
            />
            <T>Employment</T>
            <Picks
              labels={["Employed", "Student", "Freelance", "Other"]}
              value={p.job}
              on={(job) => patch({ job })}
            />
            <Field
              label="Occupation"
              v={p.role}
              set={(role) => patch({ role })}
            />
          </>
        )}
        {step === 1 && (
          <>
            <T>
              Enter your expected amounts here. Record actual receipts
              separately in Activity.
            </T>
            {p.sources.map((a, i) => (
              <Box key={a.id}>
                <Field
                  label={i ? "Additional income" : "Primary income"}
                  v={a.name}
                  set={(name) => source(i, { name })}
                />
                <Money
                  label="Amount per selected period"
                  v={a.value}
                  on={(value) => source(i, { value })}
                />
                <Picks
                  labels={["Monthly", "Weekly", "Fortnightly", "Annual"]}
                  value={a.frequency}
                  on={(f) => source(i, { frequency: f as Source["frequency"] })}
                />
                <Btn
                  kind="danger"
                  title="Remove source"
                  on={() =>
                    patch({ sources: p.sources.filter((x) => x.id !== a.id) })
                  }
                />
              </Box>
            ))}
            <Btn
              kind="soft"
              title="+ Income source"
              on={() =>
                patch({
                  sources: [
                    ...p.sources,
                    {
                      name: p.sources.length ? "" : "Salary",
                      value: 0,
                      frequency: "Monthly",
                      id: uid(),
                    },
                  ],
                })
              }
            />
            <Field
              label="Payday"
              v={p.payday}
              hint="e.g. Last working day"
              set={(payday) => patch({ payday })}
            />
          </>
        )}
        {step === 2 && (
          <>
            <T>
              Enter monthly estimates. Recorded expenses in the same category
              reduce the outstanding plan.
            </T>
            {categories.map((k) => (
              <Money
                key={k}
                label={k}
                v={p.planned[k] || 0}
                on={(v) => patch({ planned: { ...p.planned, [k]: v } })}
              />
            ))}
          </>
        )}
        {step === 3 &&
          (
            [
              ["savings", "Existing savings"],
              ["reserve", "Monthly savings allocation"],
              ["debt", "Outstanding debt"],
              ["emi", "Monthly debt repayments"],
              ["bills", "Other commitments, excluding earlier estimates"],
            ] as const
          ).map(([k, label]) => (
            <Money
              key={k}
              v={p[k]}
              label={label}
              on={(v) => patch({ [k]: v })}
            />
          ))}
        {step === 4 && (
          <>
            <T>Choose one priority</T>
            <Picks
              labels={[
                "Emergency savings",
                "Manage spending",
                "Pay off debt",
                "Major purchase",
                "Financial wellness",
              ]}
              value={p.priority}
              on={(priority) => patch({ priority })}
            />
            <Field
              label="What do you find difficult?"
              v={p.challenge}
              set={(challenge) => patch({ challenge })}
              hint="e.g. Dividing my salary"
              multi
            />
          </>
        )}
        {step === 5 && (
          <>
            <T>
              Import confirmed payments or continue with estimates. You can add
              a statement from Activity later.
            </T>
            <Btn title="Review a PDF" on={() => F(true)} />
            <T>{s.rows.length} payments saved</T>
          </>
        )}
        {step === 6 &&
          [
            p.name + " · " + p.age + " " + p.job + " " + p.role,
            "Expected monthly " +
              cash(sum(p.sources.map(monthly))) +
              " · " +
              p.payday,
            "Planned expenses " + cash(sum(Object.values(p.planned))),
            "Savings allocation " +
              cash(p.reserve) +
              " · repayments and other commitments " +
              cash(p.emi + p.bills),
            p.priority + " " + p.challenge,
            s.rows.length + " payments recorded",
          ].map((label, i) => (
            <Box key={i}>
              <T>{label || "Optional"}</T>
              <Btn title="Edit" kind="soft" on={() => move(i)} />
            </Box>
          ))}
      </View>
      <Btn
        title={
          step === 6
            ? "Open dashboard"
            : step === 5
              ? "Continue to review"
              : "Continue"
        }
        on={() => move(step + 1)}
      />
      {step > 0 ? (
        <Btn
          kind="bare"
          title="Back"
          on={() => {
            J(step - 1);
            scroll.current?.scrollTo({ y: 0 });
          }}
        />
      ) : (
        <Btn
          kind="bare"
          title={s.ready ? "Cancel edits" : "Exit"}
          on={() => (s.ready ? edit(false) : logout())}
        />
      )}
      {show && (
        <Import
          s={{ ...s, profile: p }}
          save={save}
          demo={demo}
          close={() => F(false)}
        />
      )}
    </ScrollView>
  );
}
