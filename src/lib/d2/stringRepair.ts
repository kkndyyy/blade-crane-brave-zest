import type { StringEntry } from "./strings.ts";
import { getCell, isDataRow, type TsvTable } from "./tsv.ts";

const VANILLA_HCIDX = 734;

export function indexStringTexts(texts: Iterable<string>): { keys: Set<string>; maxId: number } {
  const keys = new Set<string>();
  let maxId = 0;
  for (const raw of texts) {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("[")) continue;
    let rows: StringEntry[];
    try {
      rows = JSON.parse(trimmed) as StringEntry[];
    } catch {
      continue;
    }
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (row.Key) keys.add(row.Key.toLowerCase());
      if (typeof row.id === "number" && row.id > maxId) maxId = row.id;
    }
  }
  return { keys, maxId };
}

function hasKey(keys: Set<string>, key: string): boolean {
  return keys.has(key.toLowerCase());
}

function monsterLabel(key: string): { enUS: string; koKR: string } {
  const low = key.toLowerCase();
  if (low === "legendtalic") return { enUS: "Legend Talic", koKR: "전설의 탈릭" };
  if (low === "slamzonefast") return { enUS: "Fast Slam Zone", koKR: "고속 콰과광" };
  if (low === "res_lepoke") return { enUS: "Legend Pokemon", koKR: "전설의 포켓몬" };
  return { enUS: key, koKR: key };
}

/** Partial tables (sample) only know four string files, so only fill the custom keys that crash MonStats. */
function keepMonsterKey(key: string, hcIdx: string, partial: boolean): boolean {
  if (/^(res_|slamzone)/i.test(key) || /^legendtalic$/i.test(key)) return true;
  if (partial) return false;
  const n = Number(hcIdx);
  return Number.isFinite(n) && n >= VANILLA_HCIDX;
}

function pushEntry(rows: StringEntry[], keys: Set<string>, key: string, enUS: string, koKR: string, idRef: { next: number }) {
  if (!key || hasKey(keys, key)) return false;
  keys.add(key.toLowerCase());
  const row: StringEntry = { Key: key, enUS, koKR };
  if (idRef.next > 0) {
    row.id = idRef.next;
    idRef.next += 1;
  }
  rows.push(row);
  return true;
}

function amuletLabel(index: string, itemName: string, names: StringEntry[]): { enUS: string; koKR: string } {
  const setKey = index.startsWith("Amu") ? index.slice(3) : index;
  const hit = names.find((e) => (e.Key || "").toLowerCase() === setKey.toLowerCase());
  const fallback = itemName.replace(/\s+Amulet$/i, "").trim() || setKey.replace(/^Set/i, "").trim() || index;
  const enUS = hit?.enUS ? suffix(hit.enUS, "Amulet") : suffix(fallback, "Amulet");
  const koKR = hit?.koKR ? suffix(hit.koKR, "목걸이") : suffix(fallback, "목걸이");
  return { enUS, koKR };
}

function suffix(text: string, extra: string): string {
  const t = text.trimEnd();
  if (!t) return extra;
  if (t.endsWith(extra)) return t;
  return `${t} ${extra}`;
}

export function fillStringGaps(opts: {
  monstats?: TsvTable;
  uniqueItems?: TsvTable;
  itemNames: StringEntry[];
  monsters: StringEntry[];
  knownKeys?: Iterable<string>;
  maxStringId?: number;
  partial?: boolean;
}): { itemNames: StringEntry[]; monsters: StringEntry[]; addedItems: string[]; addedMonsters: string[] } {
  const keys = new Set<string>();
  for (const key of opts.knownKeys ?? []) keys.add(key.toLowerCase());
  for (const row of [...opts.itemNames, ...opts.monsters]) {
    if (row.Key) keys.add(row.Key.toLowerCase());
  }
  const idRef = { next: (opts.maxStringId ?? 0) > 0 ? (opts.maxStringId ?? 0) + 1 : 0 };
  const partial = opts.partial !== false;
  const itemNames = opts.itemNames.filter((e) => e.Key);
  const monsters = [...opts.monsters];
  const addedItems: string[] = [];
  const addedMonsters: string[] = [];

  const mon = opts.monstats;
  if (mon) {
    for (const row of mon.rows) {
      if (!isDataRow(row)) continue;
      const hc = getCell(row, mon, "*hcIdx");
      for (const col of ["NameStr", "DescStr"]) {
        const key = getCell(row, mon, col).trim();
        if (!key || !keepMonsterKey(key, hc, partial)) continue;
        const label = monsterLabel(key);
        if (pushEntry(monsters, keys, key, label.enUS, label.koKR, idRef)) addedMonsters.push(key);
      }
    }
  }

  const uniques = opts.uniqueItems;
  if (uniques) {
    for (const row of uniques.rows) {
      if (!isDataRow(row)) continue;
      const index = getCell(row, uniques, "index").trim();
      if (!index.startsWith("AmuSet")) continue;
      const label = amuletLabel(index, getCell(row, uniques, "*ItemName"), itemNames);
      if (pushEntry(itemNames, keys, index, label.enUS, label.koKR, idRef)) addedItems.push(index);
    }
  }

  return { itemNames, monsters, addedItems, addedMonsters };
}
