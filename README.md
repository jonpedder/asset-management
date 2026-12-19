# Asset Management

Static operational resource and facility inventory with browser-local CSV staging and carefully gated asset editing.

## Features

- ArcGIS Maps SDK for JavaScript 5.1 CDN with `$arcgis.import`
- Read-only NERIS apparatus discovery with incident address/My Location, searchable multi-select types, distance rings, per-station route deduplication, drive-time ranking with straight-line fallback, candidate map selection, and explicit availability warning
- NERIS Fire Departments and Fire Stations reference layers plus combined address/place and NERIS map search; public item/service IDs are deployment-managed in `config/app.json`
- Anonymous service access attempt plus optional full-page ArcGIS OAuth redirect sign-in
- Explicit, authorized Resources updates and complete Facilities add/update/remove using loaded SDK FeatureLayers and capability gates
- Accessible inventory table with combined search/source/facility/city/ZIP filters, persistent checkbox selection, details, map selection, and source provenance
- Explicit bulk facility assignment for imported and authorized service assets, plus facility form editing, address preview, and one-shot map placement
- Robust local CSV parsing and normalization; no CSV upload or persistence
- Location hierarchy: current resource match, facility match, deterministic mocked county point
- Category-based resource picture symbols shared by the Web Map and inventory list, plus distinct imported/mocked symbology and mocked-point visibility control
- Invented demo data available only after the operational service cannot load
- Settings & Help page with browser-local branding, labels, colors, connection diagnostics, and startup defaults
- Dependency-free, branded Help & How-to PDF generation in the browser
- Allowlisted `site/` build artifact for GitHub Pages

## Local development

Requirements: Node.js 20+ and a static web server. No npm packages are required.

```bash
npm test
npm run build
npx serve site
```

Opening `index.html` directly with `file://` is unsupported because modules and config are fetched over HTTP.

## Configuration

Runtime public configuration is in `config/app.json`. The OAuth client ID is a public identifier, not a secret. Asset Management uses a full-page authorization-code redirect to the registered canonical URL `https://jonpedder.github.io/asset-management/`. This avoids popup/opener failures during Entra or ArcGIS sign-in. The dedicated callback remains registered for future popup use, but the current flow does not depend on it. The existing Resource & Asset Management application is not modified.

Teams sign-in uses an authorization-code PKCE handoff. The initiating tab retains the verifier in memory and exchanges the code returned by the popup. The tab stores the state, challenge, and timestamp temporarily in localStorage; the popup receives them in the start URL fragment, clears the URL, and uses its own sessionStorage record for callback validation. Neither handoff store contains tokens or the verifier. The callback clears its query before loading external scripts, though the authorization code is initially present in that URL. After sign-in, a sessionStorage flag enables **Retry previous session** after a reload; retry may require signing in again and does not persist credentials. Sign-out clears the flag.

The Teams pages use TeamsJS 2.19.0. Validate Teams desktop, Teams web, and standalone browser sign-in, sign-out, private layers, and reload recovery before deployment. GitHub Pages paths share an origin, so path separation alone does not isolate storage or establish the identity of the initiating Teams app.

The fallback center is configured to an approximate San Mateo County map center. It is used only to create clearly labeled deterministic mock points when no resource or facility geometry can be matched; it is not an operational asset location.

## Privacy and data safety

Import begins in Settings. CSV text is parsed locally and discarded; normalized records and imported edits, including bulk facility assignment, remain in `sessionStorage` for the current tab/session. Imports are not bulk geocoded or uploaded. Signed-in operators can explicitly update resources and add, update, or remove facilities only when the loaded FeatureLayer reports the required capability and payload checks pass. Facility removal never removes or reassigns assets. All service writes use `FeatureLayer.applyEdits`; there is no tokenized REST write path. Address geocoding and service edits can consume services or credits and require permission.

## Symbol sources

The resource-category taxonomy is informed by the [NAPSG Foundation Symbol Library](https://www.napsgfoundation.org/symbology). The bundled SVG artwork uses modified [Font Awesome Free](https://fontawesome.com/) solid icons under CC BY 4.0; the complete license is published at `assets/resource-icons/FONT-AWESOME-LICENSE.txt`. The protected Red Cross emblem is not used; medical resources use a general first-aid kit symbol.

## Build and deployment

`npm run build` deletes and recreates `site/`, copying only `index.html`, `oauth-callback.html`, `src/`, `styles/`, and the public runtime `config/app.json`. GitHub Pages deploys only `site/`; tests, docs, scripts, workflow source, and local files are not published.

See [architecture](docs/architecture.md), [data model](docs/data-model.md), and [privacy](docs/privacy.md).
