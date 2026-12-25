import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { getDb } from "./services/localStore.js";
import { logger } from "./utils/logger.js";

if (env.dataMode === "local") {
  getDb(); // Ensure local seeded DB exists on boot
}

const app = createApp();
app.listen(env.port, () => {
  logger.info("TORRENT VAULT server started", {
    url: `http://localhost:${env.port}`,
    dataMode: env.dataMode,
    nodeEnv: env.nodeEnv
  });
});
