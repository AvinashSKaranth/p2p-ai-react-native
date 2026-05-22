import { createLLM } from "react-native-litert-lm";
import type { LiteRTLM } from "react-native-litert-lm";

export type GenerateOptions = {
  prompt: string;
  maxTokens: number;
  temperature: number;
  topK: number;
  onToken: (token: string) => void;
};

let llm: LiteRTLM | null = null;

function stripFileScheme(uri: string): string {
  return uri.startsWith("file://") ? uri.slice(7) : uri;
}

export async function loadModel(modelUri: string, settings: Pick<GenerateOptions, "maxTokens" | "temperature" | "topK">) {
  try {
    console.log("[loadModel] creating LLM instance");
    if (!llm) {
      llm = createLLM();
    }
    const path = stripFileScheme(modelUri);
    console.log("[loadModel] calling native loadModel with path:", path);
    await llm.loadModel(path, {
      backend: "gpu",
      maxTokens: settings.maxTokens,
      temperature: settings.temperature,
      topK: settings.topK
    });
    console.log("[loadModel] native loadModel completed");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[loadModel] ERROR:", message);
    if (err instanceof Error && err.stack) {
      console.error(err.stack);
    }
    throw new Error(`Model loading failed: ${message}`);
  }
}

export async function generateText(options: GenerateOptions) {
  try {
    if (!llm) {
      throw new Error("Model is not loaded");
    }

    console.log("[generateText] starting sendMessageAsync");
    return new Promise<string>((resolve, reject) => {
      let output = "";
      try {
        llm!.sendMessageAsync(options.prompt, (token, done) => {
          try {
            console.log("[generateText] token received, done:", done);
            output += token;
            options.onToken(token);
            if (done) {
              console.log("[generateText] generation done");
              resolve(output);
            }
          } catch (callbackErr) {
            console.error("[generateText] callback error:", callbackErr);
            reject(callbackErr);
          }
        });
      } catch (initErr) {
        console.error("[generateText] init error:", initErr);
        reject(initErr);
      }
    });
  } catch (outerErr) {
    const message = outerErr instanceof Error ? outerErr.message : String(outerErr);
    console.error("[generateText] ERROR:", message);
    throw outerErr;
  }
}
