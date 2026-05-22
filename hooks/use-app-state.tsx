import * as Haptics from "expo-haptics";
import * as React from "react";
import { v4 as uuidv4 } from "uuid";
import { useCryptoIdentity } from "@/hooks/use-crypto";
import { useModel } from "@/hooks/use-model";
import { usePeer } from "@/hooks/use-peer";
import { useProvider } from "@/hooks/use-provider";
import { useRequester } from "@/hooks/use-requester";
import { useSettings } from "@/hooks/use-settings";
import { setSetupSkipped } from "@/lib/storage";
import type { ChatMessage, ProviderStatus } from "@/types/chat";

type AppContextValue = ReturnType<typeof useCreateAppState>;

const AppContext = React.createContext<AppContextValue | null>(null);

function useCreateAppState() {
  const { settings, updateSettings } = useSettings();
  const model = useModel();
  const cryptoIdentity = useCryptoIdentity();
  const peer = usePeer({
    publicKeyPem: cryptoIdentity.publicKeyPem,
    isProvider: model.modelPresent,
    serverHost: settings.peerHost,
    serverPort: settings.peerPort,
    serverPath: settings.peerPath,
    serverSecure: settings.peerSecure
  });
  const provider = useProvider({
    peer: peer.peerRef.current,
    peerId: peer.peerId,
    privateKey: cryptoIdentity.keyPair?.privateKey,
    canServe: model.modelPresent,
    runLocalInference: model.runLocalInference
  });
  const requester = useRequester();
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [expandedStatus, setExpandedStatus] = React.useState(false);
  const [sending, setSending] = React.useState(false);

  const providerStatus: ProviderStatus = !model.modelPresent ? "requester-only" : provider.busyTaskId ? "busy" : "ready";

  const skipSetup = React.useCallback(async () => {
    await setSetupSkipped(true);
  }, []);

  const sendPrompt = React.useCallback(
    async (prompt: string) => {
      const trimmed = prompt.trim();
      if (!trimmed || sending) return;
      await Haptics.selectionAsync().catch(() => undefined);
      const userMessage: ChatMessage = {
        id: uuidv4(),
        role: "user",
        text: trimmed,
        taskType: "other",
        createdAt: Date.now()
      };
      const assistantId = uuidv4();
      setMessages((current) => [
        ...current,
        userMessage,
        { id: assistantId, role: "assistant", text: "", createdAt: Date.now(), streaming: true }
      ]);
      setSending(true);

      const appendToken = (token: string) => {
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantId ? { ...message, text: `${message.text}${token}`, streaming: true } : message
          )
        );
      };

      try {
        if (model.modelPresent && providerStatus !== "busy") {
          console.log("[sendPrompt] local inference path");
          await model.runLocalInference(trimmed, settings, appendToken);
        } else {
          console.log("[sendPrompt] remote inference path");
          await requester.dispatchRemote({
            peer: peer.peerRef.current,
            requesterPeerId: peer.peerId,
            prompt: trimmed,
            taskType: "other",
            settings,
            onToken: appendToken
          });
        }
        setMessages((current) =>
          current.map((message) => (message.id === assistantId ? { ...message, streaming: false } : message))
        );
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error("[sendPrompt] ERROR:", errorMessage);
        if (err instanceof Error && err.stack) console.error(err.stack);
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  role: "error",
                  text: errorMessage,
                  streaming: false,
                  retryPrompt: trimmed
                }
              : message
          )
        );
      } finally {
        setSending(false);
      }
    },
    [model, peer.peerId, providerStatus, requester, sending, settings]
  );

  return {
    settings,
    updateSettings,
    messages,
    sending,
    sendPrompt,
    providerStatus,
    connectionStatus: peer.status,
    peerId: peer.peerId,
    peerError: peer.error,
    heartbeatFailures: peer.heartbeatFailures,
    expandedStatus,
    setExpandedStatus,
    provider,
    cryptoIdentity,
    model,
    skipSetup
  };
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const value = useCreateAppState();
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppState() {
  const value = React.use(AppContext);
  if (!value) throw new Error("useAppState must be used inside AppStateProvider");
  return value;
}
