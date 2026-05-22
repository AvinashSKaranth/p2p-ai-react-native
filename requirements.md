# Requirements: React Native P2P AI Client

## Overview

A React Native (Expo) mobile application that connects to the `p2p-ai` distributed inference network. The app runs Gemma 4 on-device via LiteRT-LM and participates as both a **provider** (serving inference to other peers) and a **requester** (offloading inference to remote peers when the local model is unavailable or busy). All P2P communication is end-to-end encrypted using the same hybrid RSA + AES-GCM scheme as the web client.

**Server hostname:** `https://p2p-ai.nash.dpdns.org`

---

## Architecture

```
┌────────────────────────────────────────────────────┐
│                 React Native App                    │
│                                                     │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────┐ │
│  │  Chat UI  │  │ Settings │  │  Model Manager   │ │
│  └─────┬─────┘  └──────────┘  └────────┬─────────┘ │
│        │                                │           │
│  ┌─────┴────────────────────────────────┴─────────┐ │
│  │              App State / Hooks                   │ │
│  │  (peer identity, model status, provider state)   │ │
│  └─────┬──────────────────────────────┬───────────┘ │
│        │                              │             │
│  ┌─────┴──────┐  ┌──────────┐  ┌─────┴───────────┐ │
│  │  Provider   │  │ Requester │  │  Crypto Module  │ │
│  │  Module     │  │ Module    │  │  (RSA + AES)    │ │
│  └─────┬──────┘  └─────┬─────┘  └─────┬───────────┘ │
│        │               │              │             │
│  ┌─────┴───────────────┴──────────────┴───────────┐ │
│  │           P2P Module (react-native-peerjs)       │ │
│  └─────────────────────┬───────────────────────────┘ │
│                        │                             │
│  ┌─────────────────────┴───────────────────────────┐ │
│  │        API Module (fetch wrappers)                │ │
│  └─────────────────────┬───────────────────────────┘ │
│                        │                             │
│  ┌─────────────────────┴───────────────────────────┐ │
│  │     LiteRT-LM (react-native-litert-lm)            │ │
│  │     Gemma 4 on-device inference                   │ │
│  └─────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────┘
         │                              │
         │ HTTPS (REST API)             │ PeerJS (WebRTC)
         v                              v
   ┌──────────┐              ┌──────────────────┐
   │  Server  │              │  Remote Peers     │
   │  (p2p-ai │              │  (web + mobile)   │
   │  .nash   │              └──────────────────┘
   │  .dpdns  │
   │  .org)   │
   └──────────┘
```

---

## Server API Reference

All endpoints are relative to `https://p2p-ai.nash.dpdns.org`.

### PeerServer (WebRTC Signaling)

| Endpoint | Protocol | Description |
|----------|----------|-------------|
| `/peer-server` | WebSocket / HTTP | PeerJS signaling server. Used by `react-native-peerjs` for peer discovery and connection establishment. |

### REST Endpoints

#### `POST /peers/register`

Register or re-register a peer. Called on app mount and after model download completes.

**Request:**
```json
{
  "peer_id": "string — PeerJS-assigned peer ID",
  "platform": "mobile",
  "is_provider": "boolean — true if model is downloaded and ready",
  "rsa_public_key": "string — PEM-encoded RSA-OAEP 2048-bit public key"
}
```

**Response (200):**
```json
{
  "peer_id": "abc-123",
  "registered": true
}
```

**Error (400):**
```json
{
  "error": "peer_id and valid platform are required"
}
```

---

#### `GET /peers/available?count=N`

Fetch idle providers for task offloading. Returns providers ordered by `last_used ASC` (least recently used first) for fair load distribution.

**Query Parameters:**
| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `count` | integer | 3 | 50 | Number of providers to return |

**Response (200):**
```json
{
  "providers": [
    {
      "peer_id": "peer-id-1",
      "rsa_public_key": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A..."
    }
  ]
}
```

**Eligibility filter:** `is_provider = true AND is_active = true AND is_busy = false`

The server uses `SELECT ... FOR UPDATE` inside a transaction to prevent race conditions when updating `last_used`.

---

#### `POST /peers/heartbeat`

Periodic keep-alive. Must be sent every **30 seconds**.

**Request:**
```json
{
  "peer_id": "string — PeerJS peer ID"
}
```

