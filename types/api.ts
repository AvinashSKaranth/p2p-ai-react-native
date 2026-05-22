import type { TaskType } from "./chat";

export type RegisterPeerRequest = {
  peer_id: string;
  platform: "mobile";
  is_provider: boolean;
  rsa_public_key: string;
};

export type ProviderPeer = {
  peer_id: string;
  rsa_public_key: string;
};

export type AvailableProvidersResponse = {
  providers: ProviderPeer[];
};

export type TaskStartRequest = {
  task_id: string;
  provider_peer_id: string;
  requester_peer_id: string;
  task_type: TaskType;
  input_char_count: number;
  started_at: string;
};

export type TaskCompleteRequest = {
  task_id: string;
  provider_peer_id: string;
  completed_at: string;
  job_duration_ms: number;
  tokens_generated: number;
  status: "completed" | "failed";
};
