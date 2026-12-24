// Must stay the first import: other modules read process.env while loading.
import "dotenv/config";

import app from "./app.js";
import { connectDB } from "./config/mongodb.js";
import { connectRedis } from "./config/redis.js";
import { User } from "./models/user.model.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await Promise.all([connectDB(), connectRedis()]);

  // Two accounts with one address are impossible only once the unique index exists.
  await User.init();

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
};

startServer().catch((error) => {
  console.error("[STARTUP ERROR]", error);
  process.exit(1);
});
