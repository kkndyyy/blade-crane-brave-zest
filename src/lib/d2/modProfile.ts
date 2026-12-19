import { colIndex, isDataRow, type TsvTable } from "./tsv.ts";
import { FIGURE_TYPES } from "./labels.ts";

export type ModProfile = "yupgoolg" | "reimagined" | "d2r";

const REIMAGINED_CODES = new Set(["oos", "ka3", "ooe", "oor", "ooi", "ooa", "ooc"]);

function cell(row: string[], index: number) {
  return (row[index] ?? "").trim().toLowerCase();
}

function miscLooksReimagined(misc: TsvTable): boolean {
  const codeI = colIndex(misc, "code");
  const nameI = colIndex(misc, "name");
  if (codeI < 0 && nameI < 0) return false;
  for (const row of misc.rows) {
    if (!isDataRow(row)) continue;
    const code = cell(row, codeI);
    const name = cell(row, nameI);
    if (REIMAGINED_CODES.has(code)) return true;
    if (name.includes("orb of corruption") || name.includes("orb of socketing") || name.includes("worldstone shard")) {
      return true;
    }
  }
  return false;
}

function treasureLooksYupgoolg(treasure: TsvTable): boolean {
  const nameI = colIndex(treasure, "Treasure Class");
  if (nameI < 0) return false;
  for (const row of treasure.rows) {
    if (!isDataRow(row)) continue;
    const name = cell(row, nameI);
    if (name.includes("hyper runes") || name.includes("doll")) return true;
  }
  return false;
}

function miscLooksYupgoolg(misc: TsvTable): boolean {
  const typeI = colIndex(misc, "type");
  if (typeI < 0) return false;
  for (const row of misc.rows) {
    if (!isDataRow(row)) continue;
    if (FIGURE_TYPES.has(cell(row, typeI))) return true;
  }
  return false;
}

/** Tell Yupgoolg, Reimagined, and plain D2R apart from modinfo plus a couple of tables. */
export function detectModProfile(input: {
  modinfo?: string;
  misc?: TsvTable;
  treasure?: TsvTable;
}): ModProfile {
  const info = (input.modinfo ?? "").toLowerCase();
  if (info.includes("reimagined")) return "reimagined";
  if (input.misc && miscLooksReimagined(input.misc)) return "reimagined";
  if (input.treasure && treasureLooksYupgoolg(input.treasure)) return "yupgoolg";
  if (input.misc && miscLooksYupgoolg(input.misc)) return "yupgoolg";
  return "d2r";
}
