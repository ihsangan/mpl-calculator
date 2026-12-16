import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // Opt-in: sourcemaps expose the full source to bundle downloaders.
    sourcemap: process.env.BUILD_SOURCEMAP === "true",
  },
  server: {
    // `pnpm dev` serves the UI; the API is `wrangler dev` on 8787.
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
  worker: {
    // ELO is a dynamic import inside the worker, so it needs code-splitting;
    // IIFE workers cannot split and would inline it back.
    format: "es",
  },
})
