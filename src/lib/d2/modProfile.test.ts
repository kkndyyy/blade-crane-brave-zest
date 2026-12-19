import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseTsv } from "./tsv.ts";
import { detectModProfile } from "./modProfile.ts";

describe("detectModProfile", () => {
  it("reads Reimagined from modinfo", () => {
    assert.equal(detectModProfile({ modinfo: '{ "name": "Reimagined" }' }), "reimagined");
  });

  it("reads Reimagined from orb rows when modinfo is missing", () => {
    const misc = parseTsv("name\tcode\nOrb of Socketing\toos\n");
    assert.equal(detectModProfile({ misc }), "reimagined");
  });

  it("reads Yupgoolg from hyper rune or figure rows", () => {
    const treasure = parseTsv("Treasure Class\nhyper Runes 17\n");
    const misc = parseTsv("name\ttype\nMini Doll\tdols\n");
    assert.equal(detectModProfile({ treasure }), "yupgoolg");
    assert.equal(detectModProfile({ misc }), "yupgoolg");
  });

  it("falls back to plain D2R", () => {
    const treasure = parseTsv("Treasure Class\nAct 1 Equip A\n");
    assert.equal(detectModProfile({ treasure }), "d2r");
  });
});
