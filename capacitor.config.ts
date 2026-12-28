import type { CapacitorConfig } from "@capacitor/cli";
import { existsSync, readFileSync } from "node:fs";

const APP_ID = "com.ceewaladai.app";

// Push needs a google-services.json registered for this exact package.
// Without it Firebase isn't initialised and PushNotifications.register() crashes the app,
// so leave the plugin out of the native build until the right file is in place.
const googleServicesPath = "android/app/google-services.json";
const hasFirebaseConfig =
  existsSync(googleServicesPath) && readFileSync(googleServicesPath, "utf8").includes(`"${APP_ID}"`);

const config: CapacitorConfig = {
  appId: APP_ID,
  appName: "CEE Wala Dai",
  webDir: "dist",
  // The app ships its own screens and talks to the server at VITE_API_BASE_URL (set it before building).
  server: { androidScheme: "https" },
  android: hasFirebaseConfig
    ? undefined
    : {
        includePlugins: [
          "@capacitor/app",
          "@capacitor/browser",
          "@capacitor/local-notifications",
          "@capacitor/share",
        ],
      },
};

export default config;
