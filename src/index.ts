import "dotenv/config";
import { getAccessToken } from "./auth.js";
import { connect, disconnect } from "./gateway.js";
import { onC2CMessage, onGroupAtMessage, onInteraction } from "./handler.js";
import { initCache } from "./clients/steamdt.js";

async function main() {
  console.log("[Bot] Starting CS2 QQ bot...");

  const required = ["QQ_APP_ID", "QQ_APP_SECRET", "STEAMDT_API_KEY", "CSQAQ_API_TOKEN"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(`[Bot] Missing env vars: ${missing.join(", ")}`);
    process.exit(1);
  }

  try {
    await initCache();
    const token = await getAccessToken();
    console.log(`[Bot] QQ AccessToken ready (${token.slice(0, 10)}...)`);

    await connect({
      onReady: () => console.log("[Bot] Gateway ready"),
      onC2CMessage,
      onGroupAtMessage,
      onInteraction,
    });

    console.log("[Bot] Running. Waiting for QQ messages...");
  } catch (err) {
    console.error("[Bot] Startup failed:", err);
    process.exit(1);
  }
}

process.on("SIGINT", () => {
  console.log("\n[Bot] SIGINT received, shutting down...");
  disconnect();
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("[Bot] SIGTERM received, shutting down...");
  disconnect();
  process.exit(0);
});

void main();
