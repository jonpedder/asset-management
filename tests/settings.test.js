import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildHelpPdf } from "../src/help-pdf.js";

test("help generator returns a valid PDF 1.4 document", async () => {
  const blob = buildHelpPdf([{ title: "Purpose", blocks: [{ kind: "paragraph", text: "Read-only inventory guidance." }] }], new Date("2026-01-01T00:00:00Z"), { appName: "County Assets", colors: { accent: "#f2a900" } });
  const text = await blob.text();
  assert.equal(blob.type, "application/pdf"); assert.match(text, /^%PDF-1\.4/); assert.match(text, /%%EOF$/); assert.match(text, /County Assets/);
});

test("settings page exposes import controls, tabs, help, and PDF action", async () => {
  const html = await readFile(new URL("../settings.html", import.meta.url), "utf8");
  assert.match(html, /role="tablist"/); assert.match(html, />Settings<\/button>/); assert.match(html, />Configuration<\/button>/); assert.match(html, />Help &amp; How-to<\/button>/); assert.match(html, /id="videoTab"[^>]*>Demo &amp; Tour<\/button>/); assert.match(html, /id="startInteractiveDemo"/); assert.match(html, /Start interactive guided demo/); assert.match(html, /high-contrast cyan and white spotlight/); assert.match(html, /video-aligned tour/); assert.match(html, /high-level read-only NERIS reference/); assert.match(html, /operator-triggered operations remain manual/);
  assert.match(html, /id="demo-video-guide"/); assert.match(html, /Asset Management \(Part1\)\.mp4/); assert.match(html, /IQDxcH0YYgkqSYC_4Uo81uMMAVcIuIgwGVf-7kgk9KjLJ64/); assert.match(html, /target="_blank" rel="noopener"/);
  assert.match(html, /href="https:\/\/jonpedder\.github\.io\/resource-asset-management\/index\.html"[^>]*>Resource Request<\/a>/);
  assert.match(html, /id="settingsImportForm"/); assert.match(html, /id="settingsCsvFile"/); assert.match(html, /id="clearStagedImport"/); assert.match(html, /id="openInventoryMap"/);
  assert.match(html, /sessionStorage/); assert.match(html, /Map any headings/); assert.match(html, /id="fieldMappingRegion"/); assert.match(html, /id="mappingRows"/); assert.match(html, /id="resetAutomaticMappings"/); assert.match(html, /id="mappingPreview"/);
  assert.match(html, /Asset Type is required/); assert.match(html, /id="downloadHelpPdf"/); assert.match(html, /localStorage/); assert.match(html, /300 KB/); assert.match(html, /32-row customer draft/); assert.match(html, /1,465/);
  assert.match(html, /id="resourceIconGrid"/); assert.match(html, /Resource category icons/); assert.match(html, /no larger than 100 KB/); assert.match(html, /id="facilityIconUrl"/); assert.match(html, /id="facilityIconPreview"/);
  assert.match(html, /id="webMapItemId"/); assert.match(html, /id="webMapUrl"/); assert.match(html, /Feature service REST URL/);
  assert.match(html, /Sorting, filtering, resizing, map symbols, and editing/);
  assert.match(html, /id="help-navigation"/); assert.match(html, /Resource Request opens the companion Resource Request application/); assert.match(html, /Header navigation \(deployment-managed\)/);
  assert.match(html, /NERIS discovery, stations, popups, and printable reports/); assert.match(html, /No apparatus selected/); assert.match(html, /prominent \+ icon/); assert.match(html, /Download complete popup PDF/); assert.match(html, /landscape, print-ready report/); assert.match(html, /station-grouped equipment appendix/);
  assert.match(html, /NERIS complete popup PDF/); assert.match(html, /Existing downloaded files are static/); assert.match(html, /NERIS filters or results are hidden/); assert.match(html, /older file already on the device cannot be reformatted in place/); assert.match(html, /Reset sort order restores both lists/); assert.match(html, /Editing Information banner is collapsed by default/); assert.match(html, /row highlighted with a subtle amber glow/); assert.match(html, /return to the previous map viewpoint/); assert.match(html, /Available resources by type breakdown/); assert.match(html, /multi-line card layout/); assert.match(html, /id="help-reports"/); assert.match(html, /temporarily isolates the mapped report resources/); assert.match(html, /landscape, spreadsheet-style report/); assert.match(html, /landscape executive summary/);
  assert.match(html, /id="geocodeDialog"/); assert.match(html, /id="geocodeConfirm"/); assert.match(html, /Geocoding requires a second confirmation warning/); assert.match(html, /js\.arcgis\.com\/5\.1/);
  assert.equal((html.match(/<\/body><\/html>/g) || []).length, 1);
});

test("settings runtime inspects, maps, previews, normalizes, and stages the selected CSV", async () => {
  const source = await readFile(new URL("../src/settings.js", import.meta.url), "utf8");
  assert.match(source, /inspectCsv\(text\)/);
  assert.match(source, /mapCsvRecords\(importInspection, importMapping\)/);
  assert.match(source, /result\.records\.slice\(0, 5\)/);
  assert.match(source, /records\.map\(normalizeImportedRecord\)/);
  assert.match(source, /saveImportSession/);
  assert.match(source, /settingsCsvFile.*change.*inspectSelectedFile/);
  assert.match(source, /function renderResourceIconCards/); assert.match(source, /RESOURCE_SYMBOLS\.map/); assert.match(source, /catalog:/); assert.match(source, /file\.size > 102400/); assert.match(source, /facilityIconUrl/);
  assert.match(source, /webMapItemId/); assert.match(source, /webMapUrl/);
  assert.match(source, /function confirmGeocoding/); assert.match(source, /buildGeocodePlan\(normalized\)/); assert.match(source, /addressesToLocations/); assert.match(source, /Geocoding uses ArcGIS credits/); assert.match(source, /location\.assign\(appPageUrl\("\.\/index\.html"\)\)/);
});