**Response (200):**
```json
{
  "peer_id": "abc-123",
  "acknowledged": true
}
```

**Server side effects:**
- Sets `last_heartbeat = NOW()`
- Sets `is_active = TRUE`
- Resets `health_check_failures = 0`

---

#### `DELETE /peers/:peer_id`

Graceful disconnect. Called on app background / unmount.

**Response (200):**
```json
{
  "peer_id": "abc-123",
  "deleted": true
}
```

**Server side effects:**
- Sets `is_active = FALSE`, `is_busy = FALSE`
- Marks any in-progress `task_logs` as `status = 'failed'` for this peer

---

#### `POST /tasks/start`

Called by the **provider** immediately after decrypting a task and before starting inference.

**Request:**
```json
{
  "task_id": "uuid-v4 — generated by requester, included in encrypted payload",
  "provider_peer_id": "string — this device's peer ID",
  "requester_peer_id": "string — the requester's peer ID",
  "task_type": "summarization | translation | creative_writing | other",
  "input_char_count": 4821,
  "started_at": "2026-05-21T10:23:00.000Z"
}
```

**Response (200):**
```json
{
  "acknowledged": true
}
```

**Server side effects:**
- `INSERT INTO task_logs` with `status = 'in_progress'`
- `UPDATE peers SET is_busy = TRUE` for `provider_peer_id`

---

#### `POST /tasks/complete`

Called by the **provider** after inference completes (or fails).

**Request (success):**
```json
{
  "task_id": "uuid-v4",
  "provider_peer_id": "string",
  "completed_at": "2026-05-21T10:23:47.312Z",
  "job_duration_ms": 47312,
  "tokens_generated": 512,
  "status": "completed"
}
```

**Request (failure):**
```json
{
  "task_id": "uuid-v4",
  "provider_peer_id": "string",
  "completed_at": "2026-05-21T10:23:47.312Z",
  "job_duration_ms": 15000,
  "tokens_generated": 120,
  "status": "failed"
}
```

**Response (200):**
```json
{
  "acknowledged": true
}
```

**Server side effects:**
- `UPDATE task_logs` with completion metrics; derives `tokens_per_second = tokens_generated / (job_duration_ms / 1000)`
- `UPDATE peers SET is_busy = FALSE` for `provider_peer_id`

---

### Server Health Check (Internal)

The server runs a background job every 60 seconds:
- Finds peers where `is_active = true` and `last_heartbeat < NOW() - 90 seconds`
- Increments `health_check_failures` for unreachable peers
- After 3 consecutive failures (5s apart): marks `is_active = false`, `is_provider = false`

This is transparent to the client — the client just needs to heartbeat reliably every 30s.

---

## Encryption Protocol

The React Native app must implement the same hybrid RSA + AES-GCM scheme as the web client. All P2P messages use this envelope:

```json
{
  "request_id": "uuid-v4 — ties messages to a single inference job",
  "encrypted_aes_key": "base64 — only in the first message of a request",
  "iv": "base64 — 12-byte random AES-GCM IV, fresh per message",
  "ciphertext": "base64 — AES-GCM encrypted payload"
}
```

### Crypto Implementation for React Native

Use `@peculiar/webcrypto` (already installed) as a polyfill for the Web Crypto API (SubtleCrypto), plus `react-native-get-random-values` (already installed) for `crypto.getRandomValues`.

```typescript
import 'react-native-get-random-values';
import { Crypto } from '@peculiar/webcrypto';

const crypto = new Crypto();
// Use crypto.subtle for all operations
```

### Algorithm Constants

| Parameter | Value |
|-----------|-------|
| RSA algorithm | RSA-OAEP, 2048-bit modulus, SHA-256 hash |
| AES algorithm | AES-GCM, 256-bit key |
| IV length | 12 bytes (random, fresh per message) |

### Key Lifecycle

| Key | Scope | Storage |
|-----|-------|---------|
| RSA key pair | Per app session (regenerated on restart) | Private key: memory only. Public key: sent to server. |
| AES session key | Per request-response cycle | `Map<request_id, CryptoKey>` — purged on completion |

### Encryption Flow (Identical to Web Client)

