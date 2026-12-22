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

export function serializeVisualMappingPreset(entry: {
  fingerprint: string;
  label: string;
  fileName: string;
  fileType: TemplateFileType;
  periodicity: PlanPeriodicity;
  semesterBimesters?: string[];
  mapping: VisualMappingState;
}): string {
  const payload = {
    schema: 'curriculo-priorizado-template-map-v3',
    exportedAt: new Date().toISOString(),
    fingerprint: entry.fingerprint,
    label: entry.label.trim().slice(0, 80) || entry.fileName.replace(/\.(docx|xlsx)$/i, ''),
    fileName: entry.fileName,
    fileType: entry.fileType,
    periodicity: entry.periodicity,
    semesterBimesters: entry.semesterBimesters ? [...entry.semesterBimesters] : undefined,
    mapping: normalizeVisualMappingState(entry.mapping),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseVisualMappingPreset(jsonText: string): {
  label: string;
  fileType?: TemplateFileType;
  periodicity?: PlanPeriodicity;
  semesterBimesters?: string[];
  mapping: VisualMappingState;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('O arquivo JSON de mapeamento é inválido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Formato de mapeamento não reconhecido.');
  }

  const obj = parsed as Record<string, unknown>;
  const rawMapping = obj.mapping && typeof obj.mapping === 'object' ? obj.mapping : obj;
  if (!isValidMappingObject(rawMapping)) {
    throw new Error('O arquivo JSON não contém vínculos válidos de template (scalarBindings / tableBindings).');
  }

  const validModes: PlanPeriodicity[] = ['semestral', 'bimestral', 'mensal', 'quinzenal', 'semanal', 'por-aula'];
  const periodicity = validModes.includes(obj.periodicity as PlanPeriodicity)
    ? (obj.periodicity as PlanPeriodicity)
    : undefined;
  const fileType =
    obj.fileType === 'docx' || obj.fileType === 'xlsx' ? (obj.fileType as TemplateFileType) : undefined;
  const semesterBimesters = Array.isArray(obj.semesterBimesters)
    ? obj.semesterBimesters.filter((b): b is string => typeof b === 'string')
    : undefined;
  const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim().slice(0, 80) : 'Mapa Importado';

  return {
    label,
    fileType,
    periodicity,
    semesterBimesters,
    mapping: normalizeVisualMappingState(rawMapping),
  };
}
