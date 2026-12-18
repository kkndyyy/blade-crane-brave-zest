import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { elTypeLabel, monsterDiffCol, scaleAllMonsterStats, columnsForDifficulty, MONSTER_HP_COLS, umodLabel } from "./monsterStats.ts";
import { parseTsv } from "./tsv.ts";
import { getCell } from "./tsv.ts";

describe("monsterStats", () => {
  it("maps HP columns across difficulties", () => {
    assert.equal(monsterDiffCol("minHP", ""), "minHP");
    assert.equal(monsterDiffCol("minHP", "(N)"), "MinHP(N)");
    assert.equal(monsterDiffCol("A1MinD", "(H)"), "A1MinD(H)");
    assert.equal(monsterDiffCol("ResFi", "(N)"), "ResFi(N)");
  });

  it("labels elemental types and unique mods", () => {
    assert.equal(elTypeLabel("pois"), "독");
    assert.equal(elTypeLabel("ltng"), "번개");
    assert.equal(umodLabel("18"), "18 · 엑스트라 패스트");
    assert.equal(umodLabel("0"), "");
  });

  it("scales HP, damage, and defense on every data row", () => {
    const table = parseTsv(
      [
        "Id\tminHP\tmaxHP\tMinHP(H)\tA1MinD\tA1MaxD(H)\tAC\tAC(H)\tnpc",
        "fallen\t10\t20\t40\t5\t8\t12\t30\t0",
        "charsi\t100\t100\t100\t1\t1\t50\t50\t1",
        "Expansion",
      ].join("\n"),
    );
    const result = scaleAllMonsterStats(table, { hp: 2, damage: 3, defense: 0.5 });
    assert.equal(result.monsters, 2);
    assert.equal(result.cells, 14);
    assert.equal(result.byDiff.normal, 8);
    assert.equal(result.byDiff.nightmare, 0);
    assert.equal(result.byDiff.hell, 6);
    const fallen = table.rows[0]!;
    assert.equal(getCell(fallen, table, "minHP"), "20");
    assert.equal(getCell(fallen, table, "MinHP(H)"), "80");
    assert.equal(getCell(fallen, table, "A1MinD"), "15");
    assert.equal(getCell(fallen, table, "A1MaxD(H)"), "24");
    assert.equal(getCell(fallen, table, "AC"), "6");
    assert.equal(getCell(fallen, table, "AC(H)"), "15");
    const npc = table.rows[1]!;
    assert.equal(getCell(npc, table, "minHP"), "200");
    const onlyHell = scaleAllMonsterStats(parseTsv("Id\tminHP\tMinHP(H)\nfallen\t10\t40\n"), { hp: 2, damage: 1, defense: 1 }, ["hell"]);
    assert.deepEqual(onlyHell.byDiff, { normal: 0, nightmare: 0, hell: 1 });
    assert.equal(columnsForDifficulty(MONSTER_HP_COLS, "nightmare").join(","), "MinHP(N),MaxHP(N)");
  });
});