test("main page has no import dialog and places a square settings cog at the far right", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /id="importButton"/); assert.doesNotMatch(html, /id="importDialog"/); assert.doesNotMatch(html, /id="csvFile"/);
  assert.match(html, /id="reportType"[\s\S]*class="operational-nav"[\s\S]*id="serviceStatus"[\s\S]*id="lastUpdated"[\s\S]*id="sessionChip"[\s\S]*id="signOutButton"[\s\S]*id="settingsLink"/); assert.match(html, /class="settings-cog"/); assert.match(html, /class="sr-only">Settings<\/span>/); assert.match(html, /class="header-powered">Powered by ArcGIS Maps SDK for JavaScript/);
  assert.doesNotMatch(html, /class="status-strip"/); assert.match(html, /class="header-data-status"/);
  assert.match(html, /Inventory map<\/a><a class="btn nav-button" href="https:\/\/jonpedder\.github\.io\/resource-asset-management\/index\.html"/); assert.match(html, /Resource Request<\/a>/); assert.match(html, /aria-label="Open Resource Request app in a new tab"/);
  assert.match(html, /id="resourceTab"[\s\S]*id="resourceCount"[\s\S]*id="facilityTab"[\s\S]*id="facilityCount"/);
  assert.match(html, /id="bulkHeading">Bulk facility assignment[\s\S]*id="resetSortOrder"[\s\S]*Reset sort order/);
  assert.match(html, /class="resource-sort-toolbar"/); assert.match(html, /class="resource-sort-toolbar facility-sort-toolbar"/); assert.match(html, /id="resourceRows"[\s\S]*colspan="2"/); assert.match(html, /id="facilityRows"[\s\S]*colspan="1"/);
  assert.match(html, /id="reportType"[\s\S]*Summary report[\s\S]*Inventory &amp; gap summary[\s\S]*Resources at a facility[\s\S]*Resources available[\s\S]*Inventory &amp; gap status/); assert.match(html, /id="reportType"[\s\S]*id="sessionChip"/); assert.match(html, /id="exportReportButton"/);
  assert.match(html, /id="detailPanel"[^>]*aria-hidden="true"/); assert.match(html, /id="detailClose"/);
});

test("main runtime loads config, consumes staged imports, and applies presentation", async () => {
  const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(app, /import \{ readImportSession, updateImportSessionRecord, updateImportSessionRecords, validateImportSessionRecordUpdates \}/); assert.match(app, /state\.stagedImport = readImportSession\(\)/); assert.match(app, /consumeStagedImport\(\)/); assert.match(app, /assignLocations\(/);
  assert.match(app, /import \{ loadConfig \}/); assert.match(app, /import \{ applyPresentation \}/); assert.match(app, /await loadConfig\("\.\/config\/app\.json"\)/); assert.match(app, /applyPresentation\(state\.config\)/);
  assert.match(app, /elements\.resourceCount\.textContent = allRecords\.length/);
  assert.match(app, /resource-card-line/); assert.match(app, /resource-card-meta/); assert.match(app, /facility-card-cell/); assert.match(app, /record\.facility \|\| record\.locationName/);
  assert.match(app, /function openDetailPanel/); assert.match(app, /function closeDetailPanel/); assert.match(app, /detailClose\.addEventListener\("click", closeDetailPanel\)/);
  assert.match(app, /function syncSelectedRows/); assert.match(app, /selected-row/); assert.match(app, /restoreListView\(\)/);
  assert.match(app, /function reportScopedResources/); assert.match(app, /filterResourceRecords\(allResourceRecords\(\), currentResourceFilters\(\)\)/); assert.doesNotMatch(app, /filteredResourceRecords/); assert.match(app, /function exportSelectedReport/); assert.match(app, /captureResourceReportMap\(report\.records\)/); assert.match(app, /buildInventoryReportPdf/); assert.match(app, /inventoryGapStatusReport/); assert.match(app, /buildGapStatusReportPdf/); assert.match(app, /inventoryGapSummaryReport/); assert.match(app, /buildGapSummaryReportPdf/);
  assert.match(app, /symbols\?\.resourceIcons/); assert.match(app, /configuredResourceIcons\(\)/); assert.match(app, /state\.config\?\.symbols\?\.facilityIconUrl/);
  assert.match(app, /resetSortOrder\.addEventListener\("click"[\s\S]*resourceSort = \{ key: null[\s\S]*facilitySort = \{ key: null/);
  assert.equal((app.match(/<details class="editing-information">/g) || []).length, 2);
  assert.match(app, /<summary>Editing Information<\/summary>/); assert.doesNotMatch(app, /<details class="editing-information" open>/);
  assert.doesNotMatch(app, /importButton|importDialog|importForm|csvFile/);
});
