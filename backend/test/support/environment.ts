/**
 * What the app reads from its environment. Loaded before any module of the app, because some of it
 * is read while loading, and because nothing may come from `.env`: that file can point to a live
 * database.
 */
Object.assign(process.env, {
  DOTENV_CONFIG_PATH: "test/no-env-file",
  DOTENV_CONFIG_QUIET: "true",
  // Replaced by the address of the in-memory database. Until then nothing can be reached.
  MONGO_URI: process.env.TEST_MONGO_URI ?? "mongodb://127.0.0.1:1/unused",
  REDIS_URL: "redis://127.0.0.1:1",
  LIVEKIT_URL: "wss://example.livekit.cloud",
  LIVEKIT_API_KEY: "test-key",
  LIVEKIT_API_SECRET: "a-test-secret-of-at-least-32-characters",
  GROQ_API_KEY: "unused",
  DEEPGRAM_API_KEY: "unused",
  CLIENT_URL: "http://localhost:8080",
  GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
  ADMIN_EMAILS: " Boss@Gmail.com , second@gmail.com",
  ADMIN_API_KEY: "test-admin-key",
});

delete process.env.MAX_CALLS_PER_HOUR;
delete process.env.MAX_CALL_MINUTES;

// The app's own log lines would bury the results.
if (!process.env.SHOW_LOGS) {
  console.log = () => {};
  console.warn = () => {};
}
