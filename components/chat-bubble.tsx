import { Pressable, Text, View } from "react-native";
import type { ChatMessage } from "@/types/chat";

export function ChatBubble({ message, onRetry }: { message: ChatMessage; onRetry?: (prompt: string) => void }) {
  const isUser = message.role === "user";
  const isError = message.role === "error";
  return (
    <View style={{ alignItems: isUser ? "flex-end" : "flex-start" }}>
      <View
        style={{
          maxWidth: "88%",
          minWidth: 72,
          borderRadius: 18,
          borderCurve: "continuous",
          padding: 14,
          gap: 8,
          backgroundColor: isUser ? "#1d4ed8" : isError ? "#fee2e2" : "#f3f6fb",
          borderWidth: isError ? 1 : 0,
          borderColor: "#fecaca"
        }}
      >
        <Text
          selectable
          style={{
            color: isUser ? "white" : isError ? "#991b1b" : "#162033",
            lineHeight: 21,
            fontSize: 15
          }}
        >
          {message.text}
          {message.streaming ? " |" : ""}
        </Text>
        {isError && message.retryPrompt && onRetry ? (
          <Pressable
            onPress={() => onRetry(message.retryPrompt!)}
            style={{
              alignSelf: "flex-start",
              minHeight: 34,
              paddingHorizontal: 12,
              borderRadius: 17,
              justifyContent: "center",
              backgroundColor: "#b91c1c"
            }}
          >
            <Text style={{ color: "white", fontWeight: "800" }}>Retry</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
