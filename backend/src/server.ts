// Must stay the first import: other modules read process.env while loading.
import "dotenv/config";

import app from "./app.js";
import { connectDB } from "./config/mongodb.js";
import { connectRedis } from "./config/redis.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await Promise.all([connectDB(), connectRedis()]);

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
};

startServer().catch((error) => {
  console.error("[STARTUP ERROR]", error);
  process.exit(1);
});
