import test from "node:test";
import assert from "node:assert/strict";
import { filterNerisApparatusTypes, reconcileNerisApparatusSelection } from "../src/neris-filter.js";
test("searches apparatus types without losing hidden selections",()=>{assert.deepEqual(filterNerisApparatusTypes(["ENGINE_STRUCT","LADDER_TALL"],"engine"),["ENGINE_STRUCT"]);const selected=reconcileNerisApparatusSelection(new Set(["LADDER_TALL"]),["ENGINE_STRUCT"],["ENGINE_STRUCT"]);assert.deepEqual([...selected].sort(),["ENGINE_STRUCT","LADDER_TALL"]);});