```
REQUESTER (this app)                            PROVIDER (remote peer)
─────────────────                               ──────────────────────

[On mount]
Generate RSA key pair
POST /peers/register { rsa_public_key }

[User sends a message]
GET /peers/available?count=N
  → [{ peer_id, rsa_public_key }]

For each provider:
  Import provider's RSA public key (PEM → CryptoKey)
  Generate AES-256-GCM key (fresh, scoped to request_id)
  Encrypt payload with AES key + random IV
  Encrypt AES key with provider's RSA public key (OAEP)

  Send via PeerJS DataConnection:
  { request_id, encrypted_aes_key, iv, ciphertext }
  (ciphertext contains: { task_id, task_type, input_text, prompt_template })

  Store: requestMap.set(request_id, { aesKey, providerId })

                                                Receive message
                                                Decrypt AES key with own RSA private key
                                                Store: sessionMap.set(request_id, { aesKey })
                                                Decrypt payload with AES key + IV
                                                POST /tasks/start
                                                Run Gemma 4 inference

                                                For each token chunk:
                                                  Generate fresh IV
                                                  Encrypt token with stored AES key
                                                  Send: { request_id, iv, ciphertext }

Receive streamed chunks
Look up AES key: requestMap.get(request_id)
Decrypt each chunk, render tokens

                                                [Inference complete]
                                                Send: { request_id, done: true }
                                                POST /tasks/complete
                                                sessionMap.delete(request_id)

On done signal:
requestMap.delete(request_id)
```

### Crypto Functions Required

| Function | Input | Output | Notes |
|----------|-------|--------|-------|
| `generateRSAKeyPair()` | — | `CryptoKeyPair` | RSA-OAEP 2048-bit |
| `exportRSAPublicKey(key)` | `CryptoKey` | PEM string | SPKI format, PEM-wrapped with 64-char lines |
| `importRSAPublicKey(pem)` | PEM string | `CryptoKey` | For encrypting AES keys |
| `generateAESKey()` | — | `CryptoKey` | AES-GCM 256-bit |
| `encryptAESKeyWithRSA(aesKey, rsaPubKey)` | `CryptoKey`, `CryptoKey` | base64 string | RSA-OAEP encryption of raw AES key bytes |
| `decryptAESKeyWithRSA(encryptedB64, rsaPrivKey)` | base64 string, `CryptoKey` | `CryptoKey` | Decrypt and re-import as AES CryptoKey |
| `encryptPayload(aesKey, plaintext)` | `CryptoKey`, string | `{ iv: base64, ciphertext: base64 }` | AES-GCM encrypt with random 12-byte IV |
| `decryptPayload(aesKey, ivB64, ciphertextB64)` | `CryptoKey`, base64, base64 | string | AES-GCM decrypt |

### Critical Security Rules

1. **Never reuse an IV with the same AES key.** Generate a fresh 12-byte random IV for every encryption call.
2. **AES keys are request-scoped, never module-level.** Store in a `Map` keyed by `request_id`, local to the connection handler.
3. **Purge keys on completion.** Delete from the Map when `done: true` is received or the connection closes.
4. **RSA private key never leaves memory.** Do not persist to AsyncStorage, SecureStore, or any filesystem.
5. **PEM parsing must strip whitespace and headers** before base64-decoding the raw key bytes.

---

## Dependencies

### Already Installed (in `package.json`)

| Package | Version | Purpose |
|---------|---------|---------|
| `react-native-litert-lm` | ^0.3.6 | On-device Gemma 4 inference via LiteRT-LM |
| `@thyreality-inc/react-native-peerjs` | ^1.0.4 | P2P WebRTC connections |
| `react-native-webrtc` | ^124.0.7 | WebRTC native module (PeerJS dependency) |
| `@peculiar/webcrypto` | ^1.7.1 | Web Crypto API polyfill for RSA/AES operations |
| `react-native-get-random-values` | ^2.0.0 | `crypto.getRandomValues()` polyfill |
| `uuid` | ^14.0.0 | UUID v4 generation for task_id and request_id |
| `expo` | ~54.0.33 | Expo framework and runtime |
| `expo-router` | ~6.0.23 | File-based routing |
| `react-native-reanimated` | ~4.1.1 | Animations |
| `react-native-gesture-handler` | ~2.28.0 | Gesture handling |

### Additional Dependencies Required

