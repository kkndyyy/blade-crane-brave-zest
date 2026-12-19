import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseTsv, getCell } from "./tsv.ts";
import { reimaginedDropStats, scaleReimaginedDrop } from "./reimaginedDrops.ts";

const HEADER = "Treasure Class\tPicks\tNoDrop\tItem1\tProb1\tItem2\tProb2";

function sample() {
  return parseTsv(
    [
      HEADER,
      "Hell TZ Generic\t1\t740\tGem Cluster\t7\tSocket Orb\t6",
      "Act 1 (H) Good Desecrated Herald\t1\t\tAncient Statue 1\t7\tHerald Orbs\t2",
      "Act 1 Terrorize Act Consumable Desecrated\t1\t3170\txa1\t5\txa2\t3",
      "Runes 17\t1\t\tr01\t3\tr02\t1",
    ].join("\n"),
  );
}

describe("scaleReimaginedDrop", () => {
  it("scales only the matching family", () => {
    const table = sample();
    assert.equal(scaleReimaginedDrop(table, "orb", 2), 2);
    assert.equal(getCell(table.rows[0]!, table, "Prob1"), "14");
    assert.equal(getCell(table.rows[0]!, table, "Prob2"), "12");
    assert.equal(getCell(table.rows[1]!, table, "Prob1"), "7");
    assert.equal(getCell(table.rows[2]!, table, "Prob1"), "5");
    assert.equal(scaleReimaginedDrop(table, "statue", 2), 1);
    assert.equal(getCell(table.rows[1]!, table, "Prob1"), "14");
    assert.equal(scaleReimaginedDrop(table, "herald", 2), 1);
    assert.equal(getCell(table.rows[1]!, table, "Prob2"), "4");
    assert.equal(scaleReimaginedDrop(table, "shard", 0.5), 2);
    assert.equal(getCell(table.rows[2]!, table, "Prob1"), "3");
    assert.equal(getCell(table.rows[2]!, table, "Prob2"), "2");
  });

  it("counts current weights", () => {
    const stats = reimaginedDropStats(sample());
    assert.equal(stats.orb.slots, 2);
    assert.equal(stats.orb.weight, 13);
    assert.equal(stats.statue.weight, 7);
    assert.equal(stats.herald.weight, 2);
    assert.equal(stats.shard.weight, 8);
  });
});
