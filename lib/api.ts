import { SERVER_ORIGIN } from "@/lib/constants";
import type {
  AvailableProvidersResponse,
  RegisterPeerRequest,
  TaskCompleteRequest,
  TaskStartRequest
} from "@/types/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${SERVER_ORIGIN}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...init?.headers
    }
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || `${response.status} ${response.statusText}`);
  }

  return (await response.json()) as T;
}

export function registerPeer(payload: RegisterPeerRequest) {
  return request<{ peer_id: string; registered: boolean }>("/peers/register", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getAvailableProviders(count: number) {
  return request<AvailableProvidersResponse>(`/peers/available?count=${Math.max(1, Math.min(50, count))}`);
}

export function heartbeat(peerId: string) {
  return request<{ peer_id: string; acknowledged: boolean }>("/peers/heartbeat", {
    method: "POST",
    body: JSON.stringify({ peer_id: peerId })
  });
}

export function deregisterPeer(peerId: string) {
  return request<{ peer_id: string; deleted: boolean }>(`/peers/${encodeURIComponent(peerId)}`, {
    method: "DELETE"
  });
}

export function startTask(payload: TaskStartRequest) {
  return request<{ acknowledged: boolean }>("/tasks/start", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function completeTask(payload: TaskCompleteRequest) {
  return request<{ acknowledged: boolean }>("/tasks/complete", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
