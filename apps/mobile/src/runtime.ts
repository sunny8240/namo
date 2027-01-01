import "react-native-url-polyfill/auto";
import * as Secure from "expo-secure-store";
import * as Notifications from "expo-notifications";
import { createClient, processLock } from "@supabase/supabase-js";
import { blank, iso, space, type Space } from "@nemo/shared";
import Async from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";
import { File, Paths, UploadType } from "expo-file-system";
import { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
export const ui = create<{ hidden: boolean; toggle: () => void }>((set) => ({
  hidden: false,
  toggle: () => set((s) => ({ hidden: !s.hidden })),
}));
export const query = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 0 } },
});
const key = "nemo.local.v1";
export const config = {
  api: process.env.EXPO_PUBLIC_API_URL || "",
  auth: process.env.EXPO_PUBLIC_SUPABASE_URL || "",
  publish: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
};
const storage = {
  async getItem(k: string) {
    const n = Number(await Secure.getItemAsync(k));
    if (!n) return null;
    let v = "";
    for (let i = 0; i < n; i++) {
      const chunk = await Secure.getItemAsync(k + "." + i);
      if (!chunk) return null;
      v += chunk;
    }
    return v;
  },
  async removeItem(k: string) {
    const n = Number(await Secure.getItemAsync(k));
    await Secure.deleteItemAsync(k);
    for (let i = 0; i < n; i++) await Secure.deleteItemAsync(k + "." + i);
  },
  async setItem(k: string, v: string) {
    await storage.removeItem(k);
    const pieces = v.match(/[\s\S]{1,450}/gu) || [];
    for (let i = 0; i < pieces.length; i++)
      await Secure.setItemAsync(k + "." + i, pieces[i]);
    await Secure.setItemAsync(k, String(pieces.length));
  },
};
function makeClient() {
  return config.auth && config.publish && config.api
    ? createClient(config.auth, config.publish, {
        auth: {
          storage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
          lock: processLock,
        },
      })
    : null;
}
export let supa = makeClient();
AppState.addEventListener("change", (s) =>
  s === "active" ? supa?.auth.startAutoRefresh() : supa?.auth.stopAutoRefresh(),
);
export async function call(path: string, data?: unknown) {
  const session = (await supa?.auth.getSession())?.data.session;
  if (!session) throw Error("Live services require a configured account.");
  const form = data instanceof FormData,
    controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 95000);
  try {
    const r = await fetch(config.api.replace(/\/$/, "") + path, {
      method: data ? (path === "/workspace" ? "PUT" : "POST") : "GET",
      headers: {
        Authorization: "Bearer " + session.access_token,
        ...(form ? {} : { "Content-Type": "application/json" }),
      },
      body: form ? data : data ? JSON.stringify(data) : undefined,
      signal: controller.signal,
    });
    const result = await r
      .json()
      .catch(() => ({ error: "Check API availability and request limits." }));
    if (!r.ok || result.error) throw Error(result.error || "Request failed.");
    return result;
  } finally {
    clearTimeout(timer);
  }
}

