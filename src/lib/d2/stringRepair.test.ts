import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fillStringGaps } from "./stringRepair.ts";
import { parseTsv } from "./tsv.ts";

describe("fillStringGaps", () => {
  it("adds the MonStats keys that crash -txt, and skips retail names on a partial scan", () => {
    const monstats = parseTsv(
      [
        "Id\t*hcIdx\tNameStr\tDescStr",
        "bunny\t556\tBunny\t",
        "legendpoke1\t757\tLegendpoke1\tres_lepoke",
        "legendtalic\t768\tlegendtalic\t",
        "slamzonefast\t992\tslamzonefast\t",
        "pet\t776\tmonpet\t",
      ].join("\n"),
    );
    const repair = fillStringGaps({
      monstats,
      itemNames: [{ Key: "SetCiverb's Vestments", enUS: "ÿcACiverb's Vestments", koKR: "ÿcA시버브의 예복" }],
      monsters: [{ Key: "Legendpoke1", enUS: "Poke", koKR: "전설의 포켓몬" }],
      uniqueItems: parseTsv("index\t*ItemName\nAmuSetCiverb's Vestments\tCiverb's Vestments Amulet\n"),
      partial: true,
      maxStringId: 83400,
    });
    assert.deepEqual(repair.addedMonsters, ["res_lepoke", "legendtalic", "slamzonefast"]);
    assert.equal(repair.addedMonsters.includes("Bunny"), false);
    assert.equal(repair.addedMonsters.includes("monpet"), false);
    assert.equal(repair.addedMonsters.includes("Legendpoke1"), false);
    assert.deepEqual(repair.addedItems, ["AmuSetCiverb's Vestments"]);
    assert.equal(repair.itemNames.at(-1)?.Key, "AmuSetCiverb's Vestments");
    assert.equal(repair.itemNames.at(-1)?.koKR, "ÿcA시버브의 예복 목걸이");
    assert.equal(repair.monsters.at(-1)?.id, 83403);
    assert.equal(repair.itemNames.at(-1)?.id, 83404);
  });

  it("fills other high-index monster keys when the archive string scan is complete", () => {
    const monstats = parseTsv("Id\t*hcIdx\tNameStr\tDescStr\ncustom\t900\tcustomboss\t");
    const repair = fillStringGaps({
      monstats,
      itemNames: [],
      monsters: [],
      knownKeys: [],
      partial: false,
    });
    assert.deepEqual(repair.addedMonsters, ["customboss"]);
    assert.equal(repair.monsters[0]?.id, undefined);
  });
});
