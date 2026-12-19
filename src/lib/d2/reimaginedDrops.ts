import { getCell, isDataRow, setCell, type TsvTable } from "./tsv.ts";
import { scaleIntWeight, treasureItemSlots } from "./runeDrops.ts";

export type ReimaginedDropKind = "orb" | "statue" | "shard" | "herald";

const ORB_ITEMS = new Set([
  "socket orb",
  "corruption orb",
  "shadow orb",
  "renewal orb",
  "infusion orb",
  "assemblage orb",
  "conversion orb",
  "jewelry orbs",
  "gem cluster",
]);

export function reimaginedDropKind(item: string): ReimaginedDropKind | null {
  const name = item.trim().toLowerCase();
  if (!name) return null;
  if (ORB_ITEMS.has(name)) return "orb";
  if (name === "herald orbs") return "herald";
  if (name.startsWith("ancient statue")) return "statue";
  if (/^xa[1-5]$/.test(name)) return "shard";
  return null;
}

export function reimaginedDropStats(table: TsvTable): Record<ReimaginedDropKind, { slots: number; weight: number }> {
  const stats: Record<ReimaginedDropKind, { slots: number; weight: number }> = {
    orb: { slots: 0, weight: 0 },
    statue: { slots: 0, weight: 0 },
    shard: { slots: 0, weight: 0 },
    herald: { slots: 0, weight: 0 },
  };
  const slots = treasureItemSlots(table);
  for (const row of table.rows) {
    if (!isDataRow(row)) continue;
    for (const n of slots) {
      const kind = reimaginedDropKind(getCell(row, table, `Item${n}`));
      if (!kind) continue;
      const weight = Number(getCell(row, table, `Prob${n}`));
      if (!Number.isFinite(weight) || weight <= 0) continue;
      stats[kind].slots += 1;
      stats[kind].weight += weight;
    }
  }
  return stats;
}

/** Multiply the parent-TC weight of one Reimagined drop family. 2 = twice as often. */
export function scaleReimaginedDrop(table: TsvTable, kind: ReimaginedDropKind, factor: number): number {
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return 0;
  const slots = treasureItemSlots(table);
  let changed = 0;
  for (const row of table.rows) {
    if (!isDataRow(row)) continue;
    for (const n of slots) {
      if (reimaginedDropKind(getCell(row, table, `Item${n}`)) !== kind) continue;
      const raw = getCell(row, table, `Prob${n}`);
      const cur = Number(raw);
      if (!Number.isFinite(cur) || cur <= 0) continue;
      const next = scaleIntWeight(cur, factor);
      if (String(next) === raw) continue;
      setCell(row, table, `Prob${n}`, String(next));
      changed += 1;
    }
  }
  return changed;
}

export function reimaginedKindLabel(kind: ReimaginedDropKind): string {
  if (kind === "orb") return "오브·젬 클러스터";
  if (kind === "statue") return "고대 조각상";
  if (kind === "shard") return "월드스톤 샤드";
  return "헤럴드 오브";
}
