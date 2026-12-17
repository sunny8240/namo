import React, { useState, useEffect, useRef } from "react";
import {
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
import {
  config,
  connect,
  disconnect,
  restoreConnection,
  supa,
  load,
  persist,
  query,
  reset,
  schedule,
} from "../src/runtime";
import {
  Nemo,
  T,
  Box,
  Btn,
  Field,
  styles,
  teal,
  bg,
  Busy,
  fail,
  muted,
  confirm,
  mint,
} from "../src/ui";
import { Setup } from "../src/setup";
import { Main } from "../src/main";
import type { Ctx } from "../src/types";
export default function Index() {
  const [snap, set] = useState<{ data: Space; rev: number }>(),
    [demo, offline] = useState(false),
    [loading, wait] = useState(true),
    [editing, edit] = useState(false),
    [page, go] = useState("Welcome");
  const busy = useRef(false);
  const [endpoint, endpointSet] = useState("");
  const {
    control,
    getValues,
    reset: clearForm,
  } = useForm({
    defaultValues: { email: "", password: "" },
  });
  async function enter(local = false, fresh = false) {
    wait(true);
    try {
      const data = await load(local, fresh);
      offline(local);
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
    offline(false);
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
        await restoreConnection();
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
    if (!supa) return;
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
            {page === "Welcome" ? (
              <>
                <Box color={mint}>
                  <T b size={23}>
                    nemo
                  </T>
                  <View style={{ alignItems: "center" }}>
                    <Nemo size={210} />
                  </View>
                  <T size={34} b>
                    What's left after payday?
                  </T>
                  <T size={17}>
                    See your spending, protect your goals and try a purchase
                    before you make it.
                  </T>
                </Box>
                {supa ? (
                  <>
                    <Btn
                      title="Create account"
                      on={() => go("Create account")}
                    />
                    <Btn title="Sign in" kind="soft" on={() => go("Sign in")} />
                  </>
                ) : (
                  <T color={muted}>
                    Offline preview · Use fictional data on this device. Connect
                    your own server for accounts, Gemini and voice.
                  </T>
                )}
                <Btn
                  title="Open offline demo"
                  on={() => enter(true)}
                  kind={supa ? "soft" : "primary"}
                />
                <Btn
                  title="Start a blank local plan"
                  kind="bare"
                  on={() =>
                    confirm("Replace the local demo with an empty plan?", () =>
                      enter(true, true),
                    )
                  }
                />
                <Btn
                  title="Restore sample data"
                  kind="bare"
                  on={() =>
                    confirm("Replace all local demo entries?", () => {
                      void reset()
                        .then(() => enter(true))
                        .catch(fail);
                    })
                  }
                />
                {supa ? (
                  <>
                    <T center color={muted} size={12}>
                      {config.api}
                    </T>
                    {!process.env.EXPO_PUBLIC_API_URL && (
                      <Btn
                        title="Disconnect server"
                        kind="bare"
                        on={() =>
                          confirm("Remove this connection?", async () => {
                            wait(true);
                            try {
                              await disconnect();
                            } catch (e) {
                              fail(e);
                            } finally {
                              wait(false);
                            }
                          })
                        }
                      />
                    )}
                  </>
                ) : (
                  <Btn
                    title="Connect my server"
                    kind="soft"
                    on={() => go("Connect")}
                  />
                )}
              </>
            ) : page === "Connect" ? (
              <>
                <Nemo />
                <T b size={27}>
                  Connect to Nemo
                </T>
                <T>
                  Only use a server you control. It receives login tokens,
                  records, documents and audio. Never enter secret keys here.
                </T>
                <Field
                  label="Server origin"
                  v={endpoint}
                  set={endpointSet}
                  hint="https://your-api.example.com"
                />
                <Btn
                  title="Connect securely"
                  on={async () => {
                    wait(true);
                    try {
                      await connect(endpoint);
                      go("Welcome");
                    } catch (e) {
                      fail(e);
                    } finally {
                      wait(false);
                    }
                  }}
                />
                <Btn title="Cancel" kind="bare" on={() => go("Welcome")} />
              </>
            ) : page === "Retry" ? (
              <>
                <Btn title="Retry connection" on={() => enter()} />
                <Btn title="Sign out" on={logout} kind="bare" />
              </>
            ) : (
              <>
                <Nemo />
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
