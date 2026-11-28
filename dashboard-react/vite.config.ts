/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base: './' so the production build can also be opened from the filesystem.
// test.pool: the default pool intermittently fails every file with "Vitest failed to find the
// runner" (a duplicated vitest instance on this setup); vmThreads gives each file its own context.
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: { pool: "vmThreads", css: { include: /.+/ } },
});
