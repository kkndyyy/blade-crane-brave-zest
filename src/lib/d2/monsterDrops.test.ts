import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cloneTreasureClass,
  countTcUsers,
  dedicatedTcName,
  findTcRow,
  isDedicatedTc,
  tcColumn,
} from "./monsterDrops.ts";
import { parseTsv } from "./tsv.ts";

describe("monster drops", () => {
  it("maps difficulty onto monstats treasure columns", () => {
    assert.equal(tcColumn("TreasureClass", "normal"), "TreasureClass");
    assert.equal(tcColumn("TreasureClassChamp", "nightmare"), "TreasureClassChamp(N)");
    assert.equal(tcColumn("TreasureClassUnique", "hell"), "TreasureClassUnique(H)");
  });

  it("clones a shared class into a dedicated name and counts users", () => {
    const monstats = parseTsv(
      "Id\tTreasureClass\tTreasureClass(H)\nfallen\tAct1H2H\tAct1H2H\ncouncil\tAct3Council\tAct3Council\n",
    );
    const treasure = parseTsv("Treasure Class\tPicks\tItem1\tProb1\t*eol\nAct1H2H\t1\tweap3\t10\t0\n");
    assert.equal(countTcUsers(monstats, "Act1H2H"), 1);
    assert.equal(isDedicatedTc("Act1H2H"), false);
    const name = dedicatedTcName("fallen", "normal", "hell");
    assert.equal(name, "MonDrop_fallen_normalH");
    const i = cloneTreasureClass(treasure, "Act1H2H", name);
    assert.equal(findTcRow(treasure, name), i);
    assert.equal(treasure.rows[i]![0], name);
    assert.equal(cloneTreasureClass(treasure, "Act1H2H", name), i);
  });
});
