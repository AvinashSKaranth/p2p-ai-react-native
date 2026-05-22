import * as React from "react";
import { v4 as uuidv4 } from "uuid";
import { getAvailableProviders } from "@/lib/api";
import {
  decryptPayload,
  encryptAESKeyWithRSA,
  encryptPayload,
  generateAESKey,
  importRSAPublicKey
} from "@/lib/crypto";
import type { DataConnectionLike, PeerLike } from "@/lib/peer";
import type { AppSettings, TaskType } from "@/types/chat";
import type { EncryptedEnvelope, TaskPayload } from "@/types/crypto";

type DispatchOptions = {
  peer: PeerLike | null;
  requesterPeerId: string;
  prompt: string;
  taskType: TaskType;
  settings: AppSettings;
  onToken: (token: string) => void;
};

function waitForOpen(conn: DataConnectionLike) {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Connection timed out")), 10_000);
    conn.on("open", () => {
      clearTimeout(timeout);
      resolve();
    });
    conn.on("error", (err: unknown) => {
      clearTimeout(timeout);
      reject(err instanceof Error ? err : new Error("Connection failed"));
    });
  });
}

export function useRequester() {
  const requestKeys = React.useRef(new Map<string, CryptoKey>());

  const dispatchRemote = React.useCallback(async (options: DispatchOptions) => {
    console.log("[dispatchRemote] start");
    if (!options.peer) throw new Error("Peer connection is not ready");
    const { providers } = await getAvailableProviders(options.settings.providerCount);
    console.log("[dispatchRemote] providers count:", providers.length);
    if (providers.length === 0) throw new Error("No available providers");

    let lastError: unknown;
    for (const provider of providers) {
      const requestId = uuidv4();
      const taskId = uuidv4();
      const aesKey = await generateAESKey();
      requestKeys.current.set(requestId, aesKey);

      try {
        console.log("[dispatchRemote] connecting to provider:", provider.peer_id);
        const rsaPublicKey = await importRSAPublicKey(provider.rsa_public_key);
        const payload: TaskPayload = {
          task_id: taskId,
          task_type: options.taskType,
          input_text: options.prompt,
          prompt_template: "{{input}}",
          max_tokens: options.settings.maxTokens,
          temperature: options.settings.temperature,
          top_k: options.settings.topK
        };
        const encrypted = await encryptPayload(aesKey, JSON.stringify(payload));
        const encryptedAesKey = await encryptAESKeyWithRSA(aesKey, rsaPublicKey);
        const conn = options.peer.connect(provider.peer_id, { reliable: true, serialization: "json" });
        console.log("[dispatchRemote] waiting for open");
        await waitForOpen(conn);
        console.log("[dispatchRemote] connection open, sending task");

        const done = new Promise<void>((resolve, reject) => {
          conn.on("data", async (data: unknown) => {
            try {
              const envelope = typeof data === "string" ? (JSON.parse(data) as EncryptedEnvelope) : (data as EncryptedEnvelope);
              if (envelope.done) {
                requestKeys.current.delete(requestId);
                if (envelope.error) reject(new Error(envelope.error));
                else resolve();
                return;
              }
              if (!envelope.iv || !envelope.ciphertext) return;
              const key = requestKeys.current.get(envelope.request_id);
              if (!key) return;
              options.onToken(await decryptPayload(key, envelope.iv, envelope.ciphertext));
            } catch (err) {
              reject(err);
            }
          });
          conn.on("close", () => resolve());
          conn.on("error", (err: unknown) => reject(err instanceof Error ? err : new Error("Connection failed")));
        });

        conn.send({
          request_id: requestId,
          encrypted_aes_key: encryptedAesKey,
          iv: encrypted.iv,
          ciphertext: encrypted.ciphertext
        } satisfies EncryptedEnvelope);
        await done;
        console.log("[dispatchRemote] done");
        return;
      } catch (err) {
        console.log("[dispatchRemote] provider failed:", err);
        requestKeys.current.delete(requestId);
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Could not reach any providers");
  }, []);

  return { dispatchRemote };
}
