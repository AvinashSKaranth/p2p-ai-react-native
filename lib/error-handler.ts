import { Alert } from "react-native";

// Global handler for JS errors and promise rejections.
// NOTE: Native crashes (SIGSEGV, SIGABRT, SIGILL) kill the process and
// cannot be caught here. Use `adb logcat *:E AndroidRuntime:D DEBUG:D`
// to capture native crash logs.

declare const global: any;

function logError(type: string, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error ? err.stack : "";
  console.error(`[GLOBAL ERROR] ${type}: ${message}`);
  if (stack) {
    console.error(stack);
  }
}

export function setupGlobalErrorHandlers() {
  const errorUtils = global.ErrorUtils;
  const originalHandler = errorUtils?.getGlobalHandler?.();

  errorUtils?.setGlobalHandler?.((err: Error, isFatal?: boolean) => {
    logError(isFatal ? "FATAL JS ERROR" : "JS ERROR", err);
    if (__DEV__) {
      Alert.alert(isFatal ? "Fatal Error" : "Error", err.message);
    }
    if (originalHandler) {
      originalHandler(err, isFatal);
    }
  });

  // Unhandled promise rejections
  const originalRejectionTracker = global.__rejectionHandler;
  global.__rejectionHandler = (id: number, err: unknown) => {
    logError(`PROMISE REJECTION (id:${id})`, err);
    if (originalRejectionTracker) {
      originalRejectionTracker(id, err);
    }
  };

  // Native-level crash indicator (if Hermes/Metro exposes it)
  if (global.HermesInternal?.getRuntimeProperties) {
    console.log("[error-handler] Hermes runtime detected");
  }

  console.log("[error-handler] Global error handlers installed");
}
