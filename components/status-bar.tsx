import { Pressable, Text, View } from "react-native";
import type { ConnectionStatus, ProviderStatus } from "@/types/chat";

function dot(color: string) {
  return <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />;
}

function providerText(status: ProviderStatus) {
  if (status === "ready") return { label: "Provider Ready", color: "#16a34a" };
  if (status === "busy") return { label: "Processing task", color: "#ca8a04" };
  return { label: "Requester Only", color: "#6b7280" };
}

function connectionText(status: ConnectionStatus) {
  if (status === "connected") return { label: "Connected", color: "#16a34a" };
  if (status === "reconnecting") return { label: "Reconnecting", color: "#ca8a04" };
  return { label: "Disconnected", color: "#dc2626" };
}

export function StatusBar({
  providerStatus,
  connectionStatus,
  expanded,
  peerId,
  tasksCompleted,
  heartbeatFailures,
  peerServerUrl,
  onPress
}: {
  providerStatus: ProviderStatus;
  connectionStatus: ConnectionStatus;
  expanded: boolean;
  peerId: string;
  tasksCompleted: number;
  heartbeatFailures: number;
  peerServerUrl: string;
  onPress: () => void;
}) {
  const provider = providerText(providerStatus);
  const connection = connectionText(connectionStatus);
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: "#ffffff",
        borderRadius: 16,
        borderCurve: "continuous",
        padding: 14,
        gap: 10,
        borderWidth: 1,
        borderColor: "#e5e7eb",
        boxShadow: "0 1px 2px rgba(15, 23, 42, 0.08)"
      }}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          {dot(provider.color)}
          <Text selectable style={{ color: "#111827", fontWeight: "800" }}>
            {provider.label}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          {dot(connection.color)}
          <Text selectable style={{ color: "#111827", fontWeight: "800" }}>
            {connection.label}
          </Text>
        </View>
      </View>
      {expanded ? (
        <View style={{ gap: 6 }}>
          <Text selectable style={{ color: "#475569", fontSize: 13 }}>
            Peer ID: {peerId || "waiting for PeerJS"}
          </Text>
          <Text selectable style={{ color: "#475569", fontSize: 13 }}>
            Peer server: {peerServerUrl}
          </Text>
          <Text selectable style={{ color: "#475569", fontSize: 13, fontVariant: ["tabular-nums"] }}>
            Served tasks: {tasksCompleted}  Heartbeat failures: {heartbeatFailures}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
