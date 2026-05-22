import { Ionicons } from "@expo/vector-icons";
import * as React from "react";
import { Pressable, TextInput, View } from "react-native";

export function ChatInput({
  sending,
  onSend
}: {
  sending: boolean;
  onSend: (prompt: string) => void;
}) {
  const [prompt, setPrompt] = React.useState("");

  const submit = () => {
    if (!prompt.trim() || sending) return;
    onSend(prompt);
    setPrompt("");
  };

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, backgroundColor: "#ffffff", borderTopWidth: 1, borderTopColor: "#e5e7eb" }}>
      <TextInput
        value={prompt}
        onChangeText={setPrompt}
        placeholder="Type a message..."
        multiline
        textAlignVertical="top"
        style={{
          flex: 1,
          minHeight: 44,
          maxHeight: 120,
          borderRadius: 18,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: "#d7dde8",
          padding: 12,
          fontSize: 16,
          backgroundColor: "#f8fafc",
          color: "#111827"
        }}
      />
      <Pressable
        onPress={submit}
        disabled={!prompt.trim() || sending}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: !prompt.trim() || sending ? "#a7b1c2" : "#111827"
        }}
      >
        <Ionicons name="send" size={20} color="white" />
      </Pressable>
    </View>
  );
}
