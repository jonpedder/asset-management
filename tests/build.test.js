import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findServiceLayer } from "../src/map.js";
import { teamsOAuth } from "../src/teams-oauth.js";

test("browser entry modules are syntactically valid", () => {
  for (const relative of ["../src/app.js", "../src/settings.js", "../src/map.js"]) execFileSync(process.execPath, ["--check", fileURLToPath(new URL(relative, import.meta.url))]);
});

test("runtime uses the required SDK loader and full-page OAuth redirect", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const auth = await readFile(new URL("../src/auth.js", import.meta.url), "utf8");
  const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  const map = await readFile(new URL("../src/map.js", import.meta.url), "utf8");
  const styles = await readFile(new URL("../styles/app.css", import.meta.url), "utf8");
  const config = JSON.parse(await readFile(new URL("../config/app.json", import.meta.url), "utf8"));
  assert.match(html, /<script type="module" src="https:\/\/js\.arcgis\.com\/5\.1\/"><\/script>/);
  assert.equal(config.oauth.clientId, "2eURPxapfMdaZiS7");
  assert.equal(config.oauth.mode, "redirect");
  assert.equal(config.oauth.redirectUrl, "https://jonpedder.github.io/asset-management/");
  assert.equal(config.oauth.popupCallbackUrl, "https://jonpedder.github.io/asset-management/oauth-callback.html");
  assert.match(auth, /popup:\s*!redirectMode/);
  assert.match(auth, /history\.replaceState/);
  assert.match(auth, /@arcgis\/core\/portal\/Portal\.js/);
  assert.match(auth, /getAuthenticatedUser/);
  assert.match(html, /id="sessionChip"[^>]*role="status"[^>]*hidden/);
  assert.match(html, /id="sessionUser">Not signed in<\/strong>/);
  assert.match(app, /Authenticated · \$\{username\}/);
  assert.match(app, /elements\.signInButton\.hidden = authenticated/);
  assert.match(map, /selectionReturnViewpoint = view\.viewpoint\.clone\(\)/); assert.match(map, /export async function restoreListView/); assert.match(map, /view\.goTo\(viewpoint/);
  assert.match(map, /function facilityResourceElement/); assert.match(map, /Available resources by type/); assert.match(map, /type: "custom"/);
  assert.match(map, /export async function captureResourceReportMap/); assert.match(map, /view\.takeScreenshot/); assert.match(map, /map\.remove\(reportLayer\)/);
  assert.equal(config.webMapItemId, "4cf195324bbb4c65b4defe7ae4b935bc");
  assert.equal(config.layers.resources, 0);
  assert.equal(config.layers.facilities, 1);
  assert.doesNotMatch(html, /Reported fleet benchmark/);
  assert.doesNotMatch(html, />Location validation</);
  assert.match(html, /id="bulkToggle"[^>]*aria-expanded="false"/);
  assert.match(html, /id="bulkContent"[^>]*hidden/);
  assert.ok(html.indexOf('id="bulkContent"') < html.indexOf('class="filters"'), "resource filters belong inside the collapsed bulk area");
  assert.ok(html.indexOf('class="filters"') < html.indexOf('id="bulkFacility"'), "filters appear before assignment controls");
  assert.match(html, /class="bulk-arrow"[^>]*aria-hidden="true">▶<\/span>/);
  assert.match(styles, /bulk-toggle\[aria-expanded="true"\] \.bulk-arrow\s*\{[^}]*rotate\(90deg\)/);
  assert.match(styles, /help-card summary::before\s*\{[^}]*content:\s*none/);
  assert.match(styles, /\.detail-actions\s*\{[^}]*align-items:\s*flex-start/);
  assert.match(styles, /\.detail-actions \.detail-edit-action\s*\{[^}]*margin-top:\s*0/);
  assert.match(styles, /\.sort-reset-button\s*\{[^}]*border:\s*1px solid var\(--app-accent\)[^}]*color:\s*var\(--app-accent\)/);
  assert.match(styles, /\.detail-panel\s*\{[^}]*position:\s*absolute[^}]*translateX\(100%\)/);
  assert.match(styles, /\.detail-panel\.open\s*\{[^}]*translateX\(0\)/);
  assert.match(styles, /tbody tr\.selected-row\s*\{[^}]*var\(--app-accent\)[^}]*0 0 10px/);
  assert.match(styles, /\.header-report-group\s*\{[^}]*display:\s*flex/);
  assert.match(styles, /\.resource-card-line \.status\s*\{[^}]*margin-left:\s*auto/); assert.match(styles, /\.resource-source\s*\{[^}]*margin-left:\s*auto/); assert.match(styles, /\.resource-card-meta\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(styles, /minmax\(480px,var\(--inventory-width,38%\)\)/); assert.match(styles, /\.facility-card-cell/);
  assert.match(styles, /\.kpi-strip\s*\{[^}]*min-height:\s*60px/); assert.match(styles, /\.kpi-strip strong\s*\{[^}]*font-size:\s*1rem/); assert.match(styles, /\.workspace\s*\{[^}]*height:\s*calc\(100vh - 134px\)/);
  assert.match(styles, /fonts\.googleapis\.com[^\n]*family=Inter/); assert.match(styles, /--header-height:\s*74px/); assert.match(styles, /\.brand strong\s*\{[^}]*font-size:\s*1\.05rem/); assert.match(styles, /\.tab\s*\{[^}]*min-height:\s*59px[^}]*font-size:\s*\.78rem/); assert.match(styles, /\.status::before\s*\{[^}]*width:\s*5px/);
});

