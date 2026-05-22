import * as React from "react";
import { AppState } from "react-native";
import { heartbeat, registerPeer } from "@/lib/api";
import { HEARTBEAT_INTERVAL_MS } from "@/lib/constants";
import { createPeer, type PeerLike } from "@/lib/peer";
import { getStoredPeerId, setStoredPeerId } from "@/lib/storage";
import type { ConnectionStatus } from "@/types/chat";

type Options = {
  publicKeyPem: string;
  isProvider: boolean;
  serverHost: string;
  serverPort: number;
  serverPath: string;
  serverSecure: boolean;
};

export function usePeer(options: Options) {
  const peerRef = React.useRef<PeerLike | null>(null);
  const [peerId, setPeerId] = React.useState("");
  const [status, setStatus] = React.useState<ConnectionStatus>("disconnected");
  const [heartbeatFailures, setHeartbeatFailures] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);

  const register = React.useCallback(
    async (id: string) => {
      if (!options.publicKeyPem) return;
      await registerPeer({
        peer_id: id,
        platform: "mobile",
        is_provider: options.isProvider,
        rsa_public_key: options.publicKeyPem
      });
    },
    [options.isProvider, options.publicKeyPem]
  );

  React.useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 1000;

    async function start() {
      try {
        setStatus("reconnecting");
        peerRef.current?.destroy?.();
        peerRef.current = null;
        const storedId = await getStoredPeerId();
        const peer = await createPeer(storedId, {
          host: options.serverHost,
          port: options.serverPort,
          path: options.serverPath,
          secure: options.serverSecure
        });
        if (cancelled) return;
        peerRef.current = peer;

        peer.on("open", (id: string) => {
          setPeerId(id);
          setStatus("connected");
          setError(null);
          retryDelay = 1000;
          if (!storedId) void setStoredPeerId(id);
          void register(id);
        });

        peer.on("disconnected", () => {
          setStatus("reconnecting");
          peer.reconnect?.();
        });

        peer.on("error", (err: unknown) => {
          setError(err instanceof Error ? err.message : "Peer connection failed");
          setStatus("disconnected");
          peerRef.current?.destroy?.();
          peerRef.current = null;
          retryTimer = setTimeout(() => {
            retryDelay = Math.min(retryDelay * 2, 30_000);
            void start();
          }, retryDelay);
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not start PeerJS");
        setStatus("disconnected");
      }
    }

    if (options.publicKeyPem) void start();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      peerRef.current?.destroy?.();
      peerRef.current = null;
    };
  }, [options.publicKeyPem, options.serverHost, options.serverPort, options.serverPath, options.serverSecure, register]);

  React.useEffect(() => {
    if (!peerId || !options.publicKeyPem) return;
    void register(peerId);
  }, [options.isProvider, options.publicKeyPem, peerId, register]);

  React.useEffect(() => {
    if (!peerId) return;
    const beat = async () => {
      try {
        await heartbeat(peerId);
        setHeartbeatFailures(0);
      } catch {
        setHeartbeatFailures((count) => count + 1);
      }
    };
    void beat();
    const interval = setInterval(() => void beat(), HEARTBEAT_INTERVAL_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" || options.isProvider) void beat();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [options.isProvider, peerId]);

  React.useEffect(() => {
    if (heartbeatFailures >= 3) setStatus("disconnected");
  }, [heartbeatFailures]);

  return { peerRef, peerId, status, heartbeatFailures, error };
}
