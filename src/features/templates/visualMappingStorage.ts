import { PlanPeriodicity, TemplateFileType } from './templateTypes';
import {
  cloneVisualMapping,
  normalizeVisualMappingState,
  VisualMappingState,
} from './visualTemplateModel';

const STORAGE_KEY = 'curriculo_visual_template_mappings_v1';
const MAX_SAVED_MAPPINGS = 30;

export interface SavedVisualMapping {
  fingerprint: string;
  label: string;
  fileName: string;
  fileType: TemplateFileType;
  periodicity?: PlanPeriodicity;
  semesterBimesters?: string[];
  updatedAt: string;
  mapping: VisualMappingState;
}

function isValidMappingObject(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    Boolean(obj.scalarBindings && typeof obj.scalarBindings === 'object') &&
    Boolean(obj.tableBindings && typeof obj.tableBindings === 'object')
  );
}

export function listSavedVisualMappings(): SavedVisualMapping[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedVisualMapping =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.fingerprint === 'string' &&
              typeof item.label === 'string' &&
              (item.fileType === 'docx' || item.fileType === 'xlsx') &&
              isValidMappingObject(item.mapping)
          )
      )
      .map((item) => ({
        ...item,
        mapping: normalizeVisualMappingState(item.mapping),
      }));
  } catch {
    return [];
  }
}

export function findSavedVisualMapping(fingerprint: string): SavedVisualMapping | null {
  if (!fingerprint) return null;
  const all = listSavedVisualMappings();
  return all.find((item) => item.fingerprint === fingerprint) || null;
}

export function saveVisualMapping(entry: {
  fingerprint: string;
  label: string;
  fileName: string;
  fileType: TemplateFileType;
  periodicity?: PlanPeriodicity;
  semesterBimesters?: string[];
  mapping: VisualMappingState;
}): SavedVisualMapping {
  const cleanLabel = entry.label.trim().slice(0, 80) || entry.fileName.replace(/\.(docx|xlsx)$/i, '');
  const savedRecord: SavedVisualMapping = {
    fingerprint: entry.fingerprint,
    label: cleanLabel,
    fileName: entry.fileName,
    fileType: entry.fileType,
    periodicity: entry.periodicity,
    semesterBimesters: entry.semesterBimesters ? [...entry.semesterBimesters] : undefined,
    updatedAt: new Date().toISOString(),
    mapping: cloneVisualMapping(normalizeVisualMappingState(entry.mapping)),
  };

  const existing = listSavedVisualMappings().filter((item) => item.fingerprint !== entry.fingerprint);
  const nextList = [savedRecord, ...existing].slice(0, MAX_SAVED_MAPPINGS);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // Ignore quota errors gracefully
  }

  return savedRecord;
}

export function deleteSavedVisualMapping(fingerprint: string): SavedVisualMapping[] {
  const nextList = listSavedVisualMappings().filter((item) => item.fingerprint !== fingerprint);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // Ignore storage errors
  }
  return nextList;
}
