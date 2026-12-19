import { create } from "zustand";
import { MpqArchive, buildMpqFromFiles, companionBinNamesToOmit, encodeText, normalizeName } from "./mpq/archive";
import { parseTsv, serializeTsv, type TsvTable, colIndex, getCell, setCell, num, isDataRow } from "./d2/tsv";
import { StringTable, parseStringJson, serializeStringJson, type StringEntry } from "./d2/strings";
import { EXCEL, STRINGS, SAMPLE_FILES, tcDifficulty, isRuneTc, isFigureTc, matchesDifficulty } from "./d2/paths";
import { applySkillExtra, type ExtraId } from "./d2/skillExtras";
import { applyRelatedPetmax, findSkilldescRow, paramHint } from "./d2/skillOptions";
import { applySynergyDesc, applySynergyToSkill, type SynergyKindId, type SynergyTerm } from "./d2/skillSynergy";
import { applyMissileMirrors, enableMissileCount, isExplosionRadiusDesc, syncExplosionRadiusToMissile, type MissileMirror } from "./d2/skillMissiles";
import { applyAllNpcsSellAllPotions, applyVendorStock, type VendorTableKey } from "./d2/vendors";
import { applyAllBeltsSixteen } from "./d2/belts";
import { ensureElemSkillProperties } from "./d2/itemProps";
import { applyRuneOpmSplitDouble, applySetAmuletTransmute, emptyCubeRow } from "./d2/cubeRecipes";
import { fillStringGaps, indexStringTexts } from "./d2/stringRepair";
import { cloneTreasureClass } from "./d2/monsterDrops";
import { applyHireableIcons, matchingHirelingRows, hireSkillColumns, type HireSkillScope } from "./d2/hirelings";
import { applyRuneDropRateScale, applyRuneTcNoDrop, applyVanillaRuneNoDrop, restoreRuneDropRate } from "./d2/runeDrops";
import { applyVanillaItemRatio, applyVanillaTcQuality } from "./d2/vanillaDrops";
import { FIGURE_TYPES, RUNE_TYPES, isSlamtrapMonster, type Difficulty } from "./d2/labels";
import { MONSTER_DMG_COLS, MONSTER_HP_COLS, scaleAllMonsterStats, scaleMonsterCells, type MonsterDifficulty } from "./d2/monsterStats";
import { detectModProfile, type ModProfile } from "./d2/modProfile";
import { scaleReimaginedDrop, type ReimaginedDropKind } from "./d2/reimaginedDrops";
import { buildLoosePatch, isZipBytes, readLooseZip } from "./pack/looseZip";

export type SourceKind = "empty" | "sample" | "mpq";
export type PackageKind = "none" | "mpq" | "zip";
export type { ModProfile };

export type NavId = "drops" | "uniques" | "sets" | "runes" | "figures" | "skills" | "monsters" | "shops" | "potions" | "hirelings" | "cube" | "saves" | "files";

type Tables = Partial<{
  itemRatio: TsvTable;
  uniqueItems: TsvTable;
  setItems: TsvTable;
  treasure: TsvTable;
  misc: TsvTable;
  armor: TsvTable;
  weapons: TsvTable;
  skills: TsvTable;
  skilldesc: TsvTable;
  missiles: TsvTable;
  monstats: TsvTable;
  monprop: TsvTable;
  superuniques: TsvTable;
  cubemain: TsvTable;
  hireling: TsvTable;
  runes: TsvTable;
  itemTypes: TsvTable;
  itemstatcost: TsvTable;
  properties: TsvTable;
}>;

type EditorState = {
  source: SourceKind;
  packageKind: PackageKind;
  profile: ModProfile;
  fileName: string;
  zipPrefix: string;
  excelBinCount: number;
  archive: MpqArchive | null;
  originalTexts: Record<string, string>;
  tables: Tables;
  strings: StringTable;
  stringFiles: Record<string, StringEntry[]>;
  knownStringKeys: Set<string>;
  maxStringId: number;
  stringScanComplete: boolean;
  dirty: boolean;
  error: string | null;
  loading: boolean;
  nav: NavId;
  difficulty: Difficulty;
  search: string;
  pendingSaveFile: File | null;
  openMpq: (file: File) => Promise<void>;
  loadSample: () => Promise<void>;
  setNav: (id: NavId) => void;
  setDifficulty: (d: Difficulty) => void;
  setSearch: (q: string) => void;
  setPendingSaveFile: (file: File | null) => void;
  patchCell: (tableKey: keyof Tables, rowIndex: number, column: string, value: string) => void;
  applyQualityBoost: (diff: Difficulty, unique: number, set: number) => void;
  scaleQuality: (diff: Difficulty, uniqueFactor: number, setFactor: number, fromCurrent?: boolean) => void;
  scaleNoDrop: (kind: "rune" | "figure", diff: Difficulty, factor: number, fromCurrent?: boolean) => void;
  scaleRarity: (kind: "unique" | "set" | "rune" | "figure", factor: number, fromCurrent?: boolean) => void;
  setSlamtrapSkillsDisabled: (disabled: boolean) => void;
  setSkillExtra: (skillIndex: number, extraId: string, enabled: boolean) => void;
  setSkillDescCalc: (descKey: string, calcCol: string, value: string, syncPetmaxFromSkill?: string) => number;
  setSkillSynergy: (skillIndex: number, kind: SynergyKindId, terms: SynergyTerm[], extra?: string) => void;
  patchSkillWithMirrors: (skillIndex: number, column: string, value: string, mirrors?: MissileMirror[]) => void;
  setSkillMissileCount: (skillIndex: number, column: string, value: string, mirrors?: MissileMirror[]) => void;
  patchSkillString: (key: string, patch: { koKR?: string; enUS?: string }) => void;
  setVendorStock: (tableKey: "misc" | "armor" | "weapons", rowIndex: number, npc: string, add: boolean) => void;
  setAllNpcsSellAllPotions: (enabled: boolean) => void;
  setAllBeltsSixteen: (enabled: boolean) => void;
  setRuneOpmSplitDouble: (enabled: boolean) => void;
  setSetAmuletTransmute: (enabled: boolean) => number;
  cloneMonsterDropTc: (rowIndex: number, column: string, newName: string) => boolean;
  addCubeRecipe: () => number;
  duplicateCubeRecipe: (rowIndex: number) => number;
  setHireableSkillIcons: (enabled: boolean) => void;
  patchHirelingSkill: (rowIndex: number, column: string, value: string, scope: HireSkillScope) => void;
  copyHirelingSkills: (rowIndex: number, scope: HireSkillScope, slots?: readonly number[]) => number;
  applyVanillaD2rDrops: () => void;
  scaleRuneDropRate: (diff: Difficulty, factor: number) => number;
  scaleReimaginedDrops: (kind: ReimaginedDropKind, factor: number) => number;
  applyVanillaRuneNoDrop: () => number;
  setRuneTcNoDrop: (value: number) => number;
  resetRuneDropRate: () => number;
  scaleSkillDamage: (factor: number, classFilter: string) => void;
  scaleMonsterCombat: (rowIndex: number, kind: "hp" | "damage", factor: number) => number;
  scaleAllMonsterCombat: (
    factors: { hp: number; damage: number; defense: number },
    difficulties?: readonly MonsterDifficulty[],
  ) => { monsters: number; cells: number; byDiff: Record<MonsterDifficulty, number> };
  resetTable: (tableKey: keyof Tables) => void;
  exportMpq: () => { bytes: Uint8Array; name: string; omittedBins: number; format: "mpq" | "zip" };
  changedCount: () => number;
};