test("build allowlist publishes settings and runtime modules without CSV", async () => {
  const build = await readFile(new URL("../scripts/build.mjs", import.meta.url), "utf8");
  assert.match(build, /"settings\.html"/);
  assert.match(build, /const runtimeFiles = \[/);
  assert.match(build, /"src\/import-session\.js"/);
  assert.match(build, /"src\/inventory-operations\.js"/);
  assert.match(build, /"src\/resource-symbols\.js"/);
  assert.match(build, /"src\/facility-symbols\.js"/);
  assert.match(build, /facility-management\.svg/);
  assert.match(build, /"src\/table-sort\.js"/);
  assert.match(build, /"src\/panel-resize\.js"/);
  assert.match(build, /"src\/guided-tour-narration\.js"/);
  assert.match(build, /"src\/teams-oauth\.js"/);
  assert.doesNotMatch(build, /teams-storage-diagnostic/);
  assert.doesNotMatch(build, /teams-auth-test/);
  assert.match(build, /assets\/resource-icons\/tower-broadcast\.svg/);
  assert.match(build, /FONT-AWESOME-LICENSE\.txt/);
  assert.doesNotMatch(build, /\.csv["']/i);
});

test("Teams sign-in and retry use the production flow without a test control", async () => {
  const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(app, /teamsAuthTestButton|__testTeamsAuth|Test Teams Auth/);
  assert.match(app, /await signInToTeams\(\)/);
  assert.match(app, /authenticate: signInToTeams/);
  assert.match(app, /retryButton\.textContent = "Retry previous session"/);
});

test("sign-in gates show a session-check screen before the sign-in prompt", async () => {
  const pages = await Promise.all(["../index.html", "../settings.html", "../teams-host.html"].map((path) => readFile(new URL(path, import.meta.url), "utf8")));
  for (const page of pages) {
    assert.match(page, /class="auth-gate" data-state="(checking|restoring)"/);
    assert.match(page, /class="auth-gate-checking" role="status"/);
    assert.match(page, /class="auth-gate-signin"/);
  }
  const host = await readFile(new URL("../src/teams-host.js", import.meta.url), "utf8");
  assert.match(host, /gate\.dataset\.state = restoring \? "restoring" : "signed-out"/);
  const css = await readFile(new URL("../styles/auth-gate.css", import.meta.url), "utf8");
  assert.match(css, /\[data-state="restoring"\]\) \.auth-gate-signin/);
});

test("Teams OAuth uses the production application's existing registration", async () => {
  const config = JSON.parse(await readFile(new URL("../config/app.json", import.meta.url), "utf8"));
  assert.equal(teamsOAuth.portalUrl, config.portalUrl.replace(/\/$/, ""));
  assert.equal(teamsOAuth.clientId, config.oauth.clientId);
  assert.equal(teamsOAuth.clientId, "2eURPxapfMdaZiS7");
  assert.equal(teamsOAuth.redirectUri, "https://jonpedder.github.io/asset-management/teams-oauth-callback.html");
});

test("service symbology is authoritative and only locally overridden by explicit icon choices", async () => {
  const map = await readFile(new URL("../src/map.js", import.meta.url), "utf8");
  const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(map, /hasIconChoice\(resourceIconOverride\) \|\| !hasServiceSymbology\(resourceLayer\)/);
  assert.match(map, /hasIconChoice\(facilityIconOverride\) \|\| !hasServiceSymbology\(facilityLayer\)/);
  assert.match(map, /if \(!resourceLayer\.labelingInfo\?\.length\)/);
  assert.match(map, /portalItem: \{ id: config\.featureServiceItemId/);
  assert.match(map, /export function serviceResourceSymbol/);
  assert.match(app, /serviceResourceSymbol\(record\) \|\| resourceSymbolFor/);
  assert.match(app, /serviceFacilitySymbolUrl\(\) \|\| FACILITY_SYMBOL_URL/);
});

test("inventory layers are selected by service identity, not shared layer IDs or titles", () => {
  const config = { serviceUrl: "https://example.test/inventory/FeatureServer/", featureServiceItemId: "inventory-item" };
  const neris = { type: "feature", title: "Resources", layerId: 0, url: "https://example.test/neris/FeatureServer/0", portalItem: { id: "neris-item" } };
  const resources = { type: "feature", layerId: 0, portalItem: { id: "inventory-item" } };
  const facilities = { type: "feature", url: "https://example.test/inventory/FeatureServer/1/" };
  const layers = [neris, resources, facilities];

  assert.equal(findServiceLayer(layers, config, 0), resources);
  assert.equal(findServiceLayer(layers, config, 1), facilities);
  assert.equal(findServiceLayer([neris], config, 0), undefined);
  assert.equal(findServiceLayer([{ ...neris, portalItem: { id: "inventory-item" } }], config, 0), undefined);
  assert.equal(findServiceLayer([{ type: "feature", layerId: null, portalItem: { id: "inventory-item" } }], config, 0), undefined);
});
