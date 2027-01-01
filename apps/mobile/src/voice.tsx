import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, View, AppState } from "react-native";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { File } from "expo-file-system";
import * as Haptics from "expo-haptics";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Btn, Box, T, Nemo, Field, fail, teal } from "./ui";
import { Money } from "./forms";
import { upload } from "./forms";

export type Voice = {
  transcript: string;
  [key: string]: unknown;
  name?: string;
  ageRange?: string;
  employmentStatus?: string;
  occupation?: string;
  monthlyIncome?: number;
  annualSalary?: number;
  additionalIncome?: number;
  incomeSource?: string;
  paymentFrequency?: string;
  payday?: string;
  housing?: number;
  groceries?: number;
  transportation?: number;
  electricity?: number;
  utilities?: number;
  shopping?: number;
  dining?: number;
  entertainment?: number;
  subscriptions?: number;
  healthcare?: number;
  otherExpenses?: number;
  bills?: number;
  existingSavings?: number;
  outstandingDebt?: number;
  monthlyEMI?: number;
  otherCommitments?: number;
  monthlySavingsTarget?: number;
  financialGoals?: string;
  financialChallenges?: string;
  salary?: number;
  rent?: number;
  reserve?: number;
  debt?: number;
  emi?: number;
};

const moneyKeys = [
  ["monthlyIncome", "Monthly income"],
  ["housing", "Housing / rent"],
  ["groceries", "Groceries"],
  ["transportation", "Transportation"],
  ["bills", "Electricity / utilities"],
  ["shopping", "Shopping"],
  ["dining", "Dining"],
  ["subscriptions", "Subscriptions"],
  ["monthlySavingsTarget", "Monthly savings target"],
] as const;

