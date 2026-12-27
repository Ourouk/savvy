# Savvy

Vue 3, TypeScript, PrimeVue and Vite. This static wishlist uses idb for IndexedDB, Zod for local records and backups, and vite-plugin-pwa with Workbox for offline caching.

## Development

Use Node 22.12+ or 24, then run `npm ci`, `npm test`, and `npm run dev`. Run `npm run build` to type-check and generate dist. Serve dist over HTTPS. Offline caching is enabled in production only. Use a separate origin per deployment. A service worker caches the application shell on that origin.

## Data

Records live in the current browser profile. Clearing storage or changing origins can hide or destroy them. Export JSON before moving to another browser. Import merges new IDs, leaving existing items alone. Plain-text backups include all private notes and amounts. The importer accepts the previous two-item wishlist export. A revision check prevents overwriting a concurrent change from another tab.

Amounts use euro cents. Monthly balances follow the device's local calendar. Unpriced delivery remains unknown until supplied. Only confirmed purchases count toward actual spending. The reflection periods in src/model.ts are discretionary suggestions. The UI can open an Idealo search with the item name or the saved retailer link. It performs no automatic network requests for product details, financial data, analytics or affiliate tracking.

The static app has no API, cloud sync, D1 binding or MCP endpoint. Historical Drizzle migrations remain in version control for the prior deployment. Unbinding the database does not request deletion of historical server records.

## Android APK

The Android WebView packaging project lives in `apk/`. Run `bash apk/build.sh` to patch and build the current source into `apk/out/Savvy-<version>-unsigned.apk`. Pushing a `vX.Y.Z` tag builds, signs and publishes a release APK to GitHub Releases via `.github/workflows/release.yml`. See `apk/README.md` for SDK requirements, versioning and signing secrets.
