import assert from "node:assert/strict";
import { cricketResult } from "../src/features/live/cricket/cricketState";
assert.equal(cricketResult({target: 101, runs: 100}, "Home", "Away"), "Match tied");
assert.equal(cricketResult({target: 101, runs: 99}, "Home", "Away"), "Away won by 1 run");
assert.equal(cricketResult({target: 101, runs: 82}, "Home", "Away"), "Away won by 18 runs");
assert.equal(cricketResult({target: 101, runs: 101}, "Home", "Away"), "Home won");
assert.equal(cricketResult({target: null, runs: 100}), "Match complete");
console.log("Cricket result regression checks passed");
