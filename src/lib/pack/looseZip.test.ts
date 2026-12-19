import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import { buildLoosePatch, isZipBytes, looseZipKey, readLooseZip } from "./looseZip.ts";

describe("looseZip", () => {
  it("keeps excel and modinfo, skips assets and bins", () => {
    const packed = zipSync({
      "Reimagined.mpq/modinfo.json": strToU8('{"name":"Reimagined"}'),
      "Reimagined.mpq/data/global/excel/treasureclassex.txt": strToU8("Treasure Class\tPicks\nSocket Orb\t1\n"),
      "Reimagined.mpq/data/global/excel/monstats.bin": strToU8("bin"),
      "Reimagined.mpq/data/hd/big.sprite": strToU8("sprite"),
      "Reimagined.mpq/data/local/lng/strings/item-names.json": strToU8("[]"),
      "Reimagined.mpq/data/local/lng/strings_launcher_clean/item-names.json": strToU8("[]"),
    });
    assert.equal(isZipBytes(packed), true);
    const read = readLooseZip(packed);
    assert.equal(read.prefix, "Reimagined.mpq/");
    assert.equal(read.binCount, 1);
    assert.match(read.texts["modinfo.json"] ?? "", /Reimagined/);
    assert.match(read.texts["data\\global\\excel\\treasureclassex.txt"] ?? "", /Socket Orb/);
    assert.equal(read.texts["data\\local\\lng\\strings\\item-names.json"], "[]");
    assert.equal(Object.keys(read.texts).length, 3);
  });

  it("writes a patch under the same prefix", () => {
    const patch = buildLoosePatch(
      [{ path: "data\\global\\excel\\misc.txt", data: strToU8("name\nOrb\n") }],
      "Reimagined.mpq/",
    );
    const read = readLooseZip(patch);
    assert.equal(read.texts["data\\global\\excel\\misc.txt"], "name\nOrb\n");
    assert.equal(looseZipKey("Reimagined.mpq/data/global/excel/base/misc.txt"), null);
  });
});
