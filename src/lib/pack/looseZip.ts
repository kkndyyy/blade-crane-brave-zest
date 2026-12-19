import { unzipSync, zipSync } from "fflate";

const EXCEL_MARK = "data/global/excel/";
const STRING_MARK = "data/local/lng/strings/";

export function isZipBytes(data: Uint8Array): boolean {
  return data.length >= 4 && data[0] === 0x50 && data[1] === 0x4b && (data[2] === 3 || data[2] === 5 || data[2] === 7);
}

export function looseZipKey(name: string): { key: string; prefix: string } | null {
  const norm = name.replace(/\\/g, "/").replace(/^\/+/, "");
  const low = norm.toLowerCase();
  if (low.includes("/excel/base/") || low.includes("strings_launcher_clean") || low.includes("/layouts/")) return null;
  const excelAt = low.indexOf(EXCEL_MARK);
  if (excelAt >= 0 && low.endsWith(".txt")) {
    return { key: norm.slice(excelAt).replace(/\//g, "\\"), prefix: norm.slice(0, excelAt) };
  }
  const strAt = low.indexOf(STRING_MARK);
  if (strAt >= 0 && low.endsWith(".json")) {
    return { key: norm.slice(strAt).replace(/\//g, "\\"), prefix: norm.slice(0, strAt) };
  }
  if (low === "modinfo.json" || low.endsWith("/modinfo.json")) {
    const at = low.lastIndexOf("modinfo.json");
    return { key: "modinfo.json", prefix: norm.slice(0, at) };
  }
  return null;
}

function isLiveExcelBin(name: string): boolean {
  const low = name.replace(/\\/g, "/").toLowerCase();
  return low.includes(EXCEL_MARK) && !low.includes("/excel/base/") && low.endsWith(".bin");
}

function decodeZipText(data: Uint8Array): string {
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(data);
  }
  let start = 0;
  if (data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) start = 3;
  return new TextDecoder("utf-8").decode(data.subarray(start));
}

export type LooseZipRead = {
  texts: Record<string, string>;
  prefix: string;
  binCount: number;
};

/** Pull excel, strings, and modinfo out of a folder-style mod zip. Assets stay compressed. */
export function readLooseZip(data: Uint8Array): LooseZipRead {
  let prefix = "";
  let binCount = 0;
  const unzipped = unzipSync(data, {
    filter(file) {
      if (isLiveExcelBin(file.name)) {
        binCount += 1;
        return false;
      }
      const hit = looseZipKey(file.name);
      if (!hit) return false;
      if (!prefix && hit.prefix) prefix = hit.prefix;
      return true;
    },
  });
  const texts: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(unzipped)) {
    const hit = looseZipKey(name);
    if (!hit) continue;
    if (!prefix && hit.prefix) prefix = hit.prefix;
    texts[hit.key] = decodeZipText(bytes);
  }
  return { texts, prefix, binCount };
}

/** Zip of only the edited txt/json files, using the same folder prefix the source used. */
export function buildLoosePatch(files: { path: string; data: Uint8Array }[], prefix: string): Uint8Array {
  const pre = prefix.replace(/\\/g, "/");
  const zippable: Record<string, Uint8Array> = {};
  for (const file of files) {
    const rel = file.path.replace(/\\/g, "/").replace(/^\/+/, "");
    zippable[`${pre}${rel}`] = file.data;
  }
  return zipSync(zippable);
}
