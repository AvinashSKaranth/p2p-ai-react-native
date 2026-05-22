import * as React from "react";
import { defaultSettings, getSettings, setSettings } from "@/lib/storage";
import type { AppSettings } from "@/types/chat";

export function useSettings() {
  const [settings, setSettingsState] = React.useState<AppSettings>(defaultSettings);

  React.useEffect(() => {
    getSettings().then(setSettingsState).catch(() => setSettingsState(defaultSettings));
  }, []);

  const updateSettings = React.useCallback((patch: Partial<AppSettings>) => {
    setSettingsState((current) => {
      const next = { ...current, ...patch };
      void setSettings(next);
      return next;
    });
  }, []);

  return { settings, updateSettings };
}
