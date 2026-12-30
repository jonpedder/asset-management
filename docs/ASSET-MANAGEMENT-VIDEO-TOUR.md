# Asset Management video-aligned guided tour

## Reference and review limits

The primary sequence reference is the SharePoint demo video **“Asset Management (Part1)”** (11:01). The review was visual at approximately 30-second intervals. The video had no captions or transcript, so the labels below describe observed screen activity rather than quoted narration.

## Observed video chapters and tour mapping

| Video reference | Observed sequence | Interactive tour mapping |
|---|---|---|
| 00:00–01:10 | External/source context and Asset Tracking and Inventory Systems reference | Welcome and demonstration safety boundary |
| ~01:30 | App workspace with inventory list and CONUS map | Navigation; inventory and map workspace |
| ~02:00 | Reports menu | Reports menu (described only; no report is generated) |
| ~02:30 | Inventory tabs and lists | Resources list |
| ~03:00 | Select list item and inspect card/popup | Selected resource detail |
| ~03:30–04:30 | Zoomed map, detail drawer, record fields, related map context | List/map/popup linkage; fields and related context |
| ~05:00–06:00 | Alternate resource/facility selections and detail views | Resource Facilities list and selected facility detail |
| ~06:30 | Filters and bulk assignment controls | Filters and bulk assignment controls |
| ~07:00 | Filtered list and map linkage | Filtered list and map linkage |
| ~07:30 | Map navigation and zoom | Map navigation; concise current-app NERIS reference follows |
| ~08:00 | Report/navigation menu | Transition to Settings & Help |
| ~08:30 | CSV file selection/import begins | Choose a CSV (explanation only; no picker is opened) |
| ~09:00 | Field mapping and preview | Field mapping and preview |
| ~09:30 | Settings & Help presentation/branding | Presentation and agency branding |
| ~10:00 | Configuration and connection fields | Configuration and connections |
| ~10:30 | Help & How-to topics | Help & How-to |
| ~10:50 | Demo & Tour section | Demo & Tour |
| ~11:00 | Return to main map | Completion and explicit Inventory map return |

## Current-app additions and boundaries

The interactive tour retains a concise, high-level NERIS step because NERIS is a current Asset Management capability, but it no longer forces separate origin, geolocation, apparatus, rings, discovery, candidate, popup, and filter-control substeps.

The tour is demonstrative and read-only. It may open app tabs and panels and select already-present or clearly invented demo records. It does **not** call feature edits, geocoding, route solving, file selection, report generation, bulk assignment Apply, settings Save, or another billable/commit operation. Those actions remain manual and operator-triggered.

Tour state is stored in browser `localStorage` only so the sequence can resume between Inventory and Settings. Targets are resolved with a bounded wait, selectors may provide fallbacks or functions, and unavailable controls produce a message instead of an empty spotlight.

## Optional spoken narration

Spoken narration is an optional enhancement and defaults to **off**. Every step retains complete visible instructions, and the narration status is separate from the live target-status message so screen-reader users can leave narration off. The nonmodal tour remains `aria-modal="false"`, does not create a focus trap, and restores focus to the launcher when practical.

The tour uses only the browser Web Speech API (`speechSynthesis` and `SpeechSynthesisUtterance`). Turning narration on, replaying a step, and previewing a voice require a click or tap. Speech is canceled before a step change, Back, Next, cross-page navigation, Exit, Finish, narration off, and page unload, so utterances do not accumulate. The app never requests microphone access, records audio, stores spoken text or audio, or sends narration to a cloud text-to-speech service.

The voice picker lists the names and languages supplied by the browser. It honors a previously selected voice when available; otherwise it prefers a same-language natural, neural, enhanced, or premium-named voice, then the browser default, then another same-language voice. Availability and quality vary by operating system, browser, installed language packs, and Teams webview. Preview voice provides the practical check and does not imply that a particular voice is installed.

Only the Asset Management narration preference, selected voice name and language, and bounded speech settings are kept in the Asset Management-specific browser storage entry. Calm defaults are rate `0.95`, pitch `1.0`, and volume `1.0`; the internal validation bounds rate and pitch to `0.7–1.3` and volume to `0–1`.

On a page-to-page resume, the enabled preference remains visible, but the app does not autoplay. Select **Replay current step** if the browser requires a fresh user gesture. If Web Speech is unavailable or blocked, the controls are disabled with an explanation and the rest of the tour continues normally. Narrow Teams panes stack narration controls, and reduced-motion behavior remains unchanged.
