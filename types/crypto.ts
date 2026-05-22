export type EncryptedEnvelope = {
  request_id: string;
  encrypted_aes_key?: string;
  iv?: string;
  ciphertext?: string;
  done?: boolean;
  error?: string;
};

export type TaskPayload = {
  task_id: string;
  task_type: string;
  input_text: string;
  prompt_template: string;
  max_tokens: number;
  temperature: number;
  top_k: number;
};
