import * as React from "react";
import * as FileSystem from "expo-file-system/legacy";
import {
  MODEL_FILE_NAME,
  MODEL_SIZE_TOLERANCE_BYTES,
  MODEL_EXPECTED_SIZE_BYTES,
  MODEL_URL
} from "@/lib/constants";
import { generateText, loadModel } from "@/lib/llm";
import type { AppSettings, DownloadState } from "@/types/chat";

const modelUri = `${FileSystem.documentDirectory}${MODEL_FILE_NAME}`;

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function validateModelSize(sizeBytes: number | undefined): string | null {
  if (sizeBytes === undefined) return "Could not determine file size.";
  const diff = Math.abs(sizeBytes - MODEL_EXPECTED_SIZE_BYTES);
  if (diff > MODEL_SIZE_TOLERANCE_BYTES) {
    return `Model file appears corrupt or incomplete. Expected ${formatSize(MODEL_EXPECTED_SIZE_BYTES)}, got ${formatSize(sizeBytes)}.`;
  }
  return null;
}

export function useModel() {
  const [downloadState, setDownloadState] = React.useState<DownloadState>({ status: "checking" });
  const [loaded, setLoaded] = React.useState(false);

  const checkModel = React.useCallback(async () => {
    setDownloadState({ status: "checking" });
    const info = await FileSystem.getInfoAsync(modelUri);
    if (!info.exists) {
      setDownloadState({ status: "absent" });
      return;
    }
    const error = validateModelSize(info.size);
    if (error) {
      setDownloadState({ status: "failed", error });
      return;
    }
    setDownloadState({ status: "present", uri: modelUri, sizeBytes: info.size });
  }, []);

  React.useEffect(() => {
    void checkModel();
  }, [checkModel]);

  const downloadModel = React.useCallback(async () => {
    try {
      setDownloadState({ status: "downloading", progress: 0, bytesWritten: 0, totalBytes: 0 });
      const download = FileSystem.createDownloadResumable(MODEL_URL, modelUri, {}, (progress) => {
        const totalBytes = progress.totalBytesExpectedToWrite || 0;
        const bytesWritten = progress.totalBytesWritten || 0;
        setDownloadState({
          status: "downloading",
          progress: totalBytes ? bytesWritten / totalBytes : 0,
          bytesWritten,
          totalBytes
        });
      });
      await download.downloadAsync();
      await checkModel();
    } catch (err) {
      setDownloadState({ status: "failed", error: err instanceof Error ? err.message : "Download failed" });
    }
  }, [checkModel]);

  const deleteModel = React.useCallback(async () => {
    try {
      await FileSystem.deleteAsync(modelUri, { idempotent: true });
      setLoaded(false);
      await checkModel();
    } catch (err) {
      console.error("[deleteModel] failed:", err);
    }
  }, [checkModel]);

  const ensureLoaded = React.useCallback(async (settings: Pick<AppSettings, "maxTokens" | "temperature" | "topK">) => {
    if (loaded) {
      console.log("[ensureLoaded] already loaded");
      return;
    }
    console.log("[ensureLoaded] loading model");
    try {
      const info = await FileSystem.getInfoAsync(modelUri);
      if (!info.exists) throw new Error("Model file is not downloaded");
      const sizeError = validateModelSize(info.size);
      if (sizeError) throw new Error(sizeError);
      await loadModel(modelUri, settings);
      console.log("[ensureLoaded] model loaded");
      setLoaded(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[ensureLoaded] ERROR:", message);
      if (err instanceof Error && err.stack) console.error(err.stack);
      throw new Error(`ensureLoaded failed: ${message}`);
    }
  }, [loaded]);

  const runLocalInference = React.useCallback(
    async (prompt: string, settings: Pick<AppSettings, "maxTokens" | "temperature" | "topK">, onToken: (token: string) => void) => {
      console.log("[runLocalInference] start");
      try {
        await ensureLoaded(settings);
        console.log("[runLocalInference] calling generateText");
        return await generateText({
          prompt,
          maxTokens: settings.maxTokens,
          temperature: settings.temperature,
          topK: settings.topK,
          onToken
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error("[runLocalInference] ERROR:", message);
        if (err instanceof Error && err.stack) console.error(err.stack);
        throw new Error(`runLocalInference failed: ${message}`);
      }
    },
    [ensureLoaded]
  );

  return {
    downloadState,
    modelUri,
    modelPresent: downloadState.status === "present",
    modelLoaded: loaded,
    checkModel,
    downloadModel,
    deleteModel,
    ensureLoaded,
    runLocalInference
  };
}
