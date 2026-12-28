// Vite builds the React shell and the chart into one bundle in dist/.
//
// - `npm run dev`   serves the app with hot reload on http://localhost:5173. Vite serves
//                   public/ledger.wasm (written there by `make wasm`) itself, so the Blood
//                   server isn't needed while you work on the frontend.
// - `npm run build` writes dist/index.html, dist/assets/*.js|css (names with a content hash) and
//                   dist/ledger.wasm (copied from public/). The Blood server serves dist/.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
