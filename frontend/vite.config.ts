import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss(), tsconfigPaths()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  server: {
    // This computer only. To test on a phone, run `npm run dev -- --host` on a trusted network.
    host: "localhost",
    port: 8080,
    strictPort: true,
    // The live site passes these on to the backend in the same way. The browser tests bring their own.
    proxy: { "/api": process.env.API_URL ?? "http://localhost:5000" },
  },
});
