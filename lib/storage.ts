import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AppSettings } from "@/types/chat";

const PEER_ID_KEY = "p2p-ai.peer-id";
const SETTINGS_KEY = "p2p-ai.settings";
const SETUP_SKIPPED_KEY = "p2p-ai.setup-skipped";

export const defaultSettings: AppSettings = {
  maxTokens: 512,
  temperature: 0.7,
  topK: 40,
  providerCount: 1,
  defaultTaskType: "other",
  peerHost: "p2p-ai.nash.dpdns.org",
  peerPort: 443,
  peerPath: "/peer-server",
  peerSecure: true
};

export async function getStoredPeerId() {
  return AsyncStorage.getItem(PEER_ID_KEY);
}

export async function setStoredPeerId(peerId: string) {
  await AsyncStorage.setItem(PEER_ID_KEY, peerId);
}

export async function getSettings(): Promise<AppSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!raw) return defaultSettings;
  return { ...defaultSettings, ...JSON.parse(raw) };
}

export async function setSettings(settings: AppSettings) {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function getSetupSkipped() {
  return (await AsyncStorage.getItem(SETUP_SKIPPED_KEY)) === "true";
}

export async function setSetupSkipped(skipped: boolean) {
  await AsyncStorage.setItem(SETUP_SKIPPED_KEY, skipped ? "true" : "false");
}
