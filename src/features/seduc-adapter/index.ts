import { adaptSeducDocument, SEDUC_DOCUMENT_LABELS } from './documentAdapters';
import {
  createEmptyExtraction,
  extractSeducDocumentFromFile,
  extractSeducInfoFromContent,
} from './documentExtractor';
import {
  renderAdaptedDocumentToDocxBuffer,
  renderAdaptedDocumentToHtml,
  renderAdaptedDocumentToMarkdown,
  renderBundleToJson,
} from './exporters';
import { listAvailableScopeCatalog, matchScopeSequence } from './scopeSequenceMatcher';
import {
  AdaptationOverrides,
  ExtractedDocumentInfo,
  FullAdaptationBundle,
  SeducDocumentType,
  SeducDocumentTypeOption,
} from './types';

export * from './types';
export * from './documentExtractor';
export * from './scopeSequenceMatcher';
export * from './documentAdapters';
export * from './exporters';

export const ALL_SEDUC_DOCUMENT_TYPES: SeducDocumentType[] = [
  'guia-aprendizagem',
  'recomposicao',
  'guia-aprendizagem-pei',
  'pei-colaborativo',
];

export function resolveTargetDocumentTypes(
  option: SeducDocumentTypeOption,
  extraction: ExtractedDocumentInfo
): SeducDocumentType[] {
  if (option === 'todos') {
    return [...ALL_SEDUC_DOCUMENT_TYPES];
  }
  if (option === 'auto') {
    if (extraction.charCount === 0) {
      return [...ALL_SEDUC_DOCUMENT_TYPES];
    }
    return [extraction.metadata.tipoDetectado];
  }
  return [option];
}

export async function extractAndAdaptSeducDocuments(params: {
  inputFile?: string;
  rawText?: string;
  fileName?: string;
  tipo?: SeducDocumentTypeOption;
  overrides?: AdaptationOverrides;
}): Promise<FullAdaptationBundle[]> {
  let extraction: ExtractedDocumentInfo;

  if (params.inputFile) {
    extraction = await extractSeducDocumentFromFile(params.inputFile);
  } else if (typeof params.rawText === 'string' && params.rawText.trim().length > 0) {
    const paragraphs = params.rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    extraction = extractSeducInfoFromContent({
      fileName: params.fileName || 'documento-entrada.txt',
      fileType: 'txt',
      rawText: params.rawText,
      paragraphs,
      tables: [],
    });
  } else {
    extraction = createEmptyExtraction();
  }

  const overrides = params.overrides || {};
  const scopeMatch = matchScopeSequence(extraction, overrides);
  const targetTypes = resolveTargetDocumentTypes(params.tipo || 'auto', extraction);

  return targetTypes.map((docType) => ({
    extraction,
    scopeMatch,
    adaptedDocument: adaptSeducDocument(docType, extraction, scopeMatch, overrides),
  }));
}

export {
  SEDUC_DOCUMENT_LABELS,
  listAvailableScopeCatalog,
  renderAdaptedDocumentToDocxBuffer,
  renderAdaptedDocumentToHtml,
  renderAdaptedDocumentToMarkdown,
  renderBundleToJson,
};