const TABLE_PATH: Record<keyof Tables, string> = {
  itemRatio: EXCEL.itemRatio,
  uniqueItems: EXCEL.uniqueItems,
  setItems: EXCEL.setItems,
  treasure: EXCEL.treasure,
  misc: EXCEL.misc,
  armor: EXCEL.armor,
  weapons: EXCEL.weapons,
  skills: EXCEL.skills,
  skilldesc: EXCEL.skillDesc,
  missiles: EXCEL.missiles,
  monstats: EXCEL.monstats,
  monprop: EXCEL.monprop,
  superuniques: EXCEL.superuniques,
  cubemain: EXCEL.cubemain,
  hireling: EXCEL.hireling,
  runes: EXCEL.runes,
  itemTypes: EXCEL.itemTypes,
  itemstatcost: EXCEL.itemstatcost,
  properties: EXCEL.properties,
};

const SKIP_EXPORT = new Set<keyof Tables>(["itemTypes", "itemstatcost"]);

function textDecoderFile(data: Uint8Array) {
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(data);
  }
  let start = 0;
  if (data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) start = 3;
  return new TextDecoder("utf-8").decode(data.subarray(start));
}

function ingestTexts(texts: Record<string, string>) {
  const tables: Tables = {};
  const pick = (path: string) => texts[path] ?? texts[path.replace(/\\/g, "/")];
  if (pick(EXCEL.itemRatio)) tables.itemRatio = parseTsv(pick(EXCEL.itemRatio)!);
  if (pick(EXCEL.uniqueItems)) tables.uniqueItems = parseTsv(pick(EXCEL.uniqueItems)!);
  if (pick(EXCEL.setItems)) tables.setItems = parseTsv(pick(EXCEL.setItems)!);
  if (pick(EXCEL.treasure)) tables.treasure = parseTsv(pick(EXCEL.treasure)!);
  if (pick(EXCEL.misc)) tables.misc = parseTsv(pick(EXCEL.misc)!);
  if (pick(EXCEL.armor)) tables.armor = parseTsv(pick(EXCEL.armor)!);
  if (pick(EXCEL.weapons)) tables.weapons = parseTsv(pick(EXCEL.weapons)!);
  if (pick(EXCEL.skills)) tables.skills = parseTsv(pick(EXCEL.skills)!);
  if (pick(EXCEL.skillDesc)) tables.skilldesc = parseTsv(pick(EXCEL.skillDesc)!);
  if (pick(EXCEL.missiles)) tables.missiles = parseTsv(pick(EXCEL.missiles)!);
  if (pick(EXCEL.monstats)) tables.monstats = parseTsv(pick(EXCEL.monstats)!);
  if (pick(EXCEL.monprop)) tables.monprop = parseTsv(pick(EXCEL.monprop)!);
  if (pick(EXCEL.superuniques)) tables.superuniques = parseTsv(pick(EXCEL.superuniques)!);
  if (pick(EXCEL.cubemain)) tables.cubemain = parseTsv(pick(EXCEL.cubemain)!);
  if (pick(EXCEL.hireling)) tables.hireling = parseTsv(pick(EXCEL.hireling)!);
  if (pick(EXCEL.runes)) tables.runes = parseTsv(pick(EXCEL.runes)!);
  if (pick(EXCEL.itemTypes)) tables.itemTypes = parseTsv(pick(EXCEL.itemTypes)!);
  if (pick(EXCEL.itemstatcost)) tables.itemstatcost = parseTsv(pick(EXCEL.itemstatcost)!);
  if (pick(EXCEL.properties)) tables.properties = parseTsv(pick(EXCEL.properties)!);

  const strings = new StringTable();
  const stringFiles: Record<string, StringEntry[]> = {};
  for (const p of [STRINGS.itemNames, STRINGS.itemRunes, STRINGS.skills, STRINGS.monsters]) {
    const raw = pick(p);
    if (!raw) continue;
    try {
      const entries = parseStringJson(raw);
      stringFiles[p] = entries;
      strings.add(entries);
    } catch {
      /* ignore malformed */
    }
  }
  return { tables, strings, stringFiles };
}

