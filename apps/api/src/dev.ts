import { serve } from "@hono/node-server";
import app, { env, logger } from "./index.js";

serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  logger.info(`API on http://localhost:${info.port} (docs: /docs)`);
});
