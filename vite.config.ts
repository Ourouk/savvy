import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  base: "./",
  plugins: [
    vue(),
    VitePWA({
      manifest: false,
      injectRegister: "auto",
      workbox: {
        globPatterns: ["**/*.{html,js,css,svg,png,woff,woff2,webmanifest}"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: "es2022" },
});
