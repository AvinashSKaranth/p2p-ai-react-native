import * as React from "react";
import Slider from "@react-native-community/slider";
import { ScrollView, Switch, Text, TextInput, View } from "react-native";
import { SERVER_ORIGIN } from "@/lib/constants";
import { useAppState } from "@/hooks/use-app-state";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text selectable style={{ color: "#334155", fontWeight: "800" }}>
        {label}
      </Text>
      {children}
    </View>
  );
}

export default function SettingsScreen() {
  const app = useAppState();
  const settings = app.settings;
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 32 }}
      style={{ backgroundColor: "#f6f7fb" }}
    >
      <View style={{ backgroundColor: "white", borderRadius: 18, borderCurve: "continuous", padding: 16, gap: 18 }}>
        <Field label="Max Tokens">
          <TextInput
            keyboardType="number-pad"
            value={String(settings.maxTokens)}
            onChangeText={(value) => app.updateSettings({ maxTokens: Number(value) || 1 })}
            style={{
              minHeight: 44,
              borderRadius: 12,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: "#d7dde8",
              paddingHorizontal: 12,
              color: "#111827"
            }}
          />
        </Field>
        <Field label={`Temperature ${settings.temperature.toFixed(1)}`}>
          <Slider
            minimumValue={0}
            maximumValue={2}
            step={0.1}
            value={settings.temperature}
            minimumTrackTintColor="#1d4ed8"
            maximumTrackTintColor="#d7dde8"
            onValueChange={(temperature) => app.updateSettings({ temperature })}
          />
        </Field>
        <Field label="Top-K">
          <TextInput
            keyboardType="number-pad"
            value={String(settings.topK)}
            onChangeText={(value) => app.updateSettings({ topK: Number(value) || 1 })}
            style={{
              minHeight: 44,
              borderRadius: 12,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: "#d7dde8",
              paddingHorizontal: 12,
              color: "#111827"
            }}
          />
        </Field>
      </View>

      <View style={{ backgroundColor: "white", borderRadius: 18, borderCurve: "continuous", padding: 16, gap: 18 }}>
        <Text selectable style={{ color: "#334155", fontWeight: "800" }}>
          Peer Server Settings
        </Text>
        <Field label="Host">
          <TextInput
            value={settings.peerHost}
            onChangeText={(peerHost) => app.updateSettings({ peerHost })}
            autoCapitalize="none"
            autoCorrect={false}
            style={{
              minHeight: 44,
              borderRadius: 12,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: "#d7dde8",
              paddingHorizontal: 12,
              color: "#111827"
            }}
          />
        </Field>
        <Field label="Port">
          <TextInput
            keyboardType="number-pad"
            value={String(settings.peerPort)}
            onChangeText={(value) => app.updateSettings({ peerPort: Number(value) || 443 })}
            style={{
              minHeight: 44,
              borderRadius: 12,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: "#d7dde8",
              paddingHorizontal: 12,
              color: "#111827"
            }}
          />
        </Field>
        <Field label="Path">
          <TextInput
            value={settings.peerPath}
            onChangeText={(peerPath) => app.updateSettings({ peerPath })}
            autoCapitalize="none"
            autoCorrect={false}
            style={{
              minHeight: 44,
              borderRadius: 12,
              borderCurve: "continuous",
              borderWidth: 1,
              borderColor: "#d7dde8",
              paddingHorizontal: 12,
              color: "#111827"
            }}
          />
        </Field>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text selectable style={{ color: "#334155", fontWeight: "800" }}>
            Secure (WSS)
          </Text>
          <Switch
            value={settings.peerSecure}
            onValueChange={(peerSecure) => app.updateSettings({ peerSecure })}
            trackColor={{ false: "#d7dde8", true: "#1d4ed8" }}
            thumbColor="white"
          />
        </View>
      </View>

      <View style={{ backgroundColor: "white", borderRadius: 18, borderCurve: "continuous", padding: 16, gap: 10 }}>
        <Text selectable style={{ color: "#334155", fontWeight: "800" }}>
          Peer ID
        </Text>
        <Text selectable style={{ color: "#475569", lineHeight: 21 }}>
          {app.peerId || "Waiting for PeerJS"}
        </Text>
        <Text selectable style={{ color: "#334155", fontWeight: "800", marginTop: 8 }}>
          API Server URL
        </Text>
        <Text selectable style={{ color: "#475569", lineHeight: 21 }}>
          {SERVER_ORIGIN}
        </Text>
        {app.peerError ? (
          <Text selectable style={{ color: "#b91c1c", lineHeight: 20 }}>
            {app.peerError}
          </Text>
        ) : null}
      </View>
    </ScrollView>
  );
}
