import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const workspaceRoot = path.resolve(__dirname, "../..");

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // Resolve workspace package to source so Vite watches and updates it in desktop dev.
      "@emk/media-viewer": path.resolve(workspaceRoot, "packages/media-viewer/src/index.ts"),
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    fs: {
      allow: [workspaceRoot],
    },
  },
  optimizeDeps: {
    // Prevent prebundling workspace source package as immutable dependency.
    exclude: ["@emk/media-viewer"],
    include: ["swiper/react", "swiper/modules"],
  },
  build: {
    outDir: "dist-renderer",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, "index.html"),
        tv: path.resolve(__dirname, "tv.html"),
      },
    },
  },
});
