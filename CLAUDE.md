# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a React Native (Expo) mobile app that connects to a P2P AI distributed inference network. It runs Gemma 4 on-device via `react-native-litert-lm` and participates as both a **provider** (serving inference to peers) and a **requester** (offloading inference to remote peers when local inference is unavailable). All P2P communication is end-to-end encrypted with a hybrid RSA + AES-GCM scheme.

Server hostname: `https://p2p-ai.nash.dpdns.org`

## Development Commands

| Command | Purpose |
|---------|---------|
| `npm run start` | Start the Expo development server |
| `npm run android` | Build and run the Android dev client (`expo run:android`) |
| `npm run ios` | Build and run the iOS dev client (`expo run:ios`) |
| `npm run web` | Start the web preview (`expo start --web`) |
| `npm run typecheck` | Run TypeScript in no-emit mode (`tsc --noEmit`) |

This project uses **native modules** (`react-native-litert-lm`, `react-native-webrtc`, `react-native-reanimated`, etc.) and requires `expo run:android` / `expo run:ios` rather than Expo Go. The `android/` directory is prebuilt and checked in.

### Android-specific setup

A helper script at `scripts/setup-local-properties.js` creates `android/local.properties` pointing to the local Android SDK. Run it once if `android/local.properties` is missing.

## High-Level Architecture

### Routing (Expo Router)

Routes live under `app/`:
- `app/_layout.tsx` — Root layout with `GestureHandlerRootView`, `AppStateProvider`, and a `Stack` navigator.
- `app/index.tsx` — Main chat screen.
- `app/setup.tsx` — Model download/onboarding screen (modal).
- `app/settings.tsx` — Settings screen.

### State & Data Flow

All shared state is centralized in `hooks/use-app-state.tsx`, which composes:
- `useSettings` — persists app settings (max tokens, temperature, etc.) via AsyncStorage.
- `useModel` — checks for, downloads, loads, and runs inference with the on-device Gemma model.
- `useCryptoIdentity` — generates an RSA-2048 keypair on mount and exports the public key as PEM.
- `usePeer` — manages the PeerJS WebRTC connection lifecycle, reconnection backoff, and peer ID persistence.
- `useProvider` — listens for incoming PeerJS data connections, decrypts tasks, runs local inference, and streams encrypted tokens back.
- `useRequester` — fetches available providers from the server, dispatches encrypted prompts, and decrypts streaming responses.

`use-app-state.tsx` decides whether to run inference locally (if the model is present and the provider isn't busy) or remotely.

### P2P & Encryption

- **PeerJS** (`@thyreality-inc/react-native-peerjs` + `react-native-webrtc`) handles WebRTC data channels for peer-to-peer messaging.
- **Crypto** (`lib/crypto.ts`) uses `@peculiar/webcrypto` (polyfill) for RSA-OAEP 2048-bit and AES-GCM 256-bit operations.
- Each request gets a fresh AES key, encrypted with the provider's RSA public key. Tokens are streamed back with a fresh IV per chunk.
- The RSA private key lives only in memory and is never persisted.

### Server API

`lib/api.ts` wraps the REST API:
- `POST /peers/register` — register as provider/requester.
- `GET /peers/available?count=N` — fetch idle providers.
- `POST /peers/heartbeat` — 30-second keep-alive.
- `DELETE /peers/:peer_id` — graceful disconnect.
- `POST /tasks/start` and `POST /tasks/complete` — task lifecycle reporting.

### Model Management

- The on-device model (`gemma-4-E2B-it.litertlm`) is downloaded from HuggingFace into `FileSystem.documentDirectory`.
- If the model is present, the app registers as a provider (`is_provider: true`).
- If absent, the user sees the setup screen and can optionally skip to requester-only mode.
- `react-native-litert-lm` loads the model file and supports streaming token generation.

## Project Conventions

- Path alias `@/*` maps to `./*` (configured in `tsconfig.json`).
- `tsconfig.json` extends `expo/tsconfig.base` with `strict: true`.
- `babel.config.js` uses `babel-preset-expo` plus `react-native-reanimated/plugin`.
- `app.json` enables the new React Native architecture (`newArchEnabled: true`), targets iOS 16.0+, and Android API 26+.
- There are **no project tests or linting setup** currently.

## Key Files

| File | Purpose |
|------|---------|
| `lib/constants.ts` | Server origin, PeerJS host/path, heartbeat interval, model download URL |
| `lib/api.ts` | Fetch wrappers for all server endpoints |
| `lib/crypto.ts` | RSA/AES-GCM encryption primitives |
| `lib/peer.ts` | PeerJS peer factory and connection helpers |
| `lib/llm.ts` | LiteRT-LM wrapper (loadModel, generate) |
| `lib/storage.ts` | AsyncStorage helpers |
| `types/chat.ts` | Core app types (MessageRole, ChatMessage, AppSettings, etc.) |
| `types/api.ts` | API request/response types |
| `types/crypto.ts` | EncryptedEnvelope, TaskPayload types |

## Important Notes

- Peer heartbeats run on a 30-second interval. The server marks peers inactive after 90 seconds without a heartbeat.
- The provider must handle multiple simultaneous incoming PeerJS connections; each connection maintains its own `sessionMap` keyed by `request_id`.
- LiteRT-LM may process tasks sequentially depending on the native module's threading model.
- `react-native-get-random-values` is imported before crypto operations to ensure `crypto.getRandomValues` is available.
