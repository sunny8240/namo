import { StatusBar } from "expo-status-bar";
import React, { useState, useEffect, useRef } from "react";
import {
  Pressable,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Linking,
  BackHandler,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import { useForm, Controller } from "react-hook-form";
import { summary, type Space } from "@nemo/shared";
import { connect, supa, load, persist, query, schedule } from "../src/runtime";
import {
  Nemo,
  T,
  Btn,
  Field,
  styles,
  teal,
  bg,
  Busy,
  muted,
  fail,
} from "../src/ui";
import { Setup } from "../src/setup";
import { Main } from "../src/main";
import type { Ctx } from "../src/types";
export default function Index() {
  const [snap, set] = useState<{ data: Space; rev: number }>(),
    [loading, wait] = useState(true),
    [editing, edit] = useState(false),
    [page, go] = useState("Welcome");
  const busy = useRef(false);
  const [cover, setCover] = useState(false);
  const demo = false;
  const {
    control,
    getValues,
    reset: clearForm,
  } = useForm({
    defaultValues: { email: "", password: "" },
  });
  async function enter() {
    wait(true);
    try {
      const data = await load(false);

      set(data);
      edit(false);
      schedule(data.data.prefs).catch(() => {});
    } catch (e) {
      fail(e);
      go("Retry");
    } finally {
      wait(false);
    }
  }
  async function logout() {
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    if (!demo) await supa?.auth.signOut({ scope: "local" }).catch(() => {});
    clearForm();
    query.clear();
    set(undefined);
    go("Welcome");
    edit(false);
  }
  useEffect(() => {
    async function link(url: string | null) {
      if (!url?.startsWith("nemofinance://") || !supa) return false;
      const params = new URLSearchParams(url.split("#")[1] || "");
      const access_token = params.get("access_token"),
        refresh_token = params.get("refresh_token");
      if (!access_token || !refresh_token) return false;
      const { error } = await supa.auth.setSession({
        access_token,
        refresh_token,
      });
      if (error) throw error;
      if (params.get("type") === "recovery") {
        set(undefined);
        go("New password");
        wait(false);
      } else await enter();
      return true;
    }
    const sub = Linking.addEventListener("url", (e) => {
      void link(e.url).catch(fail);
    });
    (async () => {
      try {
        if(!supa)await connect("https://nemo-ai-backend.onrender.com");
        if (await link((await Linking.getInitialURL()) ?? null)) return;
        if ((await supa?.auth.getSession())?.data.session) await enter();
      } catch (e) {
        fail(e);
      } finally {
        wait(false);
      }
    })();
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const b = BackHandler.addEventListener("hardwareBackPress", () => {
      if (editing && snap?.data.ready) {
        edit(false);
        return true;
      }
      if (!snap && page !== "Welcome") {
        go("Welcome");
        return true;
      }
      return false;
    });
    return () => b.remove();
  }, [editing, page, snap]);
  async function auth() {
    if (!supa)
      return Alert.alert(
        "Connection unavailable",
        "Restart Nemo to reconnect.",
      );
    const { email, password } = getValues();
    wait(true);
    try {
      const redirectTo = "nemofinance://";
      if (page === "Reset password") {
        const { error } = await supa.auth.resetPasswordForEmail(email.trim(), {
          redirectTo,
        });
        if (error) throw error;
        Alert.alert("Check your inbox", "Open the reset link on this phone.");
        go("Sign in");
        return;
      }
      if (page === "New password") {
        const { error } = await supa.auth.updateUser({ password });
        if (error) throw error;
        await enter();
        return;
      }
      const { data, error } =
        page === "Create account"
          ? await supa.auth.signUp({
              email: email.trim(),
              password,
              options: { emailRedirectTo: redirectTo },
            })
          : await supa.auth.signInWithPassword({
              email: email.trim(),
              password,
            });
      if (error) throw error;
      if (!data.session) {
        Alert.alert(
          "Verify your email",
          "Follow your email link, then sign in.",
        );
        go("Sign in");
        return;
      }
      await enter();
    } catch (e) {
      fail(e);
    } finally {
      wait(false);
    }
  }
  async function save(data: Space) {
    if (!snap || busy.current) return false;
    busy.current = true;
    try {
      const alerts: string[] = [];
      if (data.prefs.alerts)
        for (const period of Object.keys(data.budgets)) {
          const a = summary(data, period);
          for (const [k, limit] of Object.entries(data.budgets[period]))
            for (const threshold of [80, 100]) {
              const token = [period, k, threshold].join("/");
              if (
                limit &&
                (k === "Total" ? a.spent : a.by[k] || 0) * 100 >=
                  limit * threshold &&
                !data.alerts.includes(token)
              )
                alerts.push(token);
            }
        }
      const next = { ...data, alerts: [...data.alerts, ...alerts].slice(-500) };
      const rev = await persist(demo, snap.rev, next);
      set({ data: next, rev });
      if (alerts.length)
        Notifications.scheduleNotificationAsync({
          content: {
            title: "Nemo",
            body: "A spending limit needs your attention.",
            data: { tab: "Plan" },
          },
          trigger: null,
        }).catch(() => {});
      return true;
    } catch (e) {
      fail(e);
      return false;
    } finally {
      busy.current = false;
    }
  }
  const ctx: Ctx | undefined = snap
    ? { s: snap.data, save, demo, logout, edit }
    : undefined;
  if (!loading && !ctx && page === "Welcome")
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#083C37" }}>
        <StatusBar style="light" />
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24 }}>
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: 22,
              paddingVertical: 34,
            }}
          >
            <Nemo size={232} mood="jar" />
            <T b size={27} center color="white">
              Ask me before you{"\n"}spend. I’ll check.
            </T>
          </View>
          <Btn
            title="Get started"
            kind="yellow"
            on={() => go("Create account")}
          />
          <Pressable
            accessibilityRole="button"
            style={{ padding: 20 }}
            onPress={() => go("Sign in")}
          >
            <T center color="#D5F5EE" b>
              I already have an account
            </T>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {loading ? (
          <View
            style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
          >
            <Nemo size={145} />
            <T b size={34}>
              nemo
            </T>
            <Busy />
            <T color={muted}>
              Connecting to Nemo… The first connection can take a minute.
            </T>
          </View>
        ) : ctx ? (
          editing || !ctx.s.ready ? (
            <Setup {...ctx} />
          ) : (
            <Main {...ctx} />
          )
        ) : (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.page,
              { flexGrow: 1, justifyContent: "center" },
            ]}
          >
            {page === "Retry" ? (
              <>
                <Btn title="Retry connection" on={() => enter()} />
                <Btn title="Sign out" on={logout} kind="bare" />
              </>
            ) : (
              <>
                <View style={{ alignItems: "center" }}>
                  <Nemo size={132} mood={cover ? "hide" : "wave"} />
                </View>
                <T size={30} b>
                  {page}
                </T>
                {page !== "New password" && (
                  <Controller
                    control={control}
                    name="email"
                    render={({ field }) => (
                      <Field
                        label="Email"
                        v={field.value}
                        set={field.onChange}
                      />
                    )}
                  />
                )}
                {page !== "Reset password" && (
                  <Controller
                    control={control}
                    name="password"
                    render={({ field }) => (
                      <Field
                        label="Password"
                        onFocusChange={setCover}
                        secret
                        v={field.value}
                        set={field.onChange}
                      />
                    )}
                  />
                )}
                <Btn
                  title={page === "New password" ? "Save password" : page}
                  on={auth}
                />
                {page === "Sign in" && (
                  <Btn
                    title="Forgot password?"
                    kind="soft"
                    on={() => go("Reset password")}
                  />
                )}
                <Btn title="Back" kind="bare" on={() => go("Welcome")} />
              </>
            )}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