| Package | Purpose |
|---------|---------|
| `expo-file-system` | Download model file, check file existence, read file metadata |
| `expo-secure-store` | (Optional) Store non-sensitive config like peer ID across restarts |
| `@react-native-async-storage/async-storage` | Persist app preferences (model path, settings) |

---

## Model Management

### Model Download

- **URL:** `https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it.litertlm?download=true`
- **Library:** `expo-file-system` for download with progress tracking
- **Storage location:** App's document directory (`FileSystem.documentDirectory`)
- **Expected filename:** `gemma-4-E2B-it.litertlm`

### Download Flow

1. On app mount, check if `gemma-4-E2B-it.litertlm` exists in `FileSystem.documentDirectory`
2. If **present:** immediately register as `is_provider: true`
3. If **absent:** show a "Download Model" screen with:
   - Model name and description ("Gemma 4 — required for on-device inference and provider mode")
   - Estimated file size (display after fetching `Content-Length` header)
   - Download progress bar (percentage + downloaded/total)
   - Optional: "Skip for now — use as requester only" button
4. On download completion:
   - Verify the file exists and has non-zero size
   - Re-register with `is_provider: true`
   - Transition to main chat UI

### Model Loading (LiteRT-LM)

```typescript
import { LitertLm } from 'react-native-litert-lm';

// Initialize the runtime
const litertLm = new LitertLm();

// Load the model
await litertLm.loadModel({
  modelPath: `${FileSystem.documentDirectory}gemma-4-E2B-it.litertlm`,
  maxTokens: 512,        // configurable in settings
  temperature: 0.7,      // configurable in settings
  topK: 40,              // configurable in settings
});

// Run inference (streaming)
const stream = await litertLm.generate({
  prompt: fullPrompt,
  stream: true,
});

for await (const token of stream) {
  // token.text contains the generated text chunk
  onToken(token.text);
}
```

### Model State Machine

```
                    ┌──────────────────┐
                    │   CHECKING_MODEL  │
                    └──────┬───────────┘
                           │
              ┌────────────┴────────────┐
              v                         v
     ┌────────────────┐       ┌────────────────┐
     │  MODEL_PRESENT  │       │  MODEL_ABSENT   │
     └───────┬────────┘       └───────┬────────┘
             │                        │
             │                 ┌──────┴──────┐
             │                 v             v
             │          ┌───────────┐  ┌───────────┐
             │          │ DOWNLOADING│  │ REQUESTER │
             │          │  MODEL    │  │   ONLY    │
             │          └─────┬─────┘  └───────────┘
             │                │
             │    ┌───────────┴───────────┐
             │    v                       v
             │ ┌────────────┐    ┌───────────────┐
             │ │ DOWNLOAD   │    │ DOWNLOAD      │
             │ │ COMPLETE   │    │ FAILED        │
             │ └─────┬──────┘    │ (retry option)│
             │       │           └───────────────┘
             v       v
        ┌────────────────────┐
        │ REGISTER AS        │
        │ PROVIDER + START   │
        │ HEARTBEAT          │
        └────────────────────┘
```

---

## Peer Identity & Lifecycle

### Peer ID Management

Store the PeerJS peer ID across app restarts to maintain consistent identity with the server.

```typescript
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Peer } from '@thyreality-inc/react-native-peerjs';

// On app mount
let peerId = await AsyncStorage.getItem('peer_id');

const peer = new Peer(peerId || undefined, {
  host: 'p2p-ai.nash.dpdns.org',
  port: 443,
  path: '/peer-server',
  secure: true,
  debug: __DEV__ ? 3 : 0,
});

peer.on('open', (id) => {
  if (!peerId) {
    await AsyncStorage.setItem('peer_id', id);
  }
  // Now register with server
});
```

### App Lifecycle

| Event | Action |
|-------|--------|
| **App mount (foreground)** | Generate RSA key pair → check model → register with server → start 30s heartbeat interval |
| **App background** | **Continue heartbeating if provider** (to keep serving tasks). If requester-only, pause heartbeat but do NOT deregister. |
| **App foreground (return)** | Ensure heartbeat is running. Re-register if connection was lost. |
| **App terminate** | Call `DELETE /peers/:peer_id` → clear heartbeat interval → purge RSA private key |

### Heartbeat

