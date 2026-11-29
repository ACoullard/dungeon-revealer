import { fileURLToPath } from "url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";

const root = fileURLToPath(new URL(".", import.meta.url));

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, "");
  const backend = `localhost:${env.PORT ?? 3000}`;

  return {
    plugins: [
      babel({
        include: /[\\/]src[\\/].*\.[jt]sx?$/,
        // relay compiles graphql`` tags (configured via relay.config.js).
        plugins: ["relay"],
      }),
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      port: Number(env.FRONTEND_PORT ?? 4000),
      // Falling back to another port would keep proxying to this checkout's backend port.
      strictPort: true,
      proxy: {
        "/api/socket.io": { target: `ws://${backend}`, ws: true },
        "/api": `http://${backend}`,
        "/files": `http://${backend}`,
      },
    },
    optimizeDeps: {
      exclude: ["@react-spring/web"],
    },
    build: {
      outDir: "build",
    },
  };
});
