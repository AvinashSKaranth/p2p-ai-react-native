// Polyfill browser globals for react-native-webrtc before importing peerjs
import { registerGlobals } from "react-native-webrtc";

registerGlobals();

if (typeof global !== "undefined") {
  if (typeof (global as any).window === "undefined") {
    (global as any).window = global;
  }
  if (typeof (global as any).location === "undefined") {
    (global as any).location = { protocol: "https:" };
  }
}
