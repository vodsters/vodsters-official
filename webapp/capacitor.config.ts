import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env["CAPACITOR_SERVER_URL"]?.trim();

const config: CapacitorConfig = {
  appId: "com.vodsters.app",
  appName: "Vodsters",
  // TanStack Start emits server-rendered assets without a standalone index.html.
  // This small local page is only a fallback; normal app use loads the hosted app.
  webDir: "capacitor/www",
  ...(serverUrl
    ? {
        server: {
          url: serverUrl,
          cleartext: serverUrl.startsWith("http://"),
        },
      }
    : {}),
};

export default config;