- Runs on a **30-second interval** via `setInterval`
- Sends `POST /peers/heartbeat` with `{ peer_id }`
- If a heartbeat fails (network error), log it but do NOT deregister — the server's health check handles transient failures with 3 retries
- Heartbeat continues in background when the app is a provider
- Cancel heartbeat on unmount / app termination

---

## P2P Connectivity (react-native-peerjs)

### Library Selection

The app uses `@thyreality-inc/react-native-peerjs` (v1.0.4) with `react-native-webrtc` (v124.0.7) for WebRTC support on Android and iOS.

### Connection Setup

```typescript
import Peer from '@thyreality-inc/react-native-peerjs';

const peer = new Peer(peerId, {
  host: 'p2p-ai.nash.dpdns.org',
  port: 443,
  path: '/peer-server',
  secure: true,         // wss://
  debug: 3,             // Log all PeerJS messages in dev
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
    ],
  },
});
```

### Provider Role — Listening for Connections

```typescript
// Listen for incoming DataConnections from requesters
peer.on('connection', (conn) => {
  conn.on('data', async (data) => {
    const envelope = JSON.parse(data as string);
    // Decrypt, run inference, stream back
    await handleTask(conn, envelope);
  });

  conn.on('close', () => {
    // Clean up session Map, mark any in-progress task as failed
  });
});
```

### Requester Role — Initiating Connections

```typescript
// Connect to a specific provider peer
const conn = peer.connect(providerPeerId, {
  reliable: true,
  serialization: 'json',
});

conn.on('open', () => {
  // Connection established, send encrypted task
  conn.send(JSON.stringify(encryptedEnvelope));
});

conn.on('data', (data) => {
  const envelope = JSON.parse(data as string);
  // Decrypt token chunk, render to UI
});
```

### Error Handling

| Scenario | Recovery |
|----------|----------|
| Connection timeout (no `open` event within 10s) | Close connection, try next provider from the list |
| Connection dropped mid-task | Mark task as failed, request a new provider from `/peers/available` |
| PeerJS server unreachable | Retry with exponential backoff (1s, 2s, 4s, max 30s); show "Reconnecting..." status |
| Provider sends malformed data | Close connection, try next provider, log error |

---

## Provider Module

Handles the case where this device serves inference to remote requesters.

### Lifecycle

```
peer.on('connection') → conn.on('data')
  → Validate envelope structure
  → If encrypted_aes_key present: decrypt AES key with own RSA private key, store in sessionMap
  → Decrypt payload with AES key
  → Extract task_id, task_type, input_text, prompt_template
  → POST /tasks/start
  → Ensure model is loaded (LitertLm.loadModel if not already)
  → Run inference: litertLm.generate({ prompt, stream: true })
  → For each token:
      Generate fresh IV
      Encrypt token with AES key from sessionMap
      Send { request_id, iv, ciphertext } via conn.send()
  → On final token:
      Send { request_id, done: true }
      POST /tasks/complete
      sessionMap.delete(request_id)
  → On error:
      Send { request_id, done: true, error: "message" }
      POST /tasks/complete with status: "failed"
      sessionMap.delete(request_id)
```

### Concurrency

The provider must handle **multiple simultaneous task requests** from different requesters. Each connection handler has its own `sessionMap` (Map keyed by `request_id`), scoped to the connection — not shared across connections.

