import type { Difficulty } from "./labels.ts";
import { getCell, isDataRow, setCell, type TsvTable } from "./tsv.ts";

export const DROP_KINDS = [
  { id: "normal", label: "일반", base: "TreasureClass" },
  { id: "champ", label: "챔피언", base: "TreasureClassChamp" },
  { id: "unique", label: "유니크", base: "TreasureClassUnique" },
] as const;

export type DropKindId = (typeof DROP_KINDS)[number]["id"];

const DIFF_SUFFIX: Record<Difficulty, string> = {
  normal: "",
  nightmare: "(N)",
  hell: "(H)",
};

export function tcColumn(base: string, difficulty: Difficulty): string {
  return `${base}${DIFF_SUFFIX[difficulty]}`;
}

export function dedicatedTcName(monsterId: string, kind: DropKindId, difficulty: Difficulty): string {
  const id = monsterId.replace(/[^A-Za-z0-9]+/g, "").slice(0, 20) || "mon";
  const suf = difficulty === "nightmare" ? "N" : difficulty === "hell" ? "H" : "";
  return `MonDrop_${id}_${kind}${suf}`;
}

export function findTcRow(treasure: TsvTable, name: string): number {
  const want = name.trim().toLowerCase();
  if (!want) return -1;
  return treasure.rows.findIndex(
    (row) => isDataRow(row) && getCell(row, treasure, "Treasure Class").trim().toLowerCase() === want,
  );
}

export function allTcColumns(): string[] {
  const cols: string[] = [];
  for (const kind of DROP_KINDS) {
    for (const suf of ["", "(N)", "(H)"]) cols.push(`${kind.base}${suf}`);
  }
  return cols;
}

export function countTcUsers(monstats: TsvTable, tcName: string): number {
  const want = tcName.trim().toLowerCase();
  if (!want) return 0;
  const cols = allTcColumns();
  let n = 0;
  for (const row of monstats.rows) {
    if (!isDataRow(row)) continue;
    if (cols.some((c) => getCell(row, monstats, c).trim().toLowerCase() === want)) n += 1;
  }
  return n;
}

export function isDedicatedTc(name: string): boolean {
  return name.trim().toLowerCase().startsWith("mondrop_");
}

/** Copy an existing treasure class (or make a blank one) under a new name. Returns the row index. */
export function cloneTreasureClass(treasure: TsvTable, sourceName: string, newName: string): number {
  const existing = findTcRow(treasure, newName);
  if (existing >= 0) return existing;
  const src = findTcRow(treasure, sourceName);
  const copy = src >= 0 ? [...treasure.rows[src]!] : treasure.headers.map((h) => (h === "*eol" ? "0" : ""));
  setCell(copy, treasure, "Treasure Class", newName);
  if (!getCell(copy, treasure, "Picks").trim()) setCell(copy, treasure, "Picks", "1");
  treasure.rows.push(copy);
  return treasure.rows.length - 1;
}
