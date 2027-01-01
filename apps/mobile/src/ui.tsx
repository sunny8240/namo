import React, { useEffect, useState, type ReactNode } from "react";
import {
  Text,
  View,
  Pressable,
  TextInput,
  StyleSheet,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  AccessibilityInfo,
  Alert,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  cancelAnimation,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Ellipse,
  Path,
  Defs,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { X, Check } from "lucide-react-native";
import * as Haptics from "expo-haptics";
export const ink = "#123731",
  teal = "#08766B",
  muted = "#53716A",
  bg = "#E6F6F1",
  mint = "#C9F8E7",
  red = "#B63E43",
  gold = "#FFCD50";
export function fail(e: unknown) {
  Alert.alert("Nemo", e instanceof Error ? e.message : "Please try again.");
}
export function confirm(title: string, fn: () => void, action = "Confirm") {
  Alert.alert(title, "", [
    { text: "Cancel", style: "cancel" },
    { text: action, onPress: fn },
  ]);
}
export function T({
  children,
  size = 15,
  color = ink,
  b = false,
  center = false,
}: {
  children: ReactNode;
  size?: number;
  color?: string;
  b?: boolean;
  center?: boolean;
}) {
  return (
    <Text
      style={{
        fontSize: size,
        lineHeight: Math.ceil(size * 1.34),
        fontWeight: b ? "700" : "400",
        letterSpacing: size > 24 ? -0.9 : 0,
        color,
        textAlign: center ? "center" : "left",
        fontVariant: ["tabular-nums"],
      }}
    >
      {children}
    </Text>
  );
}
export function Line({ children }: { children: ReactNode }) {
  return <View style={styles.line}>{children}</View>;
}
export function Box({
  children,
  color = "white",
}: {
  children: ReactNode;
  color?: string;
}) {
  return (
    <View style={[styles.card, { backgroundColor: color }]}>{children}</View>
  );
}
export function Btn({
  title,
  on,
  kind = "primary",
  icon,
  disabled = false,
}: {
  title: string;
  on: () => void;
  kind?: "primary" | "soft" | "bare" | "danger" | "yellow";
  icon?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        on();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor:
            kind === "primary"
              ? teal
              : kind === "soft"
                ? "#DBF1E9"
                : kind === "yellow"
                  ? gold
                  : "transparent",
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
      ]}
    >
      {icon}
      <T
        size={15}
        b
        color={kind === "danger" ? red : kind === "primary" ? "white" : ink}
      >
        {title}
      </T>
    </Pressable>
  );
}
export function Field({
  label,
  v,
  set,
  hint = "",
  money = false,
  onFocusChange,
  secret = false,
  editable = true,
  maxLength,
  multi = false,
}: {
  label: string;
  v: string;
  set: (v: string) => void;
  hint?: string;
  money?: boolean;
  onFocusChange?: (focused: boolean) => void;
  secret?: boolean;
  editable?: boolean;
  maxLength?: number;
  multi?: boolean;
}) {
  const [visible, show] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T b size={13}>
        {label}
      </T>
      <View
        style={[
          styles.line,
          {
            backgroundColor: "white",
            borderRadius: 14,
            borderColor: "#C6DDD5",
            borderWidth: 1,
            paddingHorizontal: 14,
          },
        ]}
      >
        {money && <T color={muted}>₹</T>}
        <TextInput
          onFocus={() => onFocusChange?.(true)}
          onBlur={() => onFocusChange?.(false)}
          editable={editable}
          maxLength={maxLength}
          accessibilityLabel={label}
          value={v}
          onChangeText={set}
          multiline={multi}
          secureTextEntry={secret && !visible}
          autoCapitalize="none"
          keyboardType={
            money
              ? "decimal-pad"
              : label === "Email"
                ? "email-address"
                : "default"
          }
          placeholderTextColor="#729089"
          placeholder={hint}
          style={{
            flex: 1,
            color: ink,
            minHeight: 50,
            fontSize: 16,
            paddingVertical: 10,
          }}
        />
        {secret && (
          <Pressable onPress={() => show(!visible)}>
            <T color={teal}>{visible ? "Hide" : "Show"}</T>
          </Pressable>
        )}
      </View>
    </View>
  );
}
export function Picks({
  labels,
  value,
  on,
}: {
  labels: string[];
  value: string;
  on: (x: string) => void;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
      {labels.map((label) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityState={{ selected: value === label }}
          style={[
            styles.pill,
            { backgroundColor: value === label ? ink : "#E3F1EA" },
          ]}
          onPress={() => on(label)}
        >
          {value === label && <Check size={14} color="white" />}
          <T b size={13} color={value === label ? "white" : ink}>
            {label}
          </T>
        </Pressable>
      ))}
    </View>
  );
}
export function Meter({
  value,
  total,
  color = teal,
}: {
  value: number;
  total: number;
  color?: string;
}) {
  return (
    <View
      style={{
        height: 9,
        backgroundColor: "#E0EEE9",
        borderRadius: 5,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height: 9,
          width: (Math.max(
            0,
            Math.min(100, total ? (value / total) * 100 : 0),
          ) + "%") as `${number}%`,
          backgroundColor: value > total ? red : color,
          borderRadius: 5,
        }}
      />
    </View>
  );
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Modal transparent animationType="slide" visible onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{
          flex: 1,
          backgroundColor: "#072A2770",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            maxHeight: "92%",
            padding: 20,
            paddingBottom: 36,
            backgroundColor: bg,
            borderTopLeftRadius: 30,
            borderTopRightRadius: 30,
          }}
        >
          <Line>
            <T b size={21}>
              {title}
            </T>
            <Pressable
              accessibilityLabel="Close"
              onPress={close}
              style={{ padding: 12 }}
            >
              <X color={ink} />
            </Pressable>
          </Line>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 14, paddingVertical: 12 }}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Busy() {
  return (
    <View style={{ padding: 20 }}>
      <ActivityIndicator size="large" color={teal} />
    </View>
  );
}
export function Nemo({
  size = 95,
  mood = "wave",
}: {
  size?: number;
  mood?:
    "hide" | "jar" | "wave" | "think" | "listen" | "cheer" | "sad" | "idle";
}) {
  const bob = useSharedValue(0),
    [blink, close] = useState(false);
  useEffect(() => {
    let alive = true,
      timer: ReturnType<typeof setInterval>,
      timeout: ReturnType<typeof setTimeout>;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || !alive) return;
      const duration = mood === "cheer" ? 280 : mood === "listen" ? 450 : 1250;
      bob.value = withRepeat(
        withSequence(withTiming(1, { duration }), withTiming(0, { duration })),
        -1,
      );
      timer = setInterval(() => {
        close(true);
        timeout = setTimeout(() => close(false), 130);
      }, 4200);
    });
    return () => {
      alive = false;
      clearInterval(timer);
      clearTimeout(timeout);
      cancelAnimation(bob);
    };
  }, [mood]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: -bob.value * size * 0.045 },
      { rotate: (mood === "think" ? 8 : 3) * bob.value + "deg" },
    ],
  }));
  return (
    <Animated.View
      style={[{ width: size, height: size }, style]}
      accessible
      accessibilityLabel={"Nemo " + mood}
    >
      <Svg width={size} height={size} viewBox="0 0 160 160">
        <Defs>
          <RadialGradient id="body" cx="40%" cy="25%" r="74%">
            <Stop offset="0" stopColor="#CAFFED" />
            <Stop offset="65%" stopColor="#6FEDD1" />
            <Stop offset="1" stopColor="#20BBA9" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="80" cy="145" rx="47" ry="6" fill="#104D4518" />
        <Ellipse cx="52" cy="133" rx="17" ry="11" fill="#22AD9C" />
        <Ellipse cx="106" cy="133" rx="17" ry="11" fill="#22AD9C" />
        <Path d="M33 84Q5 87 10 110Q20 124 39 103" fill="#4CD8C2" />
        <Path
          d={
            mood === "wave"
              ? "M119 72Q142 37 152 56Q160 80 128 99"
              : "M126 82Q157 91 149 110Q136 123 122 98"
          }
          fill="#52E1C5"
        />
        <Path
          d="M20 87C20 47 48 17 83 17C118 17 140 50 140 88C140 126 115 139 79 139C42 139 20 121 20 87Z"
          fill="url(#body)"
        />
        <Path
          d="M44 46Q52 35 69 32"
          stroke="white"
          strokeWidth={6}
          opacity=".7"
          strokeLinecap="round"
        />
        {[55, 105].map((x) => (
          <React.Fragment key={x}>
            <Ellipse
              cx={x + (x === 55 ? -9 : 9)}
              cy="97"
              rx="11"
              ry="6"
              fill="#FFA799"
            />
            {blink || mood === "jar" || mood === "hide" || mood === "cheer" ? (
              <Path
                d={"M" + (x - 8) + " 81q8 -11 16 0"}
                stroke={ink}
                strokeWidth={4}
                fill="none"
              />
            ) : (
              <>
                <Ellipse
                  cx={x}
                  cy={mood === "think" ? 72 : 78}
                  rx="9"
                  ry="12"
                  fill="#11352E"
                />
                <Circle
                  cx={x - 3}
                  cy={mood === "think" ? 68 : 74}
                  r="3.4"
                  fill="white"
                />
              </>
            )}
          </React.Fragment>
        ))}
        <Path
          d={mood === "sad" ? "M72 100Q80 90 88 100" : "M71 94Q80 105 89 94"}
          stroke={ink}
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M129 10L132 20L142 23L132 26L129 36L126 26L116 23L126 20Z"
          fill="#FFBE51"
        />
        {mood === "hide" &&
          [54, 106].map((x) => (
            <Ellipse
              key={x}
              cx={x}
              cy="81"
              rx="20"
              ry="19"
              fill="url(#body)"
              stroke="#5ECCB9"
              strokeWidth="1.5"
            />
          ))}
        {mood === "jar" && (
          <>
            <Path
              d="M107 10l4 -8m10 14 9 -8m-4 17 12 -1"
              stroke="#FFD45A"
              strokeWidth={4}
              strokeLinecap="round"
            />
            <Path d="M71 92 Q80 95 89 92 Q81 109 71 92" fill="#60253C" />
            <Path
              d="M68 109 Q56 112 57 127L58 140 Q60 153 82 153 Q105 153 106 140L106 124 Q106 113 96 109Z"
              fill="#FFF4C1"
              stroke="white"
              strokeWidth={2}
            />
            {[69, 80, 92].map((x) => (
              <Circle
                key={x}
                cx={x}
                cy={x === 80 ? 136 : 132}
                r="10"
                fill="#FFB532"
                stroke="#FFDA77"
                strokeWidth={3}
              />
            ))}
            <Path
              d="M64 104Q82 98 99 104L99 112Q82 118 64 112Z"
              fill="#FFBD38"
            />
            <Ellipse cx="81" cy="104" rx="17" ry="4" fill="#FFE386" />
            <Path
              d="M76 104h11"
              stroke="#A06C1D"
              strokeWidth={2}
              strokeLinecap="round"
            />
            {[57, 107].map((x) => (
              <Ellipse
                key={x}
                cx={x}
                cy="120"
                rx="12"
                ry="11"
                fill="url(#body)"
              />
            ))}
            <Path d="M23 114l3 8 7 2-7 2-3 8-2-8-8-2 8-2Z" fill="#FFD45A" />
          </>
        )}
        {mood === "listen" && (
          <Path
            d="M144 51Q156 66 145 83"
            stroke={teal}
            strokeWidth={5}
            fill="none"
          />
        )}
      </Svg>
    </Animated.View>
  );
}
export const styles = StyleSheet.create({
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  card: { padding: 18, borderRadius: 22, gap: 12 },
  button: {
    minHeight: 50,
    paddingHorizontal: 13,
    borderRadius: 28,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 13,
    minHeight: 43,
    borderRadius: 22,
  },
  page: { padding: 20, gap: 16, paddingBottom: 50 },
});