export function VoiceInput({
  apply,
  chatMode = false,
  question,
}: {
  apply: (v: Voice) => void;
  chatMode?: boolean;
  question: string;
}) {
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const native = useAudioRecorderState(recorder, 100);
  const [phase, setPhase] = useState<
    | "idle"
    | "permission"
    | "preparing"
    | "listening"
    | "recording"
    | "processing"
    | "transcribing"
    | "reviewing"
    | "success"
    | "error"
  >("idle");
  const [draft, setDraft] = useState<Voice>();
  const [error, setError] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);
  const submitting = useRef(false);
  const pulse = useSharedValue(1);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReducedMotion(value);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      pulse.value = 1;
      return;
    }
    if (phase === "recording" || phase === "listening") {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.18, { duration: 700 }),
          withTiming(1, { duration: 700 }),
        ),
        -1,
        true,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = 1;
    }
  }, [phase, reducedMotion]);

  useEffect(() => {
    if (native.isRecording && phase !== "recording") setPhase("recording");
  }, [native.isRecording, phase]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" && recorder.isRecording) {
        void recorder.stop().catch(() => {});
        setPhase("idle");
      }
    });
    return () => subscription.remove();
  }, [recorder]);

  useEffect(
    () => () => {
      if (recorder.isRecording) void recorder.stop().catch(() => {});
    },
    [recorder],
  );

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
    opacity: phase === "recording" ? 0.22 + (pulse.value - 1) * 0.7 : 0.12,
  }));

  async function start() {
    if (submitting.current || recorder.isRecording) return;
    setError("");
    setPhase("permission");
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) throw Error("Microphone permission was denied.");
      setPhase("preparing");
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      setPhase("listening");
      await new Promise((resolve) =>
        setTimeout(resolve, reducedMotion ? 0 : 350),
      );
      recorder.record({ forDuration: 30 });
      setPhase("recording");
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setPhase("error");
      setError(e instanceof Error ? e.message : "Could not start recording.");
      fail(e);
    }
  }

  async function stop(cancel = false) {
    if (submitting.current) return;
    submitting.current = true;
    setPhase(cancel ? "idle" : "processing");
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (cancel) return;
      const status = await recorder.getStatus();
      const uri = status.url;
      if (!uri) throw Error("No recording file was created.");
      const file = new File(uri);
      if (!file.exists || file.size <= 0)
        throw Error("The recording is empty or unavailable.");
      setPhase("transcribing");
      const result = await upload<Voice>(
        uri,
        "nemo-voice.m4a",
        "audio/mp4",
        "/voice",
        { question },
      );
      setDraft(result);
      setPhase("reviewing");
    } catch (e) {
      setPhase("error");
      setError(e instanceof Error ? e.message : "Voice processing failed.");
      fail(e);
    } finally {
      submitting.current = false;
    }
  }

  const elapsed = Math.min(native.durationMillis || 0, 30000);
  const seconds = Math.floor(elapsed / 1000);
  const timer = `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  const meter = native.metering;
  const level =
    typeof meter === "number" ? Math.max(0, Math.min(1, (meter + 60) / 60)) : 0;
  const bars = [0.35, 0.55, 0.75, 1, 0.7, 0.45, 0.65].map((base, i) =>
    Math.max(3, base * level * 34 + (i % 2) * 2),
  );

  if (draft) {
    return (
      <Box>
        <T b>Here&apos;s what I understood</T>
        <Field
          label="Transcript"
          v={draft.transcript}
          set={(transcript) => setDraft({ ...draft, transcript })}
          multi
        />
        {!chatMode &&
          moneyKeys.map(([key, label]) =>
            draft[key] != null ? (
              <Money
                key={key}
                label={label}
                v={Math.round((draft[key] as number) * 100)}
                on={(v) => setDraft({ ...draft, [key]: v / 100 })}
              />
            ) : null,
          )}
        <Btn
          title={chatMode ? "Use message" : "Use reviewed values"}
          on={() => {
            apply(draft);
            setDraft(undefined);
            setPhase("success");
          }}
        />
        <Btn
          title="Record again"
          kind="soft"
          on={() => {
            setDraft(undefined);
            setPhase("idle");
          }}
        />
        <Btn
          title="Continue manually"
          kind="bare"
          on={() => {
            setDraft(undefined);
            setPhase("idle");
          }}
        />
      </Box>
    );
  }

  return (
    <Box>
      <T b>Talk to Nemo</T>
      <T size={13}>Nemo will focus on: {question}</T>
      {phase === "idle" || phase === "error" ? (
        <>
          {phase === "error" && <T color="#B42318">{error}</T>}
          <Nemo mood="idle" />
          <Btn
            title={phase === "error" ? "Retry recording" : "Record answer"}
            kind="soft"
            on={start}
          />
        </>
      ) : (
        <>
          <Nemo mood={phase === "recording" ? "listen" : "think"} />
          <View
            style={{
              alignItems: "center",
              minHeight: 150,
              justifyContent: "center",
            }}
          >
            <Animated.View
              style={[
                {
                  position: "absolute",
                  width: 118,
                  height: 118,
                  borderRadius: 59,
                  backgroundColor: teal,
                },
                ringStyle,
              ]}
            />
            <Pressable
              onPress={() => stop(false)}
              accessibilityRole="button"
              accessibilityLabel="Finish recording"
              style={{
                width: 88,
                height: 88,
                borderRadius: 44,
                backgroundColor: "#063F3B",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <T color="#FFFFFF" b>
                {phase === "recording" ? "Finish" : "..."}
              </T>
            </Pressable>
          </View>
          {phase === "recording" && (
            <>
              <T b center>
                I&apos;m listening...
              </T>
              <T center>
                {timer} · {30 - seconds}s remaining
              </T>
              <View
                style={{
                  height: 38,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                }}
              >
                {bars.map((height, i) => (
                  <View
                    key={i}
                    style={{
                      width: 4,
                      height,
                      borderRadius: 2,
                      backgroundColor: teal,
                    }}
                  />
                ))}
              </View>
              <Btn title="Finish recording" on={() => stop(false)} />
              <Btn title="Cancel recording" kind="bare" on={() => stop(true)} />
            </>
          )}
          {phase !== "recording" && (
            <T center>
              {{
                permission: "Requesting microphone permission...",
                preparing: "Preparing microphone...",
                listening: "I'm listening...",
                processing: "Preparing your recording...",
                transcribing: "Understanding your answer...",
              }[
                phase as
                  | "permission"
                  | "preparing"
                  | "listening"
                  | "processing"
                  | "transcribing"
              ] || ""}
            </T>
          )}
        </>
      )}
    </Box>
  );
}
