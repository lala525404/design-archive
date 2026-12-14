import { createContext, useContext } from "react";
import { ASSET_TYPES, DESIGNERS, SERVICES, TOOLS, TYPE_CODES, serviceName } from "./taxonomy";

export type CatalogGroup = "departments" | "designers" | "tools" | "types";
export type CatalogEntry = { id: string; label: string; active: boolean; filter: boolean };
export type ArchiveCatalog = Record<CatalogGroup, CatalogEntry[]>;

export function createArchiveCatalog(): ArchiveCatalog {
  const entries = (ids: readonly string[], label = (id: string) => id): CatalogEntry[] =>
    ids.map(id => ({ id, label: label(id), active: true, filter: true }));
  return {
    departments: entries(SERVICES, serviceName), designers: entries(DESIGNERS),
    tools: entries(TOOLS), types: entries(ASSET_TYPES),
  };
}

const defaults = createArchiveCatalog();
export const ArchiveCatalogContext = createContext(defaults);
export const useArchiveCatalog = () => useContext(ArchiveCatalogContext);
export const catalogLabel = (catalog: ArchiveCatalog, group: CatalogGroup, id: string) =>
  catalog[group].find(entry => entry.id === id)?.label ?? (group === "departments" ? serviceName(id) : id);
export const catalogOptions = (catalog: ArchiveCatalog, group: CatalogGroup, mode: "active" | "filter", keep = "") =>
  catalog[group].filter(entry => (entry.active && entry[mode]) || (keep && entry.id === keep)).concat(
    keep && !catalog[group].some(entry => entry.id === keep)
      ? [{ id: keep, label: catalogLabel(catalog, group, keep), active: false, filter: false }] : [],
  );

export function addArchiveType(catalog: ArchiveCatalog, name: string): ArchiveCatalog | null {
  const label = name.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ()-]{0,29}$/u.test(label) || Object.hasOwn(Object.prototype, label) || Object.hasOwn(TYPE_CODES, label)) return null;
  if (catalog.types.some(entry => [entry.id, entry.label].some(value => value.toLowerCase() === label.toLowerCase()))) return null;
  return { ...catalog, types: [...catalog.types, { id: label, label, active: true, filter: true }] };
}

export function recordedBytes(value?: string) {
  const match = value?.trim().match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB|TB)$/i);
  if (!match) return null;
  const bytes = Number(match[1]) * Math.pow(1024, ["B", "KB", "MB", "GB", "TB"].indexOf(match[2].toUpperCase()));
  return Number.isSafeInteger(Math.round(bytes)) ? bytes : null;
}

export function capacityLabel(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let unit = 0;
  while (bytes >= 1024 && unit < units.length - 1) { bytes /= 1024; unit++; }
  return `${bytes.toLocaleString("ko-KR", { maximumFractionDigits: 1 })} ${units[unit]}`;
}
