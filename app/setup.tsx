import { router } from "expo-router";
import { ScrollView } from "react-native";
import { ModelDownload } from "@/components/model-download";
import { useAppState } from "@/hooks/use-app-state";

export default function SetupScreen() {
  const app = useAppState();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 16, minHeight: "100%", justifyContent: "center" }}
      style={{ backgroundColor: "#f6f7fb" }}
    >
      <ModelDownload
        state={app.model.downloadState}
        onDownload={app.model.downloadModel}
        onDelete={app.model.deleteModel}
        onSkip={() => {
          void app.skipSetup();
          router.back();
        }}
      />
    </ScrollView>
  );
}