function loadEditedTexts(texts: Record<string, string>, scanned: string[]) {
  const { tables, strings, stringFiles } = ingestTexts(texts);
  const indexed = indexStringTexts(scanned.length ? scanned : Object.values(texts));
  const ready = withElemSkillProps(tables, false);
  const profile = detectModProfile({
    modinfo: texts["modinfo.json"],
    misc: ready.tables.misc,
    treasure: ready.tables.treasure,
  });
  return { tables: ready.tables, strings, stringFiles, indexed, dirty: ready.dirty, profile };
}

function stringsFromFiles(files: Record<string, StringEntry[]>): StringTable {
  const strings = new StringTable();
  for (const entries of Object.values(files)) strings.add(entries);
  return strings;
}

function cloneTable(t: TsvTable): TsvTable {
  return { headers: [...t.headers], rows: t.rows.map((r) => [...r]) };
}

function withElemSkillProps(tables: Tables, dirty: boolean): { tables: Tables; dirty: boolean } {
  const table = tables.properties;
  if (!table) return { tables, dirty };
  const next = cloneTable(table);
  if (!ensureElemSkillProperties(next)) return { tables, dirty };
  return { tables: { ...tables, properties: next }, dirty: true };
}

const PLAYER_CLASSES = new Set(["ama", "sor", "nec", "pal", "war", "bar", "dru", "ass"]);

const SKILL_DMG_COLS = [
  "MinDam", "MaxDam",
  "MinLevDam1", "MinLevDam2", "MinLevDam3", "MinLevDam4", "MinLevDam5",
  "MaxLevDam1", "MaxLevDam2", "MaxLevDam3", "MaxLevDam4", "MaxLevDam5",
  "EMin", "EMax",
  "EMinLev1", "EMinLev2", "EMinLev3", "EMinLev4", "EMinLev5",
  "EMaxLev1", "EMaxLev2", "EMaxLev3", "EMaxLev4", "EMaxLev5",
  "SrcDam",
];

const MISSILE_DMG_COLS = [
  "MinDamage", "MaxDamage",
  "MinLevDam1", "MinLevDam2", "MinLevDam3", "MinLevDam4", "MinLevDam5",
  "MaxLevDam1", "MaxLevDam2", "MaxLevDam3", "MaxLevDam4", "MaxLevDam5",
  "EMin", "EMax",
  "MinELev1", "MinELev2", "MinELev3", "MinELev4", "MinELev5",
  "MaxELev1", "MaxELev2", "MaxELev3", "MaxELev4", "MaxELev5",
  "SrcDamage",
];

const SKILL_MISSILE_COLS = [
  "srvmissile", "srvmissilea", "srvmissileb", "srvmissilec",
  "cltmissile", "cltmissilea", "cltmissileb", "cltmissilec", "cltmissiled",
];

function skillMatchesClass(charclass: string, filter: string) {
  const c = charclass.trim().toLowerCase();
  if (filter === "all") return PLAYER_CLASSES.has(c);
  if (filter === "none") return !c;
  return c === filter;
}

function scaleNumericCell(row: string[], table: TsvTable, col: string, factor: number) {
  const raw = getCell(row, table, col);
  if (!raw.trim()) return;
  const src = num(raw, 0);
  if (src <= 0) return;
  let v = Math.round(src * factor);
  v = Math.min(32767, v);
  v = factor < 1 ? Math.max(1, v) : Math.max(0, v);
  setCell(row, table, col, String(v));
}