The LiteRT-LM runtime may need to process tasks sequentially (depends on the native module's threading model). If so, maintain an internal task queue.

### Provider State Display

The UI should show:
- **Idle:** "Available to serve inference" (green indicator)
- **Busy:** "Processing task..." (yellow indicator) with current task ID and elapsed time
- **Offline:** "Not registered as provider" (gray indicator) — when model isn't downloaded

---

## Requester Module

Handles the case where this device offloads inference to remote peers.

### Decision Logic — Local vs. Remote

```
if (model is present AND provider is not currently busy) {
  // Run locally — faster, no network dependency
  runLocalInference(prompt);
} else {
  // Offload to remote peers
  const providers = await getAvailableProviders(count);
  dispatchToProviders(prompt, providers);
}
```

### Task Dispatch Flow

```
1. GET /peers/available?count=N
2. If no providers available → show "No providers available" error
3. Generate task_id = uuid.v4(), request_id = uuid.v4()
4. Generate AES-256-GCM key
5. Store: requestMap.set(request_id, { aesKey, providerId: peer_id })
6. For each provider (try up to N, sequentially):
   a. Import provider's RSA public key (PEM → CryptoKey)
   b. Build payload: { task_id, task_type, input_text, prompt_template }
   c. Encrypt payload with AES key
   d. Encrypt AES key with provider's RSA public key
   e. Build envelope: { request_id, encrypted_aes_key, iv, ciphertext }
   f. Open PeerJS DataConnection to provider
   g. conn.on('open') → conn.send(envelope)
   h. conn.on('data') → decrypt token, yield to UI
   i. conn.on('error' / timeout) → try next provider
7. On done signal: requestMap.delete(request_id)
8. On all providers exhausted / connection failures → show error
```

### Streaming Display

The UI must render tokens progressively as they arrive. Each decrypted token chunk should be appended to the chat message bubble for that request.

---

## UI / UX Requirements

### Screens

| Screen | Route | Purpose |
|--------|-------|---------|
| Model Setup | `/setup` | Shown if model is not downloaded. Download progress, skip option. |
| Chat | `/` | Main screen: message list, input bar, provider status badge. |
| Settings | `/settings` | Model parameters, provider count, peer ID display. |

### Chat Screen (`/`)

**Message Input Area:**
- Text input field for composing prompts
- Task type selector: dropdown or chips for `summarization`, `translation`, `creative_writing`, `other`
- Send button (disabled while sending)
- Provider count selector (how many peers to dispatch to, default 1)

**Message Bubbles:**
- User messages: right-aligned, primary color
- Assistant responses: left-aligned, secondary color
- Streaming tokens: appear progressively in the assistant bubble with a typing cursor effect
- Error messages: red-tinted bubble with retry button

**Status Bar (top):**
- Provider status indicator (colored dot + text):
  - Green: "Provider Ready" (model loaded, registered, idle)
  - Yellow: "Processing task..." (model loaded, is_busy = true)
  - Gray: "Requester Only" (model not downloaded)
- Peer connection status:
  - Green: "Connected" (PeerJS open, heartbeat succeeding)
  - Yellow: "Reconnecting..."
  - Red: "Disconnected"
- Tap status bar to expand: show peer ID, uptime, tasks completed

### Model Setup Screen (`/setup`)

- Full-screen card explaining the model's purpose
- Download button with size info
- Progress bar during download (percentage, MB downloaded / total)
- "Skip for now" link (registers as requester-only)
- On download error: retry button, error description

### Settings Screen (`/settings`)

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| Max Tokens | Number input | 512 | Max output tokens per inference |
| Temperature | Slider (0–2) | 0.7 | Model creativity / randomness |
| Top-K | Number input | 40 | Sampling diversity |
| Provider Count | Number input (1–5) | 1 | Number of peers to fetch when requesting |
| Task Type Default | Dropdown | `other` | Default task type for new messages |
| Peer ID | Read-only text | — | Display current PeerJS ID |
| Server URL | Read-only text | `p2p-ai.nash.dpdns.org` | Current server |

### Error States

| Scenario | UI Treatment |
|----------|-------------|
| No network | Full-screen "No Connection" banner with retry |
| Server unreachable | Toast "Server unavailable, retrying..." |
| Model download failed | Error card on setup screen with retry |
| No providers available | Toast "No available providers, try again later" |
| All provider connections failed | Error bubble "Could not reach any providers" with retry |
| PeerJS connection lost | Status bar turns red, auto-reconnect |
| Heartbeat failure | Logged, no visible UI unless 3+ consecutive failures |
| Model inference error | Error bubble "Inference failed" with error details |
| Decryption failure | Close connection, log error, try next provider |

---

## Project Structure

```
react-native-client/
├── app/
│   ├── _layout.tsx          # Root layout, navigation container
│   ├── index.tsx            # Chat screen (main)
│   ├── setup.tsx            # Model download / setup screen
│   └── settings.tsx         # Settings screen
├── components/
│   ├── ChatBubble.tsx       # Message bubble (user/assistant/error)
│   ├── ChatInput.tsx        # Input bar with task type selector and send
│   ├── StatusBar.tsx        # Provider + connection status indicator
│   ├── ModelDownload.tsx    # Download progress card
│   ├── ProviderSelector.tsx # Dropdown for provider count
│   └── TaskTypeSelector.tsx # Task type chips/dropdown
├── hooks/
│   ├── usePeer.ts           # PeerJS initialization and lifecycle
│   ├── useApi.ts            # Server API fetch hooks
│   ├── useModel.ts          # Model download, load, inference
│   ├── useProvider.ts       # Provider mode: listen for tasks, serve inference
│   ├── useRequester.ts      # Requester mode: dispatch tasks, stream responses
│   ├── useCrypto.ts         # RSA key generation, encryption helpers
│   └── useHeartbeat.ts      # 30-second heartbeat interval hook
├── lib/
│   ├── crypto.ts            # Cryptographic primitives (RSA, AES, PEM utilities)
│   ├── api.ts               # Fetch wrappers for all server endpoints
│   ├── peer.ts              # PeerJS config and connection helpers
│   ├── llm.ts               # LiteRT-LM wrapper (loadModel, generate)
│   ├── provider.ts          # Provider logic: handle incoming connections
│   ├── requester.ts         # Requester logic: dispatch to remote peers
│   └── storage.ts           # AsyncStorage wrappers (peer ID, settings)
├── types/
│   ├── chat.ts              # Message, Task, Peer types
│   ├── api.ts               # API request/response types
│   └── crypto.ts            # Envelope, SessionKey types
└── assets/                  # Icons, splash, fonts
```

---

## Non-Functional Requirements

### Performance
- RSA key generation: < 2 seconds on modern mobile devices
- Model loading (LiteRT-LM): < 5 seconds from app's document directory
- First token latency (local): < 1 second after model is loaded
- First token latency (P2P): < 3 seconds (includes peer connection + encryption + inference start)
- Streaming: tokens rendered progressively, not batched at end

### Reliability
- Heartbeat failure tolerance: 3 consecutive failures before server marks inactive
- P2P connection retry: try up to 3 providers per task before failing
- PeerJS reconnection: auto-retry with exponential backoff (1s, 2s, 4s, up to 30s)
- Model download: resume not supported (standard HTTP download); retry from scratch on failure

### Security
- RSA private key: never persisted to storage, held only in a React ref / hook state
- AES session keys: scoped per request_id in a local Map, purged on completion
- No task content logged to console in production (use debug flag)
- All P2P data encrypted end-to-end; server never sees plaintext

### Platform Support
- **Android:** API level 26+ (Android 8.0+)
- **iOS:** iOS 16.0+
- **Expo:** SDK 54 (managed workflow with dev client for native modules)

### Network
- HTTPS for all REST API calls
- WSS (Secure WebSocket) for PeerJS signaling
- ICE/STUN for WebRTC NAT traversal (STUN server: `stun.l.google.com:19302`)
- No TURN server configured (initial release; may be needed for restrictive NATs)

---

## Implementation Phases

### Phase 1: Foundation
- Project scaffold (Expo Router routes, navigation)
- API client (`lib/api.ts`) with all server endpoints
- Crypto module (`lib/crypto.ts`) using `@peculiar/webcrypto`
- PeerJS setup and connection management
- Settings persistence via AsyncStorage

### Phase 2: Requester Mode
- Requester module: fetch providers, encrypt, dispatch, stream decrypt, render
- Chat UI with streaming token display
- Peer discovery and connection flow
- Error handling for all failure modes

### Phase 3: Provider Mode
- Model download via `expo-file-system`
- LiteRT-LM integration: model loading and inference
- Provider module: listen for incoming connections, decrypt, infer, stream
- Concurrent task handling (multiple requesters)
- Task lifecycle: `/tasks/start` → inference → `/tasks/complete`

### Phase 4: Polish
- Background heartbeat for provider mode
- Status indicators and connectivity UI
- Settings screen
- Error recovery and reconnection logic
- Performance optimization

---

## References

| Resource | URL |
|----------|-----|
| Server (this repo) | `server/` directory |
| Web client reference (this repo) | `web-client/js/` directory |
| Server API spec (this repo) | `requirements/Initial.md` |
| react-native-litert-lm | https://github.com/hung-yueh/react-native-litert-lm |
| Model download | https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it.litertlm?download=true |
| react-native-peerjs | https://github.com/Zemke/react-native-peerjs |
| Published npm: react-native-peerjs | `@thyreality-inc/react-native-peerjs` (v1.0.4) |
| PeerJS Server | https://github.com/peers/peerjs-server |
