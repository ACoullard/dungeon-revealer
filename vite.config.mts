import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    babel({
      include: /[\\/]src[\\/].*\.[jt]sx?$/,
      // relay compiles graphql`` tags (configured via relay.config.js),
      // emotion enables component selectors and readable class names.
      plugins: ["relay", "@emotion"],
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    port: 4000,
    proxy: {
      "/api/socket.io": { target: "ws://localhost:3000", ws: true },
      "/api": "http://localhost:3000",
      "/files": "http://localhost:3000",
    },
  },
  optimizeDeps: {
    exclude: ["@react-spring/web"],
  },
  build: {
    outDir: "build",
  },
});
