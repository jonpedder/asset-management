import test from "node:test";
import assert from "node:assert/strict";
import { NERIS_AVAILABILITY, applyNerisStationRoutes, buildNerisCandidates, candidateRankMethod, capNerisCandidates, rankByDrivingTime, snapshotIncidentOrigin, sqlIn, uniqueNerisStations, withTimeout } from "../src/neris-discovery.js";

test("builds one read-only candidate per matching unit with exact availability warning", () => {
  const stations=[{attributes:{neris_id:"S1",station_name:"One",department_neris_id:"D1"},geometry:{x:-118,y:34}}];
  const units=[{attributes:{neris_id:"U1",station_neris_id:"S1",type:"ENGINE_STRUCT",cad_designation_1:"E1"}},{attributes:{neris_id:"U2",station_neris_id:"S1",type:"LADDER_TALL"}}];
  const rows=buildNerisCandidates({stations,units,origin:{x:-118.01,y:34.01},apparatusTypes:["ENGINE_STRUCT","LADDER_TALL"],rings:[10]});
  assert.deepEqual(rows.map(row=>row.unitId),["U1","U2"]);
  assert.ok(rows.every(row=>row.availability===NERIS_AVAILABILITY));
  assert.equal(NERIS_AVAILABILITY,"Availability unverified — contact the owning agency.");
});

test("deduplicates station route solves and preserves straight-line fallback", () => {
  const rows=[{stationId:"S1",stationName:"One",cadDesignation:"E1",unitId:"U1",distanceMiles:2},{stationId:"S1",stationName:"One",cadDesignation:"E2",unitId:"U2",distanceMiles:2},{stationId:"S2",stationName:"Two",cadDesignation:"T1",unitId:"U3",distanceMiles:1}];
  assert.deepEqual(uniqueNerisStations(rows,12).map(row=>row.stationId),["S1","S2"]);
  const ranked=rankByDrivingTime(applyNerisStationRoutes(rows,[{stationId:"S1",driveTimeMinutes:8,driveDistanceMiles:5,routeGraphic:{id:"r"}}]));
  assert.deepEqual(ranked.map(row=>row.unitId),["U1","U2","U3"]);
  assert.equal(candidateRankMethod(ranked[0]),"drive-time");
  assert.equal(candidateRankMethod(ranked[2]),"straight-line fallback");
});

test("escapes NERIS SQL values",()=>assert.equal(sqlIn("type",["ENGINE_STRUCT","Chief's Vehicle"]),"type IN ('ENGINE_STRUCT','Chief''s Vehicle')"));

test("caps large candidate sets and reports truncation",()=>{
  const result=capNerisCandidates([{id:1},{id:2},{id:3}],2);
  assert.deepEqual(result.candidates.map(row=>row.id),[1,2]);
  assert.equal(result.total,3);assert.equal(result.truncated,true);assert.equal(result.limit,2);
});

test("snapshots incident origins and bounds stalled optional work",async()=>{
  const geometry={x:1,y:2,clone(){return {x:this.x,y:this.y};}};
  const snapshot=snapshotIncidentOrigin({address:" Test ",geometry});geometry.x=9;
  assert.deepEqual(snapshot,{address:"Test",geometry:{x:1,y:2}});
  await assert.rejects(withTimeout(new Promise(()=>{}),5,"timed out"),/timed out/);
});
