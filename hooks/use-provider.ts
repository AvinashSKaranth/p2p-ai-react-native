import * as React from "react";
import { v4 as uuidv4 } from "uuid";
import { completeTask, startTask } from "@/lib/api";
import { decryptAESKeyWithRSA, decryptPayload, encryptPayload } from "@/lib/crypto";
import type { DataConnectionLike, PeerLike } from "@/lib/peer";
import type { AppSettings, TaskType } from "@/types/chat";
import type { EncryptedEnvelope, TaskPayload } from "@/types/crypto";

type Options = {
  peer: PeerLike | null;
  peerId: string;
  privateKey?: CryptoKey;
  canServe: boolean;
  runLocalInference: (
    prompt: string,
    settings: Pick<AppSettings, "maxTokens" | "temperature" | "topK">,
    onToken: (token: string) => void
  ) => Promise<string>;
};

export function useProvider(options: Options) {
  const { peer, peerId, privateKey, canServe, runLocalInference } = options;
  const [busyTaskId, setBusyTaskId] = React.useState<string | null>(null);
  const [tasksCompleted, setTasksCompleted] = React.useState(0);

  React.useEffect(() => {
    if (!peer || !privateKey || !canServe || !peerId) return;

    const handleConnection = (conn: DataConnectionLike) => {
      const sessions = new Map<string, CryptoKey>();

      conn.on("data", async (data: unknown) => {
        const started = Date.now();
        let payload: TaskPayload | null = null;
        try {
          const envelope = typeof data === "string" ? (JSON.parse(data) as EncryptedEnvelope) : (data as EncryptedEnvelope);
          if (!envelope.request_id || !envelope.iv || !envelope.ciphertext) return;
          let aesKey = sessions.get(envelope.request_id);
          if (!aesKey && envelope.encrypted_aes_key) {
            aesKey = await decryptAESKeyWithRSA(envelope.encrypted_aes_key, privateKey);
            sessions.set(envelope.request_id, aesKey);
          }
          if (!aesKey) throw new Error("Missing AES session key");

          payload = JSON.parse(await decryptPayload(aesKey, envelope.iv, envelope.ciphertext)) as TaskPayload;
          setBusyTaskId(payload.task_id);
          await startTask({
            task_id: payload.task_id,
            provider_peer_id: peerId,
            requester_peer_id: "remote",
            task_type: payload.task_type as TaskType,
            input_char_count: payload.input_text.length,
            started_at: new Date(started).toISOString()
          });

          let tokens = 0;
          const sendQueue: Array<Promise<void>> = [];
          await runLocalInference(
            payload.input_text,
            {
              maxTokens: payload.max_tokens,
              temperature: payload.temperature,
              topK: payload.top_k
            },
            (token) => {
              tokens += 1;
              sendQueue.push(
                encryptPayload(aesKey!, token).then((encrypted) => {
                  conn.send({ request_id: envelope.request_id, ...encrypted } satisfies EncryptedEnvelope);
                })
              );
            }
          );
          await Promise.all(sendQueue);

          conn.send({ request_id: envelope.request_id, done: true } satisfies EncryptedEnvelope);
          sessions.delete(envelope.request_id);
          setTasksCompleted((count) => count + 1);
          await completeTask({
            task_id: payload.task_id,
            provider_peer_id: peerId,
            completed_at: new Date().toISOString(),
            job_duration_ms: Date.now() - started,
            tokens_generated: tokens,
            status: "completed"
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Provider task failed";
          conn.send({ request_id: uuidv4(), done: true, error: message } satisfies EncryptedEnvelope);
          if (payload) {
            await completeTask({
              task_id: payload.task_id,
              provider_peer_id: peerId,
              completed_at: new Date().toISOString(),
              job_duration_ms: Date.now() - started,
              tokens_generated: 0,
              status: "failed"
            }).catch(() => undefined);
          }
        } finally {
          setBusyTaskId(null);
        }
      });

      conn.on("close", () => sessions.clear());
    };

    peer.on("connection", handleConnection);
    return () => {
      peer.off("connection", handleConnection);
    };
  }, [peer, peerId, privateKey, canServe, runLocalInference]);

  return { busyTaskId, tasksCompleted };
}
