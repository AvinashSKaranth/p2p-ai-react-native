import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { Stack } from "expo-router/stack";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Pressable, View } from "react-native";
import { AppStateProvider } from "@/hooks/use-app-state";
import { setupGlobalErrorHandlers } from "@/lib/error-handler";

setupGlobalErrorHandlers();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppStateProvider>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{
            headerLargeTitle: true,
            headerShadowVisible: false,
            headerBackButtonDisplayMode: "minimal",
            contentStyle: { backgroundColor: "#f6f7fb" }
          }}
        >
          <Stack.Screen
            name="index"
            options={{
              title: "P2P AI",
              headerRight: () => (
                <View style={{ flexDirection: "row", gap: 4, marginRight: 8 }}>
                  <Link href="/setup" asChild>
                    <Pressable style={{ padding: 8 }}>
                      <Ionicons name="cube-outline" size={22} color="#111827" />
                    </Pressable>
                  </Link>
                  <Link href="/settings" asChild>
                    <Pressable style={{ padding: 8 }}>
                      <Ionicons name="settings-outline" size={22} color="#111827" />
                    </Pressable>
                  </Link>
                </View>
              )
            }}
          />
          <Stack.Screen name="setup" options={{ title: "Model Setup", presentation: "modal" }} />
          <Stack.Screen name="settings" options={{ title: "Settings" }} />
        </Stack>
      </AppStateProvider>
    </GestureHandlerRootView>
  );
}
