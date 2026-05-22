export type TaskType = "summarization" | "translation" | "creative_writing" | "other";

export type MessageRole = "user" | "assistant" | "error";

export type ChatMessage = {
  id: string;
  role: MessageRole;
  text: string;
  taskType?: TaskType;
  createdAt: number;
  streaming?: boolean;
  retryPrompt?: string;
};

export type ConnectionStatus = "connected" | "reconnecting" | "disconnected";
export type ProviderStatus = "ready" | "busy" | "requester-only";

export type AppSettings = {
  maxTokens: number;
  temperature: number;
  topK: number;
  providerCount: number;
  defaultTaskType: TaskType;
  peerHost: string;
  peerPort: number;
  peerPath: string;
  peerSecure: boolean;
};

export type DownloadState =
  | { status: "checking" }
  | { status: "absent" }
  | { status: "present"; uri: string; sizeBytes?: number }
  | { status: "downloading"; progress: number; bytesWritten: number; totalBytes: number }
  | { status: "failed"; error: string };
