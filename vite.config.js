import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "cutit-offline",
      apply: "build",
      enforce: "post",
      generateBundle(_, bundle) {
        const template = readFileSync(
          new URL("./src/sw.js", import.meta.url),
          "utf8",
        );
        const files = [
          ...Object.keys(bundle),
          "icon-192.png",
          "icon-512.png",
          "icon-maskable-512.png",
          "apple-touch-icon.png",
          "favicon-16.png",
          "favicon-32.png",
          "manifest.json",
        ].sort();
        const hash = createHash("sha256").update(template);
        for (const path of files) {
          const item = bundle[path];
          hash
            .update(path)
            .update(
              item
                ? (item.code ?? item.source)
                : readFileSync(new URL("./public/" + path, import.meta.url)),
            );
        }
        const source = template
          .replace("__REVISION__", hash.digest("hex").slice(0, 16))
          .replace("__FILES__", JSON.stringify(files));
        this.emitFile({ type: "asset", fileName: "sw.js", source });
      },
    },
  ],
  // For GitHub Pages: set base to your repo name, e.g. "/cutit/"
  // For local dev or Vercel/Netlify: leave as "/"
  base: "/cutit/",
  build: {
    rollupOptions: {
      input: [
        "index.html",
        "planner/index.html",
        "studies/cabinet-layout/index.html",
      ].map((path) => fileURLToPath(new URL(path, import.meta.url))),
    },
  },
});