export async function uploadFile<T extends object>(
  uri: string,
  name: string,
  type: string,
  path: string,
  parameters: Record<string, string> = {},
): Promise<T> {
  const session = (await supa?.auth.getSession())?.data.session;
  if (!session) throw Error("Live services require a configured account.");
  const source = new File(uri);
  if (!source.exists || source.size <= 0)
    throw Error("The selected file is empty or unavailable.");
  if (source.size > 5 * 1024 * 1024)
    throw Error("Choose a file under 5 MB.");

  const safeName = name.replace(/[^\w.-]+/g, "_").slice(-120) || "upload";
  const uploadFile = new File(Paths.cache, safeName);
  if (uploadFile.exists) uploadFile.delete();
  await source.copy(uploadFile);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 95000);
  try {
    const result = await uploadFile.upload(
      config.api.replace(/\/$/, "") + path,
      {
        httpMethod: "POST",
        uploadType: UploadType.MULTIPART,
        fieldName: "file",
        mimeType: type,
        parameters,
        headers: { Authorization: "Bearer " + session.access_token },
        signal: controller.signal,
      },
    );
    const body: unknown = JSON.parse(result.body || "{}");
    if (
      result.status < 200 ||
      result.status >= 300 ||
      (typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof body.error === "string" &&
        body.error)
    ) {
      const message =
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof body.error === "string"
          ? body.error
          : "Upload failed.";
      throw Error(message);
    }
    if (typeof body !== "object" || body === null)
      throw Error("The server returned an invalid response.");
    return body as T;
  } finally {
    clearTimeout(timer);
    if (uploadFile.exists) uploadFile.delete();
  }
}
export function demoData() {
  const s = blank();
  s.ready = true;
  s.profile.name = "Sunny";
  s.profile.reserve = 1000000;
  s.profile.sources = [
    { id: "salary", name: "Salary", value: 5000000, frequency: "Monthly" },
  ];
  const month = iso().slice(0, 7);
  s.rows = [
    "Salary",
    "Rent",
    "Market",
    "Metro",
    "Electricity",
    "Streaming",
    "Clothing",
    "Cafe",
  ].map((name, i) => ({
    name,
    id: "demo" + i,
    type: i ? "Expense" : "Income",
    cat: [
      "Income",
      "Housing",
      "Groceries",
      "Transport",
      "Bills",
      "Subscriptions",
      "Shopping",
      "Dining",
    ][i],
    value: [50000, 12000, 5000, 3000, 2000, 500, 1500, 1000][i] * 100,
    source: "Manual",
    date: month + "-0" + Math.min(i + 1, new Date().getDate()),
  }));
  s.budgets[month] = { Total: 3500000, Shopping: 450000, Groceries: 800000 };
  s.goals = [
    {
      id: "emergency",
      name: "Emergency fund",
      target: 6000000,
      date: iso(new Date(new Date().getFullYear() + 1, 0, 1)),
      entries: [{ date: iso(), value: 1800000 }],
    },
  ];
  return s;
}
export async function load(
  demo: boolean,
  fresh = false,
): Promise<{ rev: number; data: Space }> {
  if (demo) {
    const saved = await Async.getItem(key);
    const data = fresh
      ? blank()
      : saved
        ? space.parse(JSON.parse(saved))
        : demoData();
    if (fresh) await Async.setItem(key, JSON.stringify(data));
    return { rev: 0, data };
  }
  const result = await query.fetchQuery({
    queryKey: ["workspace"],
    queryFn: () => call("/workspace"),
  });
  return {
    rev: result.rev,
    data: result.data ? space.parse(result.data) : blank(),
  };
}
export async function persist(demo: boolean, rev: number, data: Space) {
  if (!space.safeParse(data).success)
    throw Error("Check amounts, names, dates and field lengths.");
  if (demo) {
    await Async.setItem(key, JSON.stringify(data));
    return rev + 1;
  }
  return (await call("/workspace", { rev, data })).rev as number;
}
export async function reset() {
  await Async.removeItem(key);
}
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});
export async function schedule(p: Space["prefs"]) {
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("nemo", {
      name: "Nemo reminders",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  if (
    Object.values(p).some(Boolean) &&
    !(await Notifications.requestPermissionsAsync()).granted
  )
    throw Error("Enable notifications in device settings first.");
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const [active, day, body, tab] of [
    [p.saving, 5, "Check your savings goals.", "Plan"],
    [p.budget, 15, "Review your monthly plan.", "Plan"],
    [p.summary, 1, "Your monthly overview is ready.", "Home"],
  ] as const) {
    if (active)
      await Notifications.scheduleNotificationAsync({
        content: { title: "Nemo", body, data: { tab } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
          day,
          hour: 9,
          minute: 0,
          channelId: "nemo",
        },
      });
  }
}

const apiKey = "nemo.endpoint.v1";
export async function restoreConnection() {
  if (supa) return;
  const cached = await Async.getItem(apiKey);
  if (cached) {
    Object.assign(config, JSON.parse(cached));
    supa = makeClient();
  }
}
export async function connect(input: string) {
  const url = new URL(input.trim());
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("Use your trusted HTTPS server origin.");
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 95000);
  try {
    const response = await fetch(url.origin + "/client-config", {
      signal: controller.signal,
    });
    const data = await response.json();
    if (
      !response.ok ||
      !data.auth?.startsWith("https://") ||
      !data.publish ||
      data.publish.startsWith("sb_secret")
    )
      throw Error("This address does not provide Nemo client configuration.");
    Object.assign(config, {
      api: url.origin + "/api/v1",
      auth: data.auth,
      publish: data.publish,
    });
    supa = makeClient();
    await Async.setItem(apiKey, JSON.stringify(config));
  } finally {
    clearTimeout(timer);
  }
}
export async function disconnect() {
  await supa?.auth.signOut({ scope: "local" });
  supa = null;
  await Async.removeItem(apiKey);
  Object.assign(config, { auth: "", publish: "", api: "" });
}
