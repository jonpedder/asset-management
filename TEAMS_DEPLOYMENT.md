# Asset Management for Microsoft Teams

Asset Management runs in Teams as a personal tab and as a team channel tab, served from GitHub Pages at `https://jonpedder.github.io/asset-management/`.

## Package

`teams-app/` holds the Teams app manifest (`manifest.json`, id `788ac574-b960-4efb-bf0b-91368b9b1ce7`) and its `color.png` (192×192) and `outline.png` (32×32) icons. To package it, zip those three files with nothing else and the files at the zip root:

```powershell
Compress-Archive -Path teams-app\manifest.json, teams-app\color.png, teams-app\outline.png -DestinationPath asset-management-teams.zip -Force
```

Upload the zip in Teams (Apps → Manage your apps → Upload an app) or through the Teams admin center. Increase `version` in the manifest for each new upload.

- Personal tab: `teams-host.html`
- Channel tab configuration: `config.html` (saves a tab whose content is `teams-host.html`)
- Privacy and terms: `teams-privacy.html`, `teams-terms.html`

Channel tabs created before the host page was added still open `index.html`; remove and re-add them.

## Sign-in

`teams-host.html` signs in with the production ArcGIS OAuth client `2eURPxapfMdaZiS7` on `https://publicsafety.maps.arcgis.com` using an authorization-code PKCE handoff through `teams-oauth-start.html` and `teams-oauth-callback.html`. The redirect URI `https://jonpedder.github.io/asset-management/teams-oauth-callback.html` must stay registered on that client.

After sign-in the host keeps the ArcGIS credential in memory and embeds Inventory and Settings, passing the credential only to those same-origin pages. When `teamsSessionRecovery.enabled` is `true` in `config/app.json`, it also stores a 12-hour refresh token and the short-lived SDK credential state in `localStorage`, renews the 30-minute access token before it expires, and tries the refresh token before signing out when an expired token is found after a tab switch. While it does this the host shows "Restoring your ArcGIS session…"; "Sign in with ArcGIS" appears only if no session can be restored. Sign-out removes both stored values and revokes the refresh token. See the README for the security trade-offs.

## Deployment

Pushing to `main` runs `.github/workflows/pages.yml`, which runs `npm test` and `npm run build` and publishes `site/`. Add any new runtime page or module to the allowlist in `scripts/build.mjs`, and bump the `?v=` query on changed scripts and styles because GitHub Pages caches files for 10 minutes.

## Validation

After deployment, check sign-in, tab switching after more than 30 minutes, and sign-out in Teams on the web, Teams desktop, and a standalone browser.
