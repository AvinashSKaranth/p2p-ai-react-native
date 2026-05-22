import { Pressable, Text, View } from "react-native";
import type { DownloadState } from "@/types/chat";

function formatBytes(value: number) {
  if (!value) return "0 MB";
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

export function ModelDownload({
  state,
  onDownload,
  onDelete,
  onSkip
}: {
  state: DownloadState;
  onDownload: () => void;
  onDelete?: () => void;
  onSkip: () => void;
}) {
  const downloading = state.status === "downloading";
  const progress = downloading ? state.progress : state.status === "present" ? 1 : 0;
  return (
    <View style={{ backgroundColor: "#ffffff", borderRadius: 18, borderCurve: "continuous", padding: 20, gap: 18 }}>
      <View style={{ gap: 8 }}>
        <Text selectable style={{ fontSize: 26, lineHeight: 32, color: "#111827", fontWeight: "900" }}>
          Gemma 4 provider setup
        </Text>
        <Text selectable style={{ color: "#475569", lineHeight: 21 }}>
          Download the LiteRT-LM model to serve encrypted inference for nearby peers and run prompts locally when the
          device is free.
        </Text>
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: "#e5e7eb", overflow: "hidden" }}>
        <View style={{ width: `${Math.round(progress * 100)}%`, height: "100%", backgroundColor: "#0f766e" }} />
      </View>
      <Text selectable style={{ color: "#475569", fontVariant: ["tabular-nums"] }}>
        {downloading
          ? `${Math.round(progress * 100)}%  ${formatBytes(state.bytesWritten)} / ${formatBytes(state.totalBytes)}`
          : state.status === "present"
            ? `Ready  ${formatBytes(state.sizeBytes ?? 0)}`
            : "Model size is provided by Hugging Face during download."}
      </Text>
      {state.status === "failed" ? (
        <Text selectable style={{ color: "#b91c1c", lineHeight: 20 }}>
          {state.error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
        <Pressable
          onPress={onDownload}
          disabled={downloading || state.status === "present"}
          style={{
            minHeight: 44,
            paddingHorizontal: 16,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: downloading || state.status === "present" ? "#a7b1c2" : "#111827"
          }}
        >
          <Text style={{ color: "white", fontWeight: "800" }}>
            {state.status === "present"
              ? "Downloaded"
              : downloading
                ? "Downloading"
                : state.status === "failed"
                  ? "Re-download"
                  : "Download"}
          </Text>
        </Pressable>
        {state.status === "present" && onDelete ? (
          <Pressable
            onPress={onDelete}
            style={{
              minHeight: 44,
              paddingHorizontal: 16,
              borderRadius: 22,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#fee2e2"
            }}
          >
            <Text style={{ color: "#b91c1c", fontWeight: "800" }}>Delete Model</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={onSkip}
          style={{
            minHeight: 44,
            paddingHorizontal: 16,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#eef2f7"
          }}
        >
          <Text style={{ color: "#253247", fontWeight: "800" }}>Skip for now</Text>
        </Pressable>
      </View>
    </View>
  );
}
