import { useRef } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { ChatBubble } from "@/components/chat-bubble";
import { ChatInput } from "@/components/chat-input";
import { StatusBar } from "@/components/status-bar";
import { useAppState } from "@/hooks/use-app-state";

export default function ChatScreen() {
  const app = useAppState();
  const scrollViewRef = useRef<ScrollView>(null);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1, backgroundColor: "#f6f7fb" }}
    >
      <ScrollView
        ref={scrollViewRef}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
      >
        <StatusBar
          providerStatus={app.providerStatus}
          connectionStatus={app.connectionStatus}
          expanded={app.expandedStatus}
          peerId={app.peerId}
          tasksCompleted={app.provider.tasksCompleted}
          heartbeatFailures={app.heartbeatFailures}
          peerServerUrl={`${app.settings.peerSecure ? "wss" : "ws"}://${app.settings.peerHost}:${app.settings.peerPort}${app.settings.peerPath}`}
          onPress={() => app.setExpandedStatus(!app.expandedStatus)}
        />

        {app.messages.length === 0 ? (
          <View style={{ paddingVertical: 44, gap: 12 }}>
            <Text selectable style={{ fontSize: 28, lineHeight: 34, color: "#111827", fontWeight: "900" }}>
              Encrypted inference, local first.
            </Text>
            <Text selectable style={{ color: "#475569", lineHeight: 22, fontSize: 16 }}>
              Prompts run on this device when Gemma is ready, otherwise they are encrypted and sent to an available
              provider peer.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {app.messages.map((message) => (
              <ChatBubble
                key={message.id}
                message={message}
                onRetry={(prompt) => app.sendPrompt(prompt)}
              />
            ))}
          </View>
        )}
      </ScrollView>
      <ChatInput
        sending={app.sending}
        onSend={app.sendPrompt}
      />
    </KeyboardAvoidingView>
  );
}
