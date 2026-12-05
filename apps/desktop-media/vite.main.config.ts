import fs from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

const external = [
  "electron",
  // Native module must stay external for Electron runtime loading.
  "better-sqlite3",
  "bindings",
  "node-gyp-build",
  // Resolves vendored ExifTool binary via dynamic require; bundling breaks path lookup.
  "exiftool-vendored",
  // Mutates `module.exports` at runtime; Rollup's ESM interop yields read-only namespace (setter throws).
  "local-reverse-geocoder",
  // Transformers.js + ONNX runtime: must be loaded at runtime, not bundled.
  "@huggingface/transformers",
  "onnxruntime-node",
  "sharp",
  // Platform binary path must resolve from node_modules at runtime.
  "@ffmpeg-installer/ffmpeg",
  ...builtinModules,
  ...builtinModules.map((moduleName) => `node:${moduleName}`),
];

function copyConptyHost(): Plugin {
  return {
    name: "copy-conpty-host",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "conpty-host.cs",
        source: fs.readFileSync(path.resolve(__dirname, "electron/speech/conpty-host.cs")),
      });
    },
  };
}

/**
 * Rollup hoists requires above in-module setup. The stats worker must extend
 * Node's module path before the first better-sqlite3 require, or an unpacked
 * copy cannot see dependencies stored inside app.asar.
 */
function prependFaceStatsWorkerModulePaths(): Plugin {
  const prelude = `
const __faceStatsModule = require("node:module");
const __faceStatsPath = require("node:path");
const __faceStatsResources = process.resourcesPath;
if (typeof __faceStatsResources === "string" && __faceStatsResources.length > 0) {
  const __faceStatsPaths = __faceStatsModule.globalPaths;
  const __faceStatsExtra = [
    __faceStatsPath.join(__faceStatsResources, "app.asar", "node_modules"),
    __faceStatsPath.join(__faceStatsResources, "app.asar.unpacked", "node_modules"),
  ];
  for (const __faceStatsEntry of __faceStatsExtra) {
    if (!__faceStatsPaths.includes(__faceStatsEntry)) __faceStatsPaths.push(__faceStatsEntry);
  }
}
`;
  return {
    name: "prepend-face-stats-worker-module-paths",
    renderChunk(code, chunk) {
      if (chunk.fileName !== "folder-face-stats-worker.js" && chunk.fileName !== "qwen3-text-embed-worker.js") {
        return null;
      }
      if (code.includes("__faceStatsModule")) return null;
      const strict = '"use strict";';
      if (code.startsWith(strict)) {
        return { code: `${strict}${prelude}${code.slice(strict.length)}`, map: null };
      }
      return { code: `${prelude}${code}`, map: null };
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [copyConptyHost(), prependFaceStatsWorkerModulePaths()],
  resolve: {
    // Force Node.js package entry points so libraries like Jimp use their
    // Node build (file I/O, native buffers) instead of the browser build.
    conditions: ["node"],
  },
  // Electron main process runs in Node.js — keep process.env as a runtime
  // reference instead of replacing it with a build-time constant.
  define: {
    "process.env": "process.env",
  },
  build: {
    outDir: "dist-electron",
    emptyOutDir: true,
    sourcemap: mode !== "production",
    target: "node20",
    rollupOptions: {
      external,
      input: {
        main: path.resolve(__dirname, "electron/main.ts"),
        preload: path.resolve(__dirname, "electron/preload.ts"),
        "folder-face-stats-worker": path.resolve(__dirname, "electron/ipc/folder-face-stats-worker.ts"),
        "qwen3-text-embed-worker": path.resolve(__dirname, "electron/text-embedding/qwen3-text-embed-worker.ts"),
      },
      output: {
        format: "cjs",
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
      },
    },
  },
}));