export const useEditor = create<EditorState>((set, get) => ({
  source: "empty",
  packageKind: "none",
  profile: "d2r",
  fileName: "",
  zipPrefix: "",
  excelBinCount: 0,
  archive: null,
  originalTexts: {},
  tables: {},
  strings: new StringTable(),
  stringFiles: {},
  knownStringKeys: new Set<string>(),
  maxStringId: 0,
  stringScanComplete: false,
  dirty: false,
  error: null,
  loading: false,
  nav: "drops",
  difficulty: "hell",
  search: "",
  pendingSaveFile: null,

  setNav: (id) => set({ nav: id }),
  setDifficulty: (d) => set({ difficulty: d }),
  setSearch: (q) => set({ search: q }),
  setPendingSaveFile: (file) => set({ pendingSaveFile: file }),

  openMpq: async (file) => {
    set({ loading: true, error: null });
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (isZipBytes(bytes)) {
        const loose = readLooseZip(bytes);
        const scanned = Object.entries(loose.texts)
          .filter(([path]) => path.toLowerCase().includes("\\lng\\strings") && path.toLowerCase().endsWith(".json"))
          .map(([, text]) => text);
        const loaded = loadEditedTexts(loose.texts, scanned);
        if (!Object.keys(loaded.tables).length) {
          throw new Error(
            "ZIP에서 엑셀 테이블을 찾지 못했습니다. Reimagined.mpq 폴더(data\\global\\excel)를 묶은 파일인지 확인하세요.",
          );
        }
        set({
          source: "mpq",
          packageKind: "zip",
          profile: loaded.profile,
          fileName: file.name,
          zipPrefix: loose.prefix,
          excelBinCount: loose.binCount,
          archive: null,
          originalTexts: loose.texts,
          tables: loaded.tables,
          strings: loaded.strings,
          stringFiles: loaded.stringFiles,
          knownStringKeys: loaded.indexed.keys,
          maxStringId: loaded.indexed.maxId,
          stringScanComplete: scanned.length > 4,
          dirty: loaded.dirty,
          loading: false,
          error: null,
          nav: loaded.profile === "reimagined" && get().nav === "figures" ? "drops" : get().nav,
        });
        return;
      }
      const archive = new MpqArchive(buf);
      const texts: Record<string, string> = {};
      const wanted = [...Object.values(EXCEL), ...Object.values(STRINGS)];
      for (const path of wanted) {
        const data = archive.tryExtract(path);
        if (data) texts[path] = textDecoderFile(data);
      }
      const modinfo = archive.tryExtract("modinfo.json");
      if (modinfo) texts["modinfo.json"] = textDecoderFile(modinfo);
      const { tables, strings, stringFiles } = ingestTexts(texts);
      if (!Object.keys(tables).length) {
        throw new Error(
          "MPQ에서 엑셀 테이블을 찾지 못했습니다. 엽굵/D2R 데이터(data\\global\\excel)가 들어 있는 파일인지 확인하세요.",
        );
      }
      const scanned: string[] = [];
      let extraStringFiles = 0;
      for (const entry of archive.files) {
        const name = entry.name.replace(/\//g, "\\").toLowerCase();
        if (!name.endsWith(".json") || !name.includes("\\lng\\strings")) continue;
        try {
          scanned.push(archive.extractText(entry.name));
          if (
            !name.endsWith("\\item-names.json") &&
            !name.endsWith("\\item-runes.json") &&
            !name.endsWith("\\skills.json") &&
            !name.endsWith("\\monsters.json")
          ) {
            extraStringFiles += 1;
          }
        } catch {
          /* unreadable string table */
        }
      }
      const indexed = indexStringTexts(scanned);
      const ready = withElemSkillProps(tables, false);
      const profile = detectModProfile({
        modinfo: texts["modinfo.json"],
        misc: ready.tables.misc,
        treasure: ready.tables.treasure,
      });
      set({
        source: "mpq",
        packageKind: "mpq",
        profile,
        fileName: file.name,
        zipPrefix: "",
        excelBinCount: 0,
        archive,
        originalTexts: texts,
        tables: ready.tables,
        strings,
        stringFiles,
        knownStringKeys: indexed.keys,
        maxStringId: indexed.maxId,
        stringScanComplete: extraStringFiles > 0,
        dirty: ready.dirty,
        loading: false,
        error: null,
        nav: profile === "reimagined" && get().nav === "figures" ? "drops" : get().nav,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : "모드 파일을 열 수 없습니다",
      });
    }
  },

  loadSample: async () => {
    set({ loading: true, error: null });
    try {
      const texts: Record<string, string> = {};
      await Promise.all(
        SAMPLE_FILES.map(async ({ path, url }) => {
          const res = await fetch(url);
          if (!res.ok) return;
          texts[path] = await res.text();
        }),
      );
      const { tables, strings, stringFiles } = ingestTexts(texts);
      const indexed = indexStringTexts(Object.values(texts));
      const ready = withElemSkillProps(tables, false);
      set({
        source: "sample",
        packageKind: "none",
        profile: "yupgoolg",
        fileName: "yupgoolg131.mpq (샘플)",
        zipPrefix: "",
        excelBinCount: 0,
        archive: null,
        originalTexts: texts,
        tables: ready.tables,
        strings,
        stringFiles,
        knownStringKeys: indexed.keys,
        maxStringId: indexed.maxId,
        stringScanComplete: false,
        dirty: ready.dirty,
        loading: false,
        error: null,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : "샘플 데이터를 불러오지 못했습니다",
      });
    }
  },

  patchCell: (tableKey, rowIndex, column, value) => {
    const tables = { ...get().tables };
    const table = tables[tableKey];
    if (!table) return;
    const next = cloneTable(table);
    const row = next.rows[rowIndex];
    if (!row) return;
    setCell(row, next, column, value);
    tables[tableKey] = next;
    if (tableKey === "skills" && /^Param\d+$/i.test(column) && tables.missiles) {
      const hint = paramHint(row, next, column);
      if (isExplosionRadiusDesc(hint)) {
        const missiles = cloneTable(tables.missiles);
        syncExplosionRadiusToMissile(row, next, missiles, value);
        tables.missiles = missiles;
      }
    }
    set({ tables, dirty: true });
  },

  applyQualityBoost: (diff, unique, setVal) => {
    const table = get().tables.treasure;
    if (!table) return;
    const next = cloneTable(table);
    const nameI = colIndex(next, "Treasure Class");
    for (let i = 0; i < next.rows.length; i++) {
      const row = next.rows[i]!;
      if (!isDataRow(row)) continue;
      const name = row[nameI] ?? "";
      const d = tcDifficulty(name);
      if (d !== diff && d !== "all") continue;
      if (unique >= 0) setCell(row, next, "Unique", String(unique));
      if (setVal >= 0) setCell(row, next, "Set", String(setVal));
    }
    set({ tables: { ...get().tables, treasure: next }, dirty: true });
  },

  scaleQuality: (diff, uniqueFactor, setFactor, fromCurrent = false) => {
    const table = get().tables.treasure;
    if (!table) return;
    const orig = fromCurrent ? null : parseTsv(get().originalTexts[EXCEL.treasure] ?? serializeTsv(table));
    const next = cloneTable(table);
    const nameI = colIndex(next, "Treasure Class");
    for (let i = 0; i < next.rows.length; i++) {
      const row = next.rows[i]!;
      if (!isDataRow(row)) continue;
      const name = row[nameI] ?? "";
      if (!matchesDifficulty(name, diff)) continue;
      const origRow = orig?.rows[i];
      const scaleCol = (col: "Unique" | "Set", factor: number) => {
        const curVal = num(getCell(row, next, col), 0);
        const origVal = origRow ? num(getCell(origRow, orig!, col), 0) : 0;
        const src = fromCurrent ? curVal : (origVal > 0 ? origVal : curVal);
        if (src <= 0) return;
        let v = Math.round(src * factor);
        v = Math.min(1024, v);
        v = factor < 1 ? Math.max(1, v) : Math.max(0, v);
        setCell(row, next, col, String(v));
      };
      scaleCol("Unique", uniqueFactor);
      scaleCol("Set", setFactor);
    }
    set({ tables: { ...get().tables, treasure: next }, dirty: true });
  },

  scaleNoDrop: (kind, diff, factor, fromCurrent = false) => {
    const table = get().tables.treasure;
    if (!table) return;
    const orig = fromCurrent ? null : parseTsv(get().originalTexts[EXCEL.treasure] ?? serializeTsv(table));
    const next = cloneTable(table);
    const nameI = colIndex(next, "Treasure Class");
    for (let i = 0; i < next.rows.length; i++) {
      const row = next.rows[i]!;
      if (!isDataRow(row)) continue;
      const name = row[nameI] ?? "";
      if (!matchesDifficulty(name, diff)) continue;
      const match = kind === "rune" ? isRuneTc(name) : isFigureTc(name);
      if (!match) continue;
      const origRow = orig?.rows[i];
      const cur = num(getCell(row, next, "NoDrop"), 0);
      const base = fromCurrent ? cur : (origRow ? num(getCell(origRow, orig!, "NoDrop"), 0) : cur);
      setCell(row, next, "NoDrop", String(Math.max(0, Math.round(base * factor))));
    }
    set({ tables: { ...get().tables, treasure: next }, dirty: true });
  },

  scaleRarity: (kind, factor, fromCurrent = false) => {
    const map: Record<typeof kind, keyof Tables> = {
      unique: "uniqueItems",
      set: "setItems",
      rune: "misc",
      figure: "misc",
    };
    const key = map[kind];
    const table = get().tables[key];
    if (!table) return;
    const path = TABLE_PATH[key];
    const orig = fromCurrent ? null : parseTsv(get().originalTexts[path] ?? serializeTsv(table));
    const next = cloneTable(table);
    for (let i = 0; i < next.rows.length; i++) {
      const row = next.rows[i]!;
      if (!isDataRow(row)) continue;
      if (kind === "rune") {
        const t = getCell(row, next, "type");
        if (!RUNE_TYPES.has(t)) continue;
      }
      if (kind === "figure") {
        const t = getCell(row, next, "type");
        if (!FIGURE_TYPES.has(t)) continue;
      }
      const origRow = orig?.rows[i];
      const cur = num(getCell(row, next, "rarity"), 1);
      const base = fromCurrent ? cur : (origRow ? num(getCell(origRow, orig!, "rarity"), 1) : cur);
      const scaled = Math.max(1, Math.round(base * factor));
      setCell(row, next, "rarity", String(scaled));
    }
    set({ tables: { ...get().tables, [key]: next }, dirty: true });
  },

  setSlamtrapSkillsDisabled: (disabled) => {
    const table = get().tables.monstats;
    if (!table) return;
    const orig = parseTsv(get().originalTexts[EXCEL.monstats] ?? serializeTsv(table));
    const next = cloneTable(table);
    const skillCols = Array.from({ length: 8 }, (_, i) => ({
      skill: `Skill${i + 1}`,
      lvl: `Sk${i + 1}lvl`,
      mode: `Sk${i + 1}mode`,
    }));
    for (let i = 0; i < next.rows.length; i++) {
      const row = next.rows[i]!;
      if (!isDataRow(row)) continue;
      if (!isSlamtrapMonster(getCell(row, next, "Id"), getCell(row, next, "NameStr"))) continue;
      const origRow = orig.rows[i];
      for (const c of skillCols) {
        if (disabled) {
          setCell(row, next, c.skill, "");
          setCell(row, next, c.lvl, "");
          setCell(row, next, c.mode, "");
        } else if (origRow) {
          setCell(row, next, c.skill, getCell(origRow, orig, c.skill));
          setCell(row, next, c.lvl, getCell(origRow, orig, c.lvl));
          setCell(row, next, c.mode, getCell(origRow, orig, c.mode));
        }
      }
    }
    set({ tables: { ...get().tables, monstats: next }, dirty: true });
  },

  setSkillExtra: (skillIndex, extraId, enabled) => {
    const skills = get().tables.skills;
    if (!skills) return;
    const missiles = get().tables.missiles;
    const origSkills = parseTsv(get().originalTexts[EXCEL.skills] ?? serializeTsv(skills));
    const origMissiles = missiles
      ? parseTsv(get().originalTexts[EXCEL.missiles] ?? serializeTsv(missiles))
      : undefined;
    const nextSkills = cloneTable(skills);
    const nextMissiles = missiles ? cloneTable(missiles) : undefined;
    applySkillExtra({
      skills: nextSkills,
      missiles: nextMissiles,
      origSkills,
      origMissiles,
      skillIndex,
      extraId: extraId as ExtraId,
      enabled,
    });
    set({
      tables: {
        ...get().tables,
        skills: nextSkills,
        ...(nextMissiles ? { missiles: nextMissiles } : {}),
      },
      dirty: true,
    });
  },

  setSkillDescCalc: (descKey, calcCol, value, syncPetmaxFromSkill) => {
    const skilldesc = get().tables.skilldesc;
    if (!skilldesc) return 0;
    const found = findSkilldescRow(skilldesc, descKey);
    if (!found) return 0;
    const nextDesc = cloneTable(skilldesc);
    const row = nextDesc.rows[found.index];
    if (!row) return 0;
    setCell(row, nextDesc, calcCol, value);
    const tables = { ...get().tables, skilldesc: nextDesc };
    let synced = 0;
    if (syncPetmaxFromSkill && tables.skills) {
      const nextSkills = cloneTable(tables.skills);
      synced = applyRelatedPetmax(nextSkills, syncPetmaxFromSkill, value);
      tables.skills = nextSkills;
    }
    set({ tables, dirty: true });
    return synced;
  },

  setSkillSynergy: (skillIndex, kind, terms, extra = "") => {
    const skills = get().tables.skills;
    if (!skills) return;
    const nextSkills = cloneTable(skills);
    applySynergyToSkill(nextSkills, skillIndex, kind, terms, extra);
    const tables = { ...get().tables, skills: nextSkills };
    const skilldesc = get().tables.skilldesc;
    if (skilldesc) {
      const nextDesc = cloneTable(skilldesc);
      applySynergyDesc(nextSkills, nextDesc, skillIndex);
      tables.skilldesc = nextDesc;
    }
    set({ tables, dirty: true });
  },

  patchSkillWithMirrors: (skillIndex, column, value, mirrors = []) => {
    const skills = get().tables.skills;
    if (!skills) return;
    const next = cloneTable(skills);
    const row = next.rows[skillIndex];
    if (!row) return;
    setCell(row, next, column, value);
    applyMissileMirrors(next, mirrors, value);
    set({ tables: { ...get().tables, skills: next }, dirty: true });
  },

  setSkillMissileCount: (skillIndex, column, value, mirrors = []) => {
    const skills = get().tables.skills;
    if (!skills) return;
    const next = cloneTable(skills);
    const skilldesc = get().tables.skilldesc;
    const nextDesc = skilldesc ? cloneTable(skilldesc) : undefined;
    const origText = get().originalTexts[EXCEL.skills];
    const origSkills = origText ? parseTsv(origText) : undefined;
    const missiles = get().tables.missiles;
    const nextMissiles = missiles ? cloneTable(missiles) : undefined;
    const ok = enableMissileCount(next, skillIndex, nextDesc, origSkills, nextMissiles);
    const row = next.rows[skillIndex];
    if (!row || !ok) return;
    setCell(row, next, column, value);
    applyMissileMirrors(next, mirrors, value);
    set({
      tables: {
        ...get().tables,
        skills: next,
        ...(nextDesc ? { skilldesc: nextDesc } : {}),
        ...(nextMissiles ? { missiles: nextMissiles } : {}),
      },
      dirty: true,
    });
  },

  patchSkillString: (key, patch) => {
    const path = STRINGS.skills;
    const files = { ...get().stringFiles };
    const current = files[path] ?? [];
    let found = false;
    const next = current.map((e) => {
      if (e.Key !== key) return e;
      found = true;
      return { ...e, ...patch };
    });
    if (!found) next.push({ Key: key, enUS: patch.enUS ?? "", koKR: patch.koKR ?? "" });
    files[path] = next;
    set({ stringFiles: files, strings: stringsFromFiles(files), dirty: true });
  },

  setVendorStock: (tableKey, rowIndex, npc, add) => {
    const table = get().tables[tableKey as VendorTableKey];
    if (!table) return;
    const next = cloneTable(table);
    const row = next.rows[rowIndex];
    if (!row) return;
    applyVendorStock(row, next, npc, add, tableKey);
    set({ tables: { ...get().tables, [tableKey]: next }, dirty: true });
  },

  setAllNpcsSellAllPotions: (enabled) => {
    const table = get().tables.misc;
    if (!table) return;
    const orig = parseTsv(get().originalTexts[EXCEL.misc] ?? serializeTsv(table));
    const next = cloneTable(table);
    applyAllNpcsSellAllPotions(next, orig, enabled);
    set({ tables: { ...get().tables, misc: next }, dirty: true });
  },

  setAllBeltsSixteen: (enabled) => {
    const table = get().tables.armor;
    if (!table) return;
    const orig = parseTsv(get().originalTexts[EXCEL.armor] ?? serializeTsv(table));
    const next = cloneTable(table);
    applyAllBeltsSixteen(next, orig, enabled);
    set({ tables: { ...get().tables, armor: next }, dirty: true });
  },

  setRuneOpmSplitDouble: (enabled) => {
    const table = get().tables.cubemain;
    if (!table) return;
    const orig = parseTsv(get().originalTexts[EXCEL.cubemain] ?? serializeTsv(table));
    const next = cloneTable(table);
    applyRuneOpmSplitDouble(next, orig, enabled);
    set({ tables: { ...get().tables, cubemain: next }, dirty: true });
  },

  setSetAmuletTransmute: (enabled) => {
    const cube = get().tables.cubemain;
    if (!cube) return 0;
    const uniqueItems = get().tables.uniqueItems;
    if (enabled && !uniqueItems) return 0;
    const nextCube = cloneTable(cube);
    const nextUniques = uniqueItems ? cloneTable(uniqueItems) : undefined;
    const result = applySetAmuletTransmute(nextCube, nextUniques, enabled, get().stringFiles[STRINGS.itemNames]);
    const files = { ...get().stringFiles };
    const path = STRINGS.itemNames;
    let names = [...(files[path] ?? [])];
    let nextId = get().maxStringId;
    if (enabled) {
      for (const n of result.names) {
        const i = names.findIndex((e) => (e.Key || "").toLowerCase() === n.Key.toLowerCase());
        if (i >= 0) {
          names[i] = { ...names[i], enUS: n.enUS, koKR: n.koKR };
          continue;
        }
        const row: StringEntry = { Key: n.Key, enUS: n.enUS, koKR: n.koKR };
        if (nextId > 0) {
          nextId += 1;
          row.id = nextId;
        }
        names.push(row);
      }
    } else {
      const drop = new Set(names.filter((e) => e.Key?.startsWith("AmuSet")).map((e) => e.Key));
      names = names.filter((e) => !e.Key || !drop.has(e.Key));
    }
    files[path] = names;
    if (enabled) {
      const filled = fillStringGaps({
        monstats: get().tables.monstats,
        uniqueItems: nextUniques,
        itemNames: names,
        monsters: files[STRINGS.monsters] ?? [],
        knownKeys: get().knownStringKeys,
        maxStringId: nextId,
        partial: !get().stringScanComplete,
      });
      files[path] = filled.itemNames;
      if (files[STRINGS.monsters] || filled.addedMonsters.length) files[STRINGS.monsters] = filled.monsters;
      nextId = [...filled.itemNames, ...filled.monsters].reduce((m, e) => Math.max(m, e.id ?? 0), nextId);
    }
    set({
      tables: {
        ...get().tables,
        cubemain: nextCube,
        ...(nextUniques ? { uniqueItems: nextUniques } : {}),
      },
      stringFiles: files,
      strings: stringsFromFiles(files),
      maxStringId: nextId,
      dirty: true,
    });
    return result.recipes;
  },

  cloneMonsterDropTc: (rowIndex, column, newName) => {
    const monstats = get().tables.monstats;
    const treasure = get().tables.treasure;
    if (!monstats || !treasure) return false;
    const nextMon = cloneTable(monstats);
    const nextTc = cloneTable(treasure);
    const monRow = nextMon.rows[rowIndex];
    if (!monRow || !newName.trim()) return false;
    const source = getCell(monRow, nextMon, column);
    cloneTreasureClass(nextTc, source, newName.trim());
    setCell(monRow, nextMon, column, newName.trim());
    set({
      tables: { ...get().tables, monstats: nextMon, treasure: nextTc },
      dirty: true,
    });
    return true;
  },

  addCubeRecipe: () => {
    const table = get().tables.cubemain;
    if (!table) return -1;
    const next = cloneTable(table);
    next.rows.unshift(emptyCubeRow(next));
    set({ tables: { ...get().tables, cubemain: next }, dirty: true });
    return 0;
  },

  duplicateCubeRecipe: (rowIndex) => {
    const table = get().tables.cubemain;
    if (!table) return -1;
    const src = table.rows[rowIndex];
    if (!src) return -1;
    const next = cloneTable(table);
    const copy = [...src];
    const desc = getCell(copy, next, "description").trim();
    setCell(copy, next, "description", desc ? `${desc} (복사)` : "새 조합");
    next.rows.splice(rowIndex + 1, 0, copy);
    set({ tables: { ...get().tables, cubemain: next }, dirty: true });
    return rowIndex + 1;
  },

  setHireableSkillIcons: (enabled) => {
    const skilldesc = get().tables.skilldesc;
    const hireling = get().tables.hireling;
    if (!skilldesc || !hireling) return;
    const orig = parseTsv(get().originalTexts[EXCEL.skillDesc] ?? serializeTsv(skilldesc));
    const next = cloneTable(skilldesc);
    applyHireableIcons(next, orig, hireling, get().tables.skills, enabled);
    set({ tables: { ...get().tables, skilldesc: next }, dirty: true });
  },

  patchHirelingSkill: (rowIndex, column, value, scope) => {
    const table = get().tables.hireling;
    if (!table) return;
    const next = cloneTable(table);
    const indexes = matchingHirelingRows(next, rowIndex, scope);
    const targets = indexes.length ? indexes : [rowIndex];
    for (const i of targets) {
      const row = next.rows[i];
      if (!row) continue;
      setCell(row, next, column, value);
    }
    set({ tables: { ...get().tables, hireling: next }, dirty: true });
  },

  copyHirelingSkills: (rowIndex, scope, slots) => {
    const table = get().tables.hireling;
    if (!table) return 0;
    const next = cloneTable(table);
    const src = next.rows[rowIndex];
    if (!src || !isDataRow(src)) return 0;
    const cols = hireSkillColumns(slots);
    if (!cols.length) return 0;
    const indexes = matchingHirelingRows(next, rowIndex, scope);
    let n = 0;
    for (const i of indexes) {
      const row = next.rows[i];
      if (!row) continue;
      for (const col of cols) setCell(row, next, col, getCell(src, next, col));
      n += 1;
    }
    set({ tables: { ...get().tables, hireling: next }, dirty: true });
    return n;
  },

  applyVanillaD2rDrops: () => {
    const treasure = get().tables.treasure;
    const itemRatio = get().tables.itemRatio;
    const nextTables = { ...get().tables };
    if (itemRatio) {
      const next = cloneTable(itemRatio);
      applyVanillaItemRatio(next);
      nextTables.itemRatio = next;
    }
    if (treasure) {
      const next = cloneTable(treasure);
      applyVanillaTcQuality(next);
      nextTables.treasure = next;
    }
    set({ tables: nextTables, dirty: true });
    get().scaleRarity("unique", 1);
    get().scaleRarity("set", 1);
    get().scaleRarity("rune", 1);
    get().scaleRarity("figure", 1);
  },

  scaleRuneDropRate: (diff, factor) => {
    const table = get().tables.treasure;
    if (!table) return 0;
    const next = cloneTable(table);
    const n = applyRuneDropRateScale(next, diff, factor);
    if (n) set({ tables: { ...get().tables, treasure: next }, dirty: true });
    return n;
  },

  scaleReimaginedDrops: (kind, factor) => {
    const table = get().tables.treasure;
    if (!table) return 0;
    const next = cloneTable(table);
    const n = scaleReimaginedDrop(next, kind, factor);
    if (n) set({ tables: { ...get().tables, treasure: next }, dirty: true });
    return n;
  },

  applyVanillaRuneNoDrop: () => {
    const table = get().tables.treasure;
    if (!table) return 0;
    const next = cloneTable(table);
    const n = applyVanillaRuneNoDrop(next);
    if (n) set({ tables: { ...get().tables, treasure: next }, dirty: true });
    return n;
  },

  setRuneTcNoDrop: (value) => {
    const table = get().tables.treasure;
    if (!table) return 0;
    const next = cloneTable(table);
    const n = applyRuneTcNoDrop(next, value);
    if (n) set({ tables: { ...get().tables, treasure: next }, dirty: true });
    return n;
  },

  resetRuneDropRate: () => {
    const table = get().tables.treasure;
    if (!table) return 0;
    const origText = get().originalTexts[EXCEL.treasure];
    if (!origText) return 0;
    const next = cloneTable(table);
    const n = restoreRuneDropRate(next, parseTsv(origText));
    if (n) set({ tables: { ...get().tables, treasure: next }, dirty: true });
    return n;
  },

  scaleSkillDamage: (factor, classFilter) => {
    const skills = get().tables.skills;
    if (!skills) return;
    const nextSkills = cloneTable(skills);
    const missilesUsed = new Set<string>();
    for (const row of nextSkills.rows) {
      if (!isDataRow(row)) continue;
      if (!skillMatchesClass(getCell(row, nextSkills, "charclass"), classFilter)) continue;
      for (const col of SKILL_DMG_COLS) scaleNumericCell(row, nextSkills, col, factor);
      for (const col of SKILL_MISSILE_COLS) {
        const name = getCell(row, nextSkills, col).trim();
        if (name) missilesUsed.add(name.toLowerCase());
      }
    }
    const nextTables: Tables = { ...get().tables, skills: nextSkills };
    const missiles = get().tables.missiles;
    if (missiles && missilesUsed.size) {
      const nextMissiles = cloneTable(missiles);
      for (const row of nextMissiles.rows) {
        if (!isDataRow(row)) continue;
        const name = (getCell(row, nextMissiles, "Missile") || row[0] || "").trim().toLowerCase();
        if (!missilesUsed.has(name)) continue;
        for (const col of MISSILE_DMG_COLS) scaleNumericCell(row, nextMissiles, col, factor);
      }
      nextTables.missiles = nextMissiles;
    }
    set({ tables: nextTables, dirty: true });
  },

  scaleMonsterCombat: (rowIndex, kind, factor) => {
    const table = get().tables.monstats;
    if (!table) return 0;
    const next = cloneTable(table);
    const row = next.rows[rowIndex];
    if (!row) return 0;
    const cols = kind === "hp" ? MONSTER_HP_COLS : MONSTER_DMG_COLS;
    const n = scaleMonsterCells(row, next, cols, factor);
    if (n) set({ tables: { ...get().tables, monstats: next }, dirty: true });
    return n;
  },

  scaleAllMonsterCombat: (factors, difficulties) => {
    const table = get().tables.monstats;
    if (!table) return { monsters: 0, cells: 0, byDiff: { normal: 0, nightmare: 0, hell: 0 } };
    const next = cloneTable(table);
    const result = scaleAllMonsterStats(next, factors, difficulties);
    if (result.cells) set({ tables: { ...get().tables, monstats: next }, dirty: true });
    return result;
  },

  resetTable: (tableKey) => {
    const path = TABLE_PATH[tableKey];
    const original = get().originalTexts[path];
    if (!original) return;
    set({
      tables: { ...get().tables, [tableKey]: parseTsv(original) },
      dirty: true,
    });
  },

  exportMpq: () => {
    const { tables, originalTexts, archive, fileName, source, stringFiles, packageKind, zipPrefix, excelBinCount } = get();
    const filled = fillStringGaps({
      monstats: tables.monstats,
      uniqueItems: tables.uniqueItems,
      itemNames: stringFiles[STRINGS.itemNames] ?? [],
      monsters: stringFiles[STRINGS.monsters] ?? [],
      knownKeys: get().knownStringKeys,
      maxStringId: get().maxStringId,
      partial: !get().stringScanComplete,
    });
    const files = { ...stringFiles };
    if (stringFiles[STRINGS.itemNames] || filled.addedItems.length) files[STRINGS.itemNames] = filled.itemNames;
    if (stringFiles[STRINGS.monsters] || filled.addedMonsters.length) files[STRINGS.monsters] = filled.monsters;
    const replacements = new Map<string, Uint8Array>();
    (Object.keys(TABLE_PATH) as (keyof Tables)[]).forEach((key) => {
      if (SKIP_EXPORT.has(key)) return;
      const table = tables[key];
      if (!table) return;
      const path = TABLE_PATH[key];
      const text = serializeTsv(table);
      const orig = originalTexts[path];
      if (orig && orig.replace(/\r\n/g, "\n") === text.replace(/\r\n/g, "\n")) return;
      replacements.set(normalizeName(path), encodeText(text));
    });
    for (const [path, entries] of Object.entries(files)) {
      const text = serializeStringJson(entries);
      const orig = originalTexts[path];
      if (orig && orig.replace(/\r\n/g, "\n") === text.replace(/\r\n/g, "\n")) continue;
      replacements.set(normalizeName(path), encodeText(text));
    }
    const outName =
      source === "sample"
        ? "yupgoolg-edited.mpq"
        : /\.mpq$/i.test(fileName)
          ? fileName
          : `${fileName || "hellforge"}.mpq`;
    if (packageKind === "zip") {
      if (!replacements.size) throw new Error("바뀐 엑셀이 없습니다");
      const base = fileName.replace(/\.zip$/i, "").replace(/\.mpq$/i, "") || "reimagined";
      return {
        bytes: buildLoosePatch(
          [...replacements].map(([path, data]) => ({ path, data })),
          zipPrefix,
        ),
        name: `${base}-edited.zip`,
        omittedBins: excelBinCount,
        format: "zip" as const,
      };
    }
    if (archive) {
      const omitted = companionBinNamesToOmit(
        replacements.keys(),
        archive.files.map((f) => f.name),
      );
      return { bytes: archive.rebuild(replacements), name: outName, omittedBins: omitted.size, format: "mpq" as const };
    }
    const packed = Object.entries(originalTexts).map(([name, text]) => {
      const n = normalizeName(name);
      const edited = replacements.get(n);
      return { name: n, data: edited ?? encodeText(text) };
    });
    for (const [name, data] of replacements) {
      if (!packed.some((f) => f.name === name)) packed.push({ name, data });
    }
    return { bytes: buildMpqFromFiles(packed), name: outName, omittedBins: 0, format: "mpq" as const };
  },

  changedCount: () => {
    const { tables, originalTexts, stringFiles } = get();
    let n = 0;
    (Object.keys(TABLE_PATH) as (keyof Tables)[]).forEach((key) => {
      if (SKIP_EXPORT.has(key)) return;
      const table = tables[key];
      if (!table) return;
      const orig = originalTexts[TABLE_PATH[key]];
      if (!orig) return;
      if (serializeTsv(table).replace(/\r\n/g, "\n") !== orig.replace(/\r\n/g, "\n")) n += 1;
    });
    for (const [path, entries] of Object.entries(stringFiles)) {
      const orig = originalTexts[path];
      if (!orig) {
        n += 1;
        continue;
      }
      if (serializeStringJson(entries) !== orig.replace(/\r\n/g, "\n")) n += 1;
    }
    return n;
  },
}));
