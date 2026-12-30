import JSZip from 'jszip';
import {
  buildAllRowFieldsRecord,
  buildFilledFileName,
  detectAnyFieldFromLabel,
  detectColumnKeyFromHeader,
  detectScalarFieldFromLabel,
  getDatasetForPeriodicity,
  getRowFieldValue,
  isKnownTemplateTag,
  LOOP_TAG_NAMES,
  normalizeTagName,
  resolveLoopTagPeriodicity,
  resolveRowTagAlias,
  resolveScalarTagAlias,
  SCALAR_FIELD_LABELS,
  validateTemplateFile,
} from './templateContextBuilder';
import { detectPlanPeriodicity } from './planPeriodicityEngine';
import {
  ColumnMappingOverrides,
  DetectedHeaderField,
  DetectedTableColumn,
  DetectedTableInfo,
  PlanPeriodicity,
  TemplateAnalysisResult,
  TemplateColumnKey,
  TemplateFillOptions,
  TemplateFillResult,
  TemplatePlanContext,
  TemplateScalarKey,
} from './templateTypes';
import {
  applySmartTextInsertion,
  computeTemplateFingerprint,
  createEmptyVisualMapping,
  normalizeVisualMappingState,
  resolveColumnCellBindingValue,
  resolveScalarBindingValue,
  resolveScalarCellText,
  VisualColumnCellBinding,
  VisualDocxBlock,
  VisualDocxCell,
  VisualDocxPageLayout,
  VisualDocxRow,
  VisualDocxSection,
  VisualMappingState,
  VisualTemplateModel,
} from './visualTemplateModel';

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const MAX_ZIP_ENTRIES = 500;
const MAX_UNCOMPRESSED_XML_BYTES = 25 * 1024 * 1024;
const TAG_REGEX = /\{\{\s*([#/]?[a-zA-Z0-9_\u00C0-\u017F\s-]+?)\s*\}\}/g;

function getElementsByWordLocalName(root: Document | Element, localName: string): Element[] {
  const results: Element[] = [];
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === localName || el.nodeName === `w:${localName}` || el.nodeName === localName) {
      results.push(el);
    }
  }
  return results;
}

function getDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
  const results: Element[] = [];
  for (let i = 0; i < parent.childNodes.length; i++) {
    const node = parent.childNodes[i];
    if (node.nodeType === 1) {
      const el = node as Element;
      if (el.localName === localName || el.nodeName === `w:${localName}` || el.nodeName === localName) {
        results.push(el);
      }
    }
  }
  return results;
}

function getElementText(el: Element): string {
  const tNodes = getElementsByWordLocalName(el, 't');
  return tNodes.map((n) => n.textContent || '').join('');
}

function getStructuredParagraphText(pEl: Element): string {
  const chunks: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const local = el.localName || el.nodeName.replace(/^w:/, '');
    if (local === 't') {
      chunks.push(el.textContent || '');
      return;
    }
    if (local === 'br' || local === 'cr') {
      chunks.push('\n');
      return;
    }
    if (local === 'tab') {
      chunks.push(' ');
      return;
    }
    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i]);
    }
  };
  walk(pEl);
  return chunks
    .join('')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .trim();
}

function getStructuredCellText(cellEl: Element): string {
  const paragraphs = getDirectChildrenByLocalName(cellEl, 'p');
  if (paragraphs.length === 0) {
    return getElementText(cellEl).replace(/\s+/g, ' ').trim();
  }
  return paragraphs
    .map((p) => getStructuredParagraphText(p))
    .filter((line, idx, arr) => line.length > 0 || (arr.length === 1 && idx === 0))
    .join('\n')
    .trim();
}

/**
 * Collects block-level `<w:p>` and `<w:tbl>` elements in document order,
 * transparently traversing Word `<w:sdt><w:sdtContent>` content controls.
 */
function collectWordContainerBlocks(
  containerEl: Element
): { paragraphs: Element[]; tables: Element[]; ordered: Array<{ kind: 'p' | 'tbl'; el: Element; index: number }> } {
  const paragraphs: Element[] = [];
  const tables: Element[] = [];
  const ordered: Array<{ kind: 'p' | 'tbl'; el: Element; index: number }> = [];

  const visitChildren = (parent: Element) => {
    for (let i = 0; i < parent.childNodes.length; i++) {
      const node = parent.childNodes[i];
      if (node.nodeType !== 1) continue;
      const el = node as Element;
      const local = el.localName || el.nodeName.replace(/^w:/, '');
      if (local === 'p') {
        const index = paragraphs.length;
        paragraphs.push(el);
        ordered.push({ kind: 'p', el, index });
      } else if (local === 'tbl') {
        const index = tables.length;
        tables.push(el);
        ordered.push({ kind: 'tbl', el, index });
      } else if (local === 'sdt') {
        const sdtContents = getDirectChildrenByLocalName(el, 'sdtContent');
        sdtContents.forEach(visitChildren);
      }
    }
  };

  visitChildren(containerEl);
  return { paragraphs, tables, ordered };
}

function writeTextToParagraph(doc: Document, pEl: Element, value: string): void {
  const runs = getDirectChildrenByLocalName(pEl, 'r');
  const firstRun = runs[0] || doc.createElementNS(WORD_NS, 'w:r');
  if (!runs[0]) {
    pEl.appendChild(firstRun);
  } else {
    for (let k = 1; k < runs.length; k++) {
      pEl.removeChild(runs[k]);
    }
  }
  writeTextToRun(doc, firstRun, value);
}

function isPlaceholderValue(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  return /^[_\-.…\s/:()\[\]]+$/.test(trimmed);
}

/**
 * Word frequently splits a single `{{tag}}` across multiple `<w:r>` runs due to
 * spellcheck or cursor edits. This coalesces fragmented tags into the opening run
 * while preserving `<w:rPr>` formatting of that run.
 */
function coalesceSplitTagsInParagraph(pEl: Element): void {
  const fullText = getElementText(pEl);
  if (!fullText.includes('{{') || !fullText.includes('}}')) return;

  const runs = getDirectChildrenByLocalName(pEl, 'r');
  if (runs.length <= 1) return;

  let i = 0;
  while (i < runs.length) {
    const tNodes = getElementsByWordLocalName(runs[i], 't');
    let text = tNodes.map((n) => n.textContent || '').join('');
    const openCount = (text.match(/\{\{/g) || []).length;
    const closeCount = (text.match(/\}\}/g) || []).length;
    const endsWithSingleBrace = text.endsWith('{') && !text.endsWith('{{');

    if (openCount > closeCount || endsWithSingleBrace) {
      let combined = text;
      let j = i + 1;
      while (j < runs.length) {
        const nextText = getElementText(runs[j]);
        combined += nextText;
        runs[j].parentNode?.removeChild(runs[j]);
        runs.splice(j, 1);

        const cOpen = (combined.match(/\{\{/g) || []).length;
        const cClose = (combined.match(/\}\}/g) || []).length;
        if (cOpen > 0 && cOpen <= cClose && !combined.endsWith('{')) {
          break;
        }
      }

      if (tNodes.length > 0) {
        tNodes[0].textContent = combined;
        tNodes[0].setAttributeNS(XML_NS, 'xml:space', 'preserve');
        for (let k = 1; k < tNodes.length; k++) {
          tNodes[k].textContent = '';
        }
      }
    }
    i++;
  }
}

function writeTextToRun(doc: Document, runEl: Element, value: string): void {
  const rPr = getDirectChildrenByLocalName(runEl, 'rPr')[0] || null;
  while (runEl.firstChild) {
    runEl.removeChild(runEl.firstChild);
  }
  if (rPr) {
    runEl.appendChild(rPr);
  }

  const lines = String(value || '').split('\n');
  lines.forEach((line, idx) => {
    const tEl = doc.createElementNS(WORD_NS, 'w:t');
    tEl.setAttributeNS(XML_NS, 'xml:space', 'preserve');
    tEl.textContent = line;
    runEl.appendChild(tEl);
    if (idx < lines.length - 1) {
      const brEl = doc.createElementNS(WORD_NS, 'w:br');
      runEl.appendChild(brEl);
    }
  });
}

function writeTextToCell(doc: Document, cellEl: Element, value: string): void {
  const paragraphs = getDirectChildrenByLocalName(cellEl, 'p');
  let targetP = paragraphs[0];

  if (!targetP) {
    targetP = doc.createElementNS(WORD_NS, 'w:p');
    cellEl.appendChild(targetP);
  } else {
    // Keep only the first paragraph and preserve its formatting (`<w:pPr>`)
    for (let i = 1; i < paragraphs.length; i++) {
      cellEl.removeChild(paragraphs[i]);
    }
  }

  const existingRuns = getDirectChildrenByLocalName(targetP, 'r');
  const templateRPr = existingRuns[0] ? getDirectChildrenByLocalName(existingRuns[0], 'rPr')[0] : null;
  const pPr = getDirectChildrenByLocalName(targetP, 'pPr')[0] || null;

  while (targetP.firstChild) {
    targetP.removeChild(targetP.firstChild);
  }
  if (pPr) {
    targetP.appendChild(pPr);
  }

  const runEl = doc.createElementNS(WORD_NS, 'w:r');
  if (templateRPr) {
    runEl.appendChild(templateRPr.cloneNode(true));
  }
  writeTextToRun(doc, runEl, value);
  targetP.appendChild(runEl);
}

function extractTagsFromText(text: string): string[] {
  const found: string[] = [];
  TAG_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TAG_REGEX.exec(text)) !== null) {
    found.push(match[1].trim());
  }
  return found;
}

async function loadSafeDocxZip(buffer: ArrayBuffer, fileName: string): Promise<{ zip: JSZip; xmlPaths: string[] }> {
  validateTemplateFile(fileName, buffer.byteLength, buffer);
  const zip = await JSZip.loadAsync(buffer);
  const entryNames = Object.keys(zip.files);

  if (entryNames.length > MAX_ZIP_ENTRIES) {
    throw new Error('O arquivo DOCX possui excesso de entradas internas e foi bloqueado por segurança.');
  }

  if (!zip.files['word/document.xml']) {
    throw new Error('Arquivo DOCX inválido: estrutura principal word/document.xml não encontrada.');
  }

  const xmlPaths = entryNames.filter(
    (name) =>
      name === 'word/document.xml' ||
      /^word\/header\d*\.xml$/i.test(name) ||
      /^word\/footer\d*\.xml$/i.test(name)
  );

  let totalBytes = 0;
  for (const path of xmlPaths) {
    const content = await zip.files[path].async('string');
    totalBytes += content.length;
    if (totalBytes > MAX_UNCOMPRESSED_XML_BYTES) {
      throw new Error('O conteúdo XML do template excede o limite de segurança permitido.');
    }
  }

  return { zip, xmlPaths };
}

function parseXmlDocument(xmlString: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Não foi possível interpretar o XML interno do documento Word.');
  }
  return doc;
}

function inspectTable(tableEl: Element, tableIndex: number): DetectedTableInfo | null {
  const rows = getDirectChildrenByLocalName(tableEl, 'tr');
  if (rows.length === 0) return null;

  // 1. Check for explicit loop tags (`{{#semestres}}`, `{{#meses}}`, `{{#quinzenas}}`, `{{#semanas}}`, `{{#aulas}}`) or row-level tags
  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const rowCells = getDirectChildrenByLocalName(rows[rIdx], 'tc');
    const rowText = rowCells.map((c) => getElementText(c)).join(' ');
    const tags = extractTagsFromText(rowText);

    const explicitLoopMode =
      tags.map((t) => resolveLoopTagPeriodicity(t)).find((m): m is PlanPeriodicity => m !== null) || null;
    const rowColumnTags = tags.map((t) => resolveRowTagAlias(t)).filter((k): k is TemplateColumnKey => k !== null);

    if (explicitLoopMode || rowColumnTags.length >= 2) {
      const headerRowIndex = rIdx > 0 ? rIdx - 1 : 0;
      const headerCells = getDirectChildrenByLocalName(rows[headerRowIndex], 'tc');
      const columns: DetectedTableColumn[] = rowCells.map((cell, cIdx) => {
        const cellTags = extractTagsFromText(getElementText(cell));
        const matchedRowTag = cellTags.find((t) => resolveRowTagAlias(t) !== null);
        const headerText = (headerCells[cIdx] ? getElementText(headerCells[cIdx]) : '').trim() || `Coluna ${cIdx + 1}`;
        const suggestedKey =
          (matchedRowTag ? resolveRowTagAlias(matchedRowTag) : null) ||
          detectColumnKeyFromHeader(headerText) ||
          'ignore';

        return {
          colIndex: cIdx,
          headerText,
          suggestedKey,
          isTagColumn: Boolean(matchedRowTag),
          tagName: matchedRowTag ? `{{${matchedRowTag}}}` : undefined,
        };
      });

      const inferredLoopType: PlanPeriodicity | 'semanas' | 'aulas' = explicitLoopMode
        ? explicitLoopMode === 'por-aula'
          ? 'aulas'
          : explicitLoopMode === 'semanal'
          ? 'semanas'
          : explicitLoopMode
        : columns.some((c) => c.suggestedKey === 'quinzena')
        ? 'quinzenal'
        : columns.some((c) => c.suggestedKey === 'mes')
        ? 'mensal'
        : columns.some((c) => c.suggestedKey === 'bimestre_col')
        ? 'semestral'
        : columns.some((c) => c.suggestedKey === 'titulo' || c.suggestedKey === 'aula') &&
          !columns.some((c) => c.suggestedKey === 'periodo' || c.suggestedKey === 'estrategia')
        ? 'aulas'
        : 'semanas';

      return {
        id: `docx-table-${tableIndex}`,
        name: `Tabela ${tableIndex + 1} (com tags)`,
        tableIndex,
        headerRowIndex,
        templateRowIndex: rIdx,
        existingDataRows: Math.max(1, rows.length - rIdx),
        hasLoopTags: true,
        loopType: inferredLoopType,
        columns,
      };
    }
  }

  // 2. Auto-detect schedule/lesson table by header row column names
  const maxHeaderRowScan = Math.min(3, rows.length);
  for (let rIdx = 0; rIdx < maxHeaderRowScan; rIdx++) {
    const cells = getDirectChildrenByLocalName(rows[rIdx], 'tc');
    if (cells.length < 2) continue;

    let recognizedCount = 0;
    const columns: DetectedTableColumn[] = cells.map((cell, cIdx) => {
      const headerText = getElementText(cell).replace(/\s+/g, ' ').trim();
      const detected = detectColumnKeyFromHeader(headerText);
      if (detected) recognizedCount++;
      return {
        colIndex: cIdx,
        headerText: headerText || `Coluna ${cIdx + 1}`,
        suggestedKey: detected || 'ignore',
        isTagColumn: false,
      };
    });

    if (recognizedCount >= 2) {
      const templateRowIndex = rIdx + 1 < rows.length ? rIdx + 1 : rIdx;
      const existingDataRows = Math.max(0, rows.length - (rIdx + 1));
      return {
        id: `docx-table-${tableIndex}`,
        name: `Tabela ${tableIndex + 1} (auto-detectada)`,
        tableIndex,
        headerRowIndex: rIdx,
        templateRowIndex,
        existingDataRows,
        hasLoopTags: false,
        columns,
      };
    }
  }

  return null;
}

export async function analyzeDocxTemplate(
  buffer: ArrayBuffer,
  fileName: string
): Promise<TemplateAnalysisResult> {
  const { zip, xmlPaths } = await loadSafeDocxZip(buffer, fileName);

  const allTagsSet = new Set<string>();
  const headerFields: DetectedHeaderField[] = [];
  const seenHeaderKeys = new Set<string>();
  const tables: DetectedTableInfo[] = [];
  const warnings: string[] = [];

  for (const path of xmlPaths) {
    const xmlStr = await zip.files[path].async('string');
    const doc = parseXmlDocument(xmlStr);

    const paragraphs = getElementsByWordLocalName(doc, 'p');
    paragraphs.forEach((p) => coalesceSplitTagsInParagraph(p));

    const partTags = extractTagsFromText(getElementText(doc.documentElement));
    partTags.forEach((t) => {
      allTagsSet.add(t);
      const scalarKey = resolveScalarTagAlias(t);
      if (scalarKey && !seenHeaderKeys.has(`tag:${scalarKey}`)) {
        seenHeaderKeys.add(`tag:${scalarKey}`);
        headerFields.push({
          id: `tag-${scalarKey}-${headerFields.length}`,
          label: `{{${t}}}`,
          matchedKey: scalarKey,
          source: 'tag',
          location: path === 'word/document.xml' ? 'Corpo do documento' : 'Cabeçalho/Rodapé',
        });
      }
    });

    if (path === 'word/document.xml') {
      const tblElements = getElementsByWordLocalName(doc, 'tbl');
      const scheduleTableIndices = new Set<number>();

      tblElements.forEach((tbl, tIdx) => {
        const tableInfo = inspectTable(tbl, tIdx);
        if (tableInfo) {
          tables.push(tableInfo);
          scheduleTableIndices.add(tIdx);
        }
      });

      // Detect auto-label header fields in non-schedule tables
      tblElements.forEach((tbl, tIdx) => {
        if (scheduleTableIndices.has(tIdx)) return;
        const rows = getDirectChildrenByLocalName(tbl, 'tr');
        rows.forEach((row) => {
          const cells = getDirectChildrenByLocalName(row, 'tc');
          cells.forEach((cell, cIdx) => {
            const text = getElementText(cell).replace(/\s+/g, ' ').trim();
            if (!text || text.includes('{{')) return;

            const colonIdx = text.indexOf(':');
            const labelCandidate = colonIdx > 0 ? text.slice(0, colonIdx).trim() : text;
            const valuePart = colonIdx > 0 ? text.slice(colonIdx + 1).trim() : '';
            const matchedKey = detectScalarFieldFromLabel(labelCandidate);

            if (matchedKey && !seenHeaderKeys.has(`auto:${matchedKey}`)) {
              const nextCell = cells[cIdx + 1];
              const hasEmptyAdjacent = Boolean(
                nextCell && isPlaceholderValue(getElementText(nextCell)) && !getElementText(nextCell).includes('{{')
              );

              if (valuePart === '' && hasEmptyAdjacent) {
                seenHeaderKeys.add(`auto:${matchedKey}`);
                headerFields.push({
                  id: `auto-cell-adj-${matchedKey}-${tIdx}-${cIdx}`,
                  label: text,
                  matchedKey,
                  source: 'auto-label',
                  location: `Tabela ${tIdx + 1}`,
                });
                return;
              }

              if (colonIdx > 0 && isPlaceholderValue(valuePart)) {
                seenHeaderKeys.add(`auto:${matchedKey}`);
                headerFields.push({
                  id: `auto-cell-inline-${matchedKey}-${tIdx}-${cIdx}`,
                  label: `${labelCandidate}:`,
                  matchedKey,
                  source: 'auto-label',
                  location: `Tabela ${tIdx + 1}`,
                });
                return;
              }
            }
          });
        });
      });

      // Detect standalone paragraph labels outside tables
      const bodyEl = getElementsByWordLocalName(doc, 'body')[0];
      if (bodyEl) {
        const directParagraphs = getDirectChildrenByLocalName(bodyEl, 'p');
        directParagraphs.forEach((p, pIdx) => {
          const text = getElementText(p).replace(/\s+/g, ' ').trim();
          if (!text || text.includes('{{')) return;
          const colonIdx = text.indexOf(':');
          if (colonIdx > 0) {
            const labelPart = text.slice(0, colonIdx).trim();
            const valuePart = text.slice(colonIdx + 1).trim();
            const matchedKey = detectScalarFieldFromLabel(labelPart);
            if (matchedKey && isPlaceholderValue(valuePart) && !seenHeaderKeys.has(`auto:${matchedKey}`)) {
              seenHeaderKeys.add(`auto:${matchedKey}`);
              headerFields.push({
                id: `auto-para-${matchedKey}-${pIdx}`,
                label: `${labelPart}:`,
                matchedKey,
                source: 'auto-label',
                location: 'Parágrafo do cabeçalho',
              });
            }
          }
        });
      }
    }
  }

  const tagsFound = Array.from(allTagsSet);
  const recognizedTags = tagsFound.filter((t) => isKnownTemplateTag(t));
  const unknownTags = tagsFound.filter((t) => !isKnownTemplateTag(t));
  const hasLoopTags = tables.some((t) => t.hasLoopTags);

  if (unknownTags.length > 0) {
    warnings.push(
      `Tags não reconhecidas mantidas inalteradas: ${unknownTags.map((t) => `{{${t}}}`).join(', ')}.`
    );
  }
  if (headerFields.length === 0 && tables.length === 0) {
    warnings.push(
      'Nenhuma tag {{...}} ou tabela compatível foi detectada automaticamente. Clique nos campos da página para escolher o preenchimento ou adicione tags do Guia de Marcadores.'
    );
  }

  return {
    fileName,
    fileType: 'docx',
    fileSize: buffer.byteLength,
    tagsFound,
    recognizedTags,
    unknownTags,
    hasLoopTags,
    headerFields,
    tables,
    warnings,
  };
}

function replaceTagsInRowElement(
  doc: Document,
  rowEl: Element,
  rowData: Record<string, string>,
  scalarLookup: Record<string, string>
): number {
  let replaced = 0;
  const paragraphs = getElementsByWordLocalName(rowEl, 'p');
  paragraphs.forEach((p) => {
    coalesceSplitTagsInParagraph(p);
    const runs = getDirectChildrenByLocalName(p, 'r');
    runs.forEach((run) => {
      const currentText = getElementText(run);
      if (!currentText.includes('{{')) return;

      let touched = false;
      const nextText = currentText.replace(TAG_REGEX, (fullMatch, rawTag: string) => {
        const trimmed = rawTag.trim();
        const lower = trimmed.toLowerCase();
        if (LOOP_TAG_NAMES.has(lower)) {
          touched = true;
          return '';
        }

        const rowColKey = resolveRowTagAlias(trimmed);
        if (rowColKey && Object.prototype.hasOwnProperty.call(rowData, rowColKey)) {
          touched = true;
          replaced++;
          return rowData[rowColKey];
        }

        const normTag = normalizeTagName(trimmed);
        if (Object.prototype.hasOwnProperty.call(scalarLookup, normTag)) {
          touched = true;
          replaced++;
          return scalarLookup[normTag];
        }

        return fullMatch;
      });

      if (touched) {
        writeTextToRun(doc, run, nextText);
      }
    });
  });
  return replaced;
}

export async function fillDocxTemplate(
  buffer: ArrayBuffer,
  fileName: string,
  context: TemplatePlanContext,
  options: TemplateFillOptions,
  columnOverrides: ColumnMappingOverrides = {},
  visualMapping?: VisualMappingState
): Promise<TemplateFillResult> {
  const { zip, xmlPaths } = await loadSafeDocxZip(buffer, fileName);
  const serializer = new XMLSerializer();
  const normalizedVisualMapping = visualMapping ? normalizeVisualMappingState(visualMapping) : undefined;

  const headerPaths = xmlPaths.filter((p) => /^word\/header\d*\.xml$/i.test(p)).sort();
  const footerPaths = xmlPaths.filter((p) => /^word\/footer\d*\.xml$/i.test(p)).sort();

  let tagsReplaced = 0;
  let headerFieldsFilled = 0;
  let tablesFilled = 0;
  let rowsInserted = 0;

  const applyScalarAndTextOverridesToContainer = (
    doc: Document,
    containerEl: Element | undefined,
    pPrefix: string,
    tblPrefix: string
  ) => {
    if (!normalizedVisualMapping || !containerEl) return;
    const { paragraphs: directParagraphs, tables: tblElements } = collectWordContainerBlocks(containerEl);
    const overrides = normalizedVisualMapping.textOverrides || {};
    const touchedAddresses = new Set<string>([
      ...Object.keys(overrides).filter((a) => a.startsWith(pPrefix) || a.startsWith(tblPrefix)),
      ...Object.keys(normalizedVisualMapping.scalarBindings).filter(
        (a) => a.startsWith(pPrefix) || a.startsWith(tblPrefix)
      ),
    ]);

    touchedAddresses.forEach((address) => {
      const hasOverride = Object.prototype.hasOwnProperty.call(overrides, address);
      const overrideText = hasOverride ? overrides[address] : undefined;
      const binding = normalizedVisualMapping.scalarBindings[address];
      const scalarValue = binding ? resolveScalarBindingValue(binding, context) : '';

      if (!hasOverride && !scalarValue) return;

      if (address.startsWith(pPrefix)) {
        const pIdx = parseInt(address.slice(pPrefix.length), 10);
        const pEl = Number.isFinite(pIdx) ? directParagraphs[pIdx] : undefined;
        if (pEl) {
          const baseText = hasOverride ? (overrideText ?? '') : getStructuredParagraphText(pEl);
          const nextText =
            binding && scalarValue
              ? resolveScalarCellText(baseText, binding, context)
              : baseText;
          writeTextToParagraph(doc, pEl, nextText);
          headerFieldsFilled++;
        }
        return;
      }

      if (address.startsWith(tblPrefix)) {
        const rest = address.slice(tblPrefix.length);
        const cellMatch = rest.match(/^(\d+):r:(\d+):c:(\d+)$/);
        if (cellMatch) {
          const tIdx = parseInt(cellMatch[1], 10);
          const rIdx = parseInt(cellMatch[2], 10);
          const cIdx = parseInt(cellMatch[3], 10);
          const tbl = tblElements[tIdx];
          if (!tbl) return;
          const row = getDirectChildrenByLocalName(tbl, 'tr')[rIdx];
          if (!row) return;
          const cell = getDirectChildrenByLocalName(row, 'tc')[cIdx];
          if (!cell) return;
          const baseText = hasOverride ? (overrideText ?? '') : getStructuredCellText(cell);
          const nextText =
            binding && scalarValue
              ? resolveScalarCellText(baseText, binding, context)
              : baseText;
          writeTextToCell(doc, cell, nextText);
          headerFieldsFilled++;
        }
      }
    });
  };

  const applyTableBindingsToContainer = (
    doc: Document,
    containerEl: Element | undefined,
    tableIdPrefix: string,
    trackScheduleSet?: Set<number>
  ) => {
    if (!normalizedVisualMapping || !containerEl) return;
    const { tables: tblElements } = collectWordContainerBlocks(containerEl);

    Object.entries(normalizedVisualMapping.tableBindings).forEach(([tableId, tb]) => {
      if (!tableId.startsWith(tableIdPrefix)) return;
      const suffix = tableId.slice(tableIdPrefix.length);
      if (!/^\d+$/.test(suffix)) return;
      const tIdx = parseInt(suffix, 10);
      const tbl = tblElements[tIdx];
      if (!tbl) return;

      const activeCols = Object.entries(tb.columnBindings)
        .map(([colStr, colBinding]) => ({ colIndex: parseInt(colStr, 10), colBinding }))
        .filter((entry) => entry.colBinding.keys.some((k) => k !== 'ignore'));
      if (activeCols.length === 0) return;

      trackScheduleSet?.add(tIdx);
      const rows = getDirectChildrenByLocalName(tbl, 'tr');
      const dataset = getDatasetForPeriodicity(context, tb.rowMode);
      if (dataset.length === 0 || rows.length === 0) return;

      const clampedTplIdx = Math.min(Math.max(0, tb.templateRowIndex), rows.length - 1);
      const templateRow = rows[clampedTplIdx];
      if (!templateRow) return;

      // Collect reusable blank rows directly after template row (if any)
      const reusableRows: Element[] = [templateRow];
      for (let r = clampedTplIdx + 1; r < rows.length; r++) {
        const text = getDirectChildrenByLocalName(rows[r], 'tc')
          .map((c) => getElementText(c))
          .join('');
        if (isPlaceholderValue(text)) {
          reusableRows.push(rows[r]);
        } else {
          break;
        }
      }

      const templateCloneBase = templateRow.cloneNode(true) as Element;
      const lastReusable = reusableRows[reusableRows.length - 1];
      const insertBeforeNode = lastReusable.nextSibling;

      dataset.forEach((item, idx) => {
        let targetRow: Element;
        if (idx < reusableRows.length) {
          targetRow = reusableRows[idx];
        } else {
          targetRow = templateCloneBase.cloneNode(true) as Element;
          tbl.insertBefore(targetRow, insertBeforeNode);
        }

        const cells = getDirectChildrenByLocalName(targetRow, 'tc');
        activeCols.forEach(({ colIndex, colBinding }) => {
          if (cells[colIndex]) {
            writeTextToCell(doc, cells[colIndex], resolveColumnCellBindingValue(colBinding, item));
          }
        });
        rowsInserted++;
      });

      if (tb.trimTrailingBlankRows && reusableRows.length > dataset.length) {
        for (let extra = dataset.length; extra < reusableRows.length; extra++) {
          reusableRows[extra].parentNode?.removeChild(reusableRows[extra]);
        }
      }

      tablesFilled++;
    });
  };

  for (const path of xmlPaths) {
    const xmlStr = await zip.files[path].async('string');
    const doc = parseXmlDocument(xmlStr);

    // 1. Coalesce fragmented tags across all paragraphs
    const allParagraphs = getElementsByWordLocalName(doc, 'p');
    allParagraphs.forEach((p) => coalesceSplitTagsInParagraph(p));

    // 1B. Apply visual scalar bindings, direct text overrides & repeating tables to Word Headers & Footers
    if (normalizedVisualMapping && path !== 'word/document.xml') {
      const hIdx = headerPaths.indexOf(path);
      if (hIdx >= 0) {
        applyScalarAndTextOverridesToContainer(
          doc,
          doc.documentElement,
          `docx:hdr:${hIdx}:p:`,
          `docx:hdr:${hIdx}:tbl:`
        );
        applyTableBindingsToContainer(doc, doc.documentElement, `docx-hdr-${hIdx}-table-`);
      }
      const fIdx = footerPaths.indexOf(path);
      if (fIdx >= 0) {
        applyScalarAndTextOverridesToContainer(
          doc,
          doc.documentElement,
          `docx:ftr:${fIdx}:p:`,
          `docx:ftr:${fIdx}:tbl:`
        );
        applyTableBindingsToContainer(doc, doc.documentElement, `docx-ftr-${fIdx}-table-`);
      }
    }

    // 2. Process document body tables & scalar bindings
    const scheduleTableIndices = new Set<number>();
    if (path === 'word/document.xml') {
      const tblElements = getElementsByWordLocalName(doc, 'tbl');
      const bodyEl = getElementsByWordLocalName(doc, 'body')[0];
      const directParagraphs = bodyEl ? getDirectChildrenByLocalName(bodyEl, 'p') : [];

      if (normalizedVisualMapping) {
        // 2A. Visual-coordinate mode: apply explicit multi-tag scalar bindings & direct text edits BEFORE cloning repeating table rows
        applyScalarAndTextOverridesToContainer(doc, bodyEl, 'docx:p:', 'docx:tbl:');

        // 2B. Apply explicit visual table repeating row bindings across all 6 periodicities
        applyTableBindingsToContainer(doc, bodyEl, 'docx-table-', scheduleTableIndices);
      } else {
      tblElements.forEach((tbl, tIdx) => {
        const tableInfo = inspectTable(tbl, tIdx);
        if (!tableInfo) return;
        scheduleTableIndices.add(tIdx);

        const rows = getDirectChildrenByLocalName(tbl, 'tr');
        const resolvedPeriodicity: PlanPeriodicity =
          tableInfo.hasLoopTags && tableInfo.loopType
            ? tableInfo.loopType === 'aulas'
              ? 'por-aula'
              : tableInfo.loopType === 'semanas'
              ? 'semanal'
              : tableInfo.loopType
            : options.rowMode;
        const dataset = getDatasetForPeriodicity(context, resolvedPeriodicity);
        if (dataset.length === 0) return;

        if (tableInfo.hasLoopTags) {
          const templateRow = rows[tableInfo.templateRowIndex];
          if (!templateRow) return;

          const insertBeforeNode = templateRow.nextSibling;
          dataset.forEach((item) => {
            const clonedRow = templateRow.cloneNode(true) as Element;
            const rowData = buildAllRowFieldsRecord(item);
            tagsReplaced += replaceTagsInRowElement(doc, clonedRow, rowData, context.tagLookup);
            tbl.insertBefore(clonedRow, insertBeforeNode);
            rowsInserted++;
          });

          tbl.removeChild(templateRow);
          tablesFilled++;
        } else {
          // Auto-detected table without explicit tags
          const overrides = columnOverrides[tableInfo.id] || {};
          const activeColumns = tableInfo.columns
            .map((col) => ({
              colIndex: col.colIndex,
              key: overrides[col.colIndex] ?? col.suggestedKey,
            }))
            .filter((c) => c.key !== 'ignore');

          if (activeColumns.length === 0) return;

          const existingDataRows = rows.slice(tableInfo.headerRowIndex + 1);
          const styleTemplateRow =
            existingDataRows[0] ||
            (() => {
              const base = rows[tableInfo.headerRowIndex].cloneNode(true) as Element;
              // Remove header bold & fill shading when cloning from a header-only table
              getElementsByWordLocalName(base, 'shd').forEach((shd) => shd.parentNode?.removeChild(shd));
              getElementsByWordLocalName(base, 'b').forEach((b) => b.parentNode?.removeChild(b));
              return base;
            })();

          // Reuse blank existing data rows, then clone template row for remaining records
          const reusableRows = existingDataRows.filter((r) => {
            const text = getDirectChildrenByLocalName(r, 'tc')
              .map((c) => getElementText(c))
              .join('');
            return isPlaceholderValue(text);
          });

          const templateCloneBase = (reusableRows[0] || styleTemplateRow).cloneNode(true) as Element;

          dataset.forEach((item, idx) => {
            let targetRow: Element;
            if (idx < reusableRows.length) {
              targetRow = reusableRows[idx];
            } else {
              targetRow = templateCloneBase.cloneNode(true) as Element;
              tbl.appendChild(targetRow);
            }

            const cells = getDirectChildrenByLocalName(targetRow, 'tc');
            activeColumns.forEach(({ colIndex, key }) => {
              if (cells[colIndex]) {
                writeTextToCell(doc, cells[colIndex], getRowFieldValue(item, key));
              }
            });
            rowsInserted++;
          });

          tablesFilled++;
        }
      });

      // 3. Fill auto-label header fields in non-schedule tables
      tblElements.forEach((tbl, tIdx) => {
        if (scheduleTableIndices.has(tIdx)) return;
        const rows = getDirectChildrenByLocalName(tbl, 'tr');
        rows.forEach((row) => {
          const cells = getDirectChildrenByLocalName(row, 'tc');
          cells.forEach((cell, cIdx) => {
            const text = getElementText(cell).replace(/\s+/g, ' ').trim();
            if (!text || text.includes('{{')) return;

            const colonIdx = text.indexOf(':');
            const labelCandidate = colonIdx > 0 ? text.slice(0, colonIdx).trim() : text;
            const valuePart = colonIdx > 0 ? text.slice(colonIdx + 1).trim() : '';
            const matchedKey = detectScalarFieldFromLabel(labelCandidate);

            if (matchedKey) {
              const nextCell = cells[cIdx + 1];
              const hasEmptyAdjacent = Boolean(
                nextCell && isPlaceholderValue(getElementText(nextCell)) && !getElementText(nextCell).includes('{{')
              );

              if (valuePart === '' && hasEmptyAdjacent && nextCell) {
                writeTextToCell(doc, nextCell, context.scalars[matchedKey]);
                headerFieldsFilled++;
                return;
              }

              if (colonIdx > 0 && isPlaceholderValue(valuePart)) {
                writeTextToCell(doc, cell, `${labelCandidate}: ${context.scalars[matchedKey]}`);
                headerFieldsFilled++;
                return;
              }
            }
          });
        });
      });

      // 4. Fill standalone header paragraphs outside tables
      if (bodyEl) {
        directParagraphs.forEach((p) => {
          const text = getElementText(p).replace(/\s+/g, ' ').trim();
          if (!text || text.includes('{{')) return;
          const colonIdx = text.indexOf(':');
          if (colonIdx > 0) {
            const labelPart = text.slice(0, colonIdx).trim();
            const valuePart = text.slice(colonIdx + 1).trim();
            const matchedKey = detectScalarFieldFromLabel(labelPart);
            if (matchedKey && isPlaceholderValue(valuePart)) {
              const runs = getDirectChildrenByLocalName(p, 'r');
              const firstRun = runs[0];
              if (firstRun) {
                for (let k = 1; k < runs.length; k++) {
                  p.removeChild(runs[k]);
                }
                writeTextToRun(doc, firstRun, `${labelPart}: ${context.scalars[matchedKey]}`);
                headerFieldsFilled++;
              }
            }
          }
        });
      }
      } // end else (!visualMapping)
    }

    // 5. Replace remaining scalar `{{tag}}` placeholders across the entire XML part
    const paragraphsAfterTables = getElementsByWordLocalName(doc, 'p');
    paragraphsAfterTables.forEach((p) => {
      coalesceSplitTagsInParagraph(p);
      const runs = getDirectChildrenByLocalName(p, 'r');
      runs.forEach((run) => {
        const currentText = getElementText(run);
        if (!currentText.includes('{{')) return;

        let touched = false;
        const nextText = currentText.replace(TAG_REGEX, (fullMatch, rawTag: string) => {
          const normTag = normalizeTagName(rawTag);
          if (Object.prototype.hasOwnProperty.call(context.tagLookup, normTag)) {
            touched = true;
            tagsReplaced++;
            return context.tagLookup[normTag];
          }
          return fullMatch;
        });

        if (touched) {
          writeTextToRun(doc, run, nextText);
        }
      });
    });

    const updatedXml = serializer.serializeToString(doc);
    zip.file(path, updatedXml);
  }

  const outputArrayBuffer = await zip.generateAsync({
    type: 'arraybuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const blob = new Blob([outputArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  const outputFileName = buildFilledFileName(
    fileName,
    'docx',
    context.scalars.disciplina,
    context.scalars.serie,
    context.scalars.bimestre,
    context.scalars.ano_letivo === '2027' ? '2027' : '2026'
  );

  return {
    blob,
    fileName: outputFileName,
    stats: {
      tagsReplaced,
      headerFieldsFilled,
      tablesFilled,
      rowsInserted,
    },
  };
}

export function getScalarFieldLabel(key: TemplateScalarKey): string {
  return SCALAR_FIELD_LABELS[key] || key;
}

function getWordAlign(pEl: Element | undefined): 'left' | 'center' | 'right' | 'justify' {
  if (!pEl) return 'left';
  const jc = getElementsByWordLocalName(pEl, 'jc')[0];
  const val = jc?.getAttribute('w:val') || jc?.getAttribute('val') || '';
  if (val === 'center') return 'center';
  if (val === 'right' || val === 'end') return 'right';
  if (val === 'both') return 'justify';
  return 'left';
}

function isWordElementBold(el: Element): boolean {
  const bNodes = getElementsByWordLocalName(el, 'b');
  if (bNodes.length === 0) return false;
  const val = bNodes[0].getAttribute('w:val') || bNodes[0].getAttribute('val');
  return val !== '0' && val !== 'false';
}

function getWordCellFillHex(cellEl: Element): string | undefined {
  const shd = getElementsByWordLocalName(cellEl, 'shd')[0];
  if (!shd) return undefined;
  const fill = (shd.getAttribute('w:fill') || shd.getAttribute('fill') || '').trim();
  if (!fill || fill.toLowerCase() === 'auto' || fill.toUpperCase() === 'FFFFFF') return undefined;
  return /^[0-9a-fA-F]{6}$/.test(fill) ? `#${fill}` : undefined;
}

function getWordCellColSpan(cellEl: Element): number {
  const gridSpan = getElementsByWordLocalName(cellEl, 'gridSpan')[0];
  if (!gridSpan) return 1;
  const val = parseInt(gridSpan.getAttribute('w:val') || gridSpan.getAttribute('val') || '1', 10);
  return Number.isFinite(val) && val > 1 ? val : 1;
}

function getWordCellVMergeState(cellEl: Element): 'none' | 'restart' | 'continue' {
  const tcPr = getDirectChildrenByLocalName(cellEl, 'tcPr')[0];
  if (!tcPr) return 'none';
  const vMerge = getDirectChildrenByLocalName(tcPr, 'vMerge')[0];
  if (!vMerge) return 'none';
  const val = (vMerge.getAttribute('w:val') || vMerge.getAttribute('val') || '').toLowerCase();
  return val === 'restart' ? 'restart' : 'continue';
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getWordAttr(el: Element | undefined, name: string): string | null {
  if (!el) return null;
  return el.getAttribute(`w:${name}`) || el.getAttribute(name);
}

function extractDocxPageLayout(bodyEl: Element): VisualDocxPageLayout {
  const DEFAULT_LAYOUT: VisualDocxPageLayout = {
    widthPt: 595.28,
    heightPt: 841.89,
    marginTopPt: 72,
    marginRightPt: 72,
    marginBottomPt: 72,
    marginLeftPt: 72,
  };

  const directSectPr = getDirectChildrenByLocalName(bodyEl, 'sectPr')[0];
  const allSectPr = getElementsByWordLocalName(bodyEl, 'sectPr');
  const sectPr = directSectPr || allSectPr[allSectPr.length - 1];
  if (!sectPr) return DEFAULT_LAYOUT;

  const pgSz = getDirectChildrenByLocalName(sectPr, 'pgSz')[0];
  const rawW = Number(getWordAttr(pgSz, 'w'));
  const rawH = Number(getWordAttr(pgSz, 'h'));
  const orient = (getWordAttr(pgSz, 'orient') || '').toLowerCase();

  let widthPt = Number.isFinite(rawW) && rawW > 0 ? rawW / 20 : DEFAULT_LAYOUT.widthPt;
  let heightPt = Number.isFinite(rawH) && rawH > 0 ? rawH / 20 : DEFAULT_LAYOUT.heightPt;
  if (orient === 'landscape' && widthPt < heightPt) {
    const tmp = widthPt;
    widthPt = heightPt;
    heightPt = tmp;
  }

  const pgMar = getDirectChildrenByLocalName(sectPr, 'pgMar')[0];
  const parseMar = (attr: string, fallback: number): number => {
    const val = Number(getWordAttr(pgMar, attr));
    return Number.isFinite(val) && val >= 0 ? clampNumber(val / 20, 18, 144) : fallback;
  };

  return {
    widthPt: clampNumber(widthPt, 300, 1400),
    heightPt: clampNumber(heightPt, 300, 1400),
    marginTopPt: parseMar('top', DEFAULT_LAYOUT.marginTopPt),
    marginRightPt: parseMar('right', DEFAULT_LAYOUT.marginRightPt),
    marginBottomPt: parseMar('bottom', DEFAULT_LAYOUT.marginBottomPt),
    marginLeftPt: parseMar('left', DEFAULT_LAYOUT.marginLeftPt),
  };
}

function extractDocxTableColWidthsPt(tblEl: Element, contentWidthPt: number): number[] | undefined {
  const tblGrid = getDirectChildrenByLocalName(tblEl, 'tblGrid')[0];
  if (tblGrid) {
    const gridCols = getDirectChildrenByLocalName(tblGrid, 'gridCol');
    const widths = gridCols.map((gc) => Number(getWordAttr(gc, 'w')) / 20);
    if (widths.length > 0 && widths.every((w) => Number.isFinite(w) && w > 0)) {
      return widths;
    }
  }

  // Fallback for tables that specify percentage/dxa widths on cells (e.g. docx library output)
  const firstRow = getDirectChildrenByLocalName(tblEl, 'tr')[0];
  if (!firstRow) return undefined;
  const tcEls = getDirectChildrenByLocalName(firstRow, 'tc');
  const widths: number[] = [];

  for (const tcEl of tcEls) {
    const tcPr = getDirectChildrenByLocalName(tcEl, 'tcPr')[0];
    const tcW = tcPr ? getDirectChildrenByLocalName(tcPr, 'tcW')[0] : undefined;
    const rawW = Number(getWordAttr(tcW, 'w'));
    const wType = (getWordAttr(tcW, 'type') || 'dxa').toLowerCase();
    const colSpan = getWordCellColSpan(tcEl);
    if (!Number.isFinite(rawW) || rawW <= 0) return undefined;

    let cellWidthPt = 0;
    if (wType === 'pct') {
      cellWidthPt = contentWidthPt * (rawW / 5000);
    } else if (wType === 'dxa') {
      cellWidthPt = rawW / 20;
    } else {
      return undefined;
    }

    const eachPt = cellWidthPt / Math.max(1, colSpan);
    for (let s = 0; s < Math.max(1, colSpan); s++) {
      widths.push(eachPt);
    }
  }

  return widths.length > 0 && widths.every((w) => Number.isFinite(w) && w > 0) ? widths : undefined;
}

/**
 * Extracts a structured visual representation of a `.docx` file — including Headers,
 * Body (paragraphs & tables), and Footers — plus automatic 6-type periodicity detection.
 */
export async function extractVisualDocxModel(
  buffer: ArrayBuffer,
  fileName: string
): Promise<VisualTemplateModel> {
  const analysis = await analyzeDocxTemplate(buffer, fileName);
  const { zip, xmlPaths } = await loadSafeDocxZip(buffer, fileName);

  const initialAutoMapping = createEmptyVisualMapping();
  const signatureParts: string[] = [];
  const collectedTextParts: string[] = [];
  const collectedTableHeaders: string[] = [];

  const scheduleTableIndexSet = new Set<number>(analysis.tables.map((t) => t.tableIndex));

  // Parse body first so page geometry is known for table column width fallbacks
  const bodyXmlStr = await zip.files['word/document.xml'].async('string');
  const bodyDoc = parseXmlDocument(bodyXmlStr);
  getElementsByWordLocalName(bodyDoc, 'p').forEach((p) => coalesceSplitTagsInParagraph(p));
  const bodyEl = getElementsByWordLocalName(bodyDoc, 'body')[0];
  const docxPageLayout = bodyEl ? extractDocxPageLayout(bodyEl) : undefined;
  const contentWidthPt = docxPageLayout
    ? Math.max(200, docxPageLayout.widthPt - docxPageLayout.marginLeftPt - docxPageLayout.marginRightPt)
    : 451;

  const extractBlocksFromContainer = (
    containerEl: Element,
    pPrefix: string,
    tblPrefix: string,
    tableIdPrefix: string,
    isBody: boolean
  ): VisualDocxBlock[] => {
    const blocks: VisualDocxBlock[] = [];
    const { ordered } = collectWordContainerBlocks(containerEl);
    let prevParagraph: { address: string; text: string } | null = null;

    for (const entry of ordered) {
      const el = entry.el;

      if (entry.kind === 'p') {
        const pIdx = entry.index;
        const text = getStructuredParagraphText(el);
        const address = `${pPrefix}${pIdx}`;
        if (text) collectedTextParts.push(text);

        blocks.push({
          kind: 'paragraph',
          address,
          paragraphIndex: pIdx,
          text,
          align: getWordAlign(el),
          isBold: isWordElementBold(el),
        });

        if (isBody && text && signatureParts.length < 8) {
          signatureParts.push(`p:${text.slice(0, 28).toLowerCase()}`);
        }

        // Auto-map scalar tags (1 or more tags in the same paragraph) or auto-label
        if (text) {
          const tags = extractTagsFromText(text);
          const scalarTags = tags
            .map((t) => resolveScalarTagAlias(t))
            .filter((k): k is TemplateScalarKey => k !== null);

          if (scalarTags.length > 0 && scalarTags.length === tags.length) {
            initialAutoMapping.scalarBindings[address] = {
              fields: scalarTags,
              fieldKey: scalarTags[0],
              separator: 'dash',
              insertMode: 'smart',
              origin: 'auto',
            };
          } else if (!text.includes('{{')) {
            const colonIdx = text.indexOf(':');
            if (colonIdx > 0) {
              const labelPart = text.slice(0, colonIdx).trim();
              const valuePart = text.slice(colonIdx + 1).trim();
              const matched = detectAnyFieldFromLabel(labelPart);
              if (matched && isPlaceholderValue(valuePart)) {
                initialAutoMapping.scalarBindings[address] = {
                  fields: [matched],
                  fieldKey: matched,
                  separator: 'dash',
                  insertMode: 'smart',
                  origin: 'auto',
                };
              }
            }
          }
        } else if (prevParagraph && !initialAutoMapping.scalarBindings[address]) {
          // "Habilidades:" on one line followed by an empty line where the answer goes
          const prevText = prevParagraph.text.trim();
          if (prevText.endsWith(':') && !prevText.includes('{{')) {
            const labelPart = prevText.slice(0, -1).trim();
            const matched = detectAnyFieldFromLabel(labelPart);
            const prevBinding = initialAutoMapping.scalarBindings[prevParagraph.address];
            const canMovePrevAutoBinding = Boolean(
              prevBinding &&
                prevBinding.origin === 'auto' &&
                prevBinding.insertMode === 'smart' &&
                prevBinding.fields.length === 1 &&
                prevBinding.fields[0] === matched
            );
            if (matched && (!prevBinding || canMovePrevAutoBinding)) {
              if (canMovePrevAutoBinding) {
                delete initialAutoMapping.scalarBindings[prevParagraph.address];
              }
              initialAutoMapping.scalarBindings[address] = {
                fields: [matched],
                fieldKey: matched,
                separator: 'dash',
                insertMode: 'replace',
                origin: 'auto',
              };
            }
          }
        }
        prevParagraph = { address, text };
      } else if (entry.kind === 'tbl') {
        prevParagraph = null;
        const tIdx = entry.index;
        const tableId = `${tableIdPrefix}${tIdx}`;
        const trEls = getDirectChildrenByLocalName(el, 'tr');
        const rows: VisualDocxRow[] = [];
        const isScheduleTbl = isBody && scheduleTableIndexSet.has(tIdx);

        if (isBody) signatureParts.push(`t${tIdx}:${trEls.length}`);

        // Track active vertical merges and grid column starts for vertical label detection
        const activeVMergeByGridCol = new Map<number, VisualDocxCell>();
        const rowGridMaps: Map<number, VisualDocxCell>[] = [];
        const gridStartByAddress = new Map<string, number>();
        const horizontallyBoundLabels = new Set<string>();

        trEls.forEach((trEl, rIdx) => {
          const tcEls = getDirectChildrenByLocalName(trEl, 'tc');
          const rowGridMap = new Map<number, VisualDocxCell>();
          let gridColCursor = 0;
          const cells: VisualDocxCell[] = tcEls.map((tcEl, cIdx) => {
            const firstP = getDirectChildrenByLocalName(tcEl, 'p')[0];
            const text = getStructuredCellText(tcEl);
            const colSpan = getWordCellColSpan(tcEl);
            const vMergeState = getWordCellVMergeState(tcEl);
            const currentGridCol = gridColCursor;
            gridColCursor += colSpan;

            if (text && vMergeState !== 'continue') {
              collectedTextParts.push(text);
              if (rIdx <= 1) collectedTableHeaders.push(text);
            }

            const cellObj: VisualDocxCell = {
              address: `${tblPrefix}${tIdx}:r:${rIdx}:c:${cIdx}`,
              tableId,
              tableIndex: tIdx,
              rowIndex: rIdx,
              colIndex: cIdx,
              colSpan,
              rowSpan: 1,
              isMergedSlave: false,
              text,
              fillHex: getWordCellFillHex(tcEl),
              isBold: isWordElementBold(tcEl),
              align: getWordAlign(firstP),
            };

            gridStartByAddress.set(cellObj.address, currentGridCol);
            rowGridMap.set(currentGridCol, cellObj);

            if (vMergeState === 'restart') {
              activeVMergeByGridCol.set(currentGridCol, cellObj);
            } else if (vMergeState === 'continue') {
              const master = activeVMergeByGridCol.get(currentGridCol);
              if (master) {
                master.rowSpan = (master.rowSpan || 1) + 1;
                cellObj.isMergedSlave = true;
              }
            } else {
              activeVMergeByGridCol.delete(currentGridCol);
            }

            return cellObj;
          });

          rowGridMaps.push(rowGridMap);

          if (isBody && rIdx === 0) {
            signatureParts.push(cells.map((c) => c.text.slice(0, 12).toLowerCase()).join(','));
          }

          // Auto-map scalar tags & auto-labels in non-schedule tables
          if (!isScheduleTbl) {
            cells.forEach((cell, cIdx) => {
              if (cell.isMergedSlave) return;
              const text = cell.text;
              if (!text) return;
              const tags = extractTagsFromText(text);
              const scalarTags = tags
                .map((t) => resolveScalarTagAlias(t))
                .filter((k): k is TemplateScalarKey => k !== null);

              if (scalarTags.length > 0 && scalarTags.length === tags.length) {
                initialAutoMapping.scalarBindings[cell.address] = {
                  fields: scalarTags,
                  fieldKey: scalarTags[0],
                  separator: 'dash',
                  insertMode: 'smart',
                  origin: 'auto',
                };
                return;
              }

              if (!text.includes('{{')) {
                const colonIdx = text.indexOf(':');
                const labelCandidate = colonIdx > 0 ? text.slice(0, colonIdx).trim() : text;
                const valuePart = colonIdx > 0 ? text.slice(colonIdx + 1).trim() : '';
                const matched = detectAnyFieldFromLabel(labelCandidate);

                if (matched) {
                  const nextCell = cells[cIdx + 1];
                  const nextCellHasTagOrBinding = Boolean(
                    nextCell &&
                      !nextCell.isMergedSlave &&
                      (nextCell.text.includes('{{') ||
                        Boolean(initialAutoMapping.scalarBindings[nextCell.address]))
                  );
                  const hasEmptyAdj = Boolean(
                    nextCell &&
                      !nextCell.isMergedSlave &&
                      isPlaceholderValue(nextCell.text) &&
                      !nextCell.text.includes('{{') &&
                      !initialAutoMapping.scalarBindings[nextCell.address]
                  );
                  if (valuePart === '' && nextCellHasTagOrBinding) {
                    horizontallyBoundLabels.add(cell.address);
                  } else if (valuePart === '' && hasEmptyAdj && nextCell) {
                    initialAutoMapping.scalarBindings[nextCell.address] = {
                      fields: [matched],
                      fieldKey: matched,
                      separator: 'dash',
                      insertMode: 'replace',
                      origin: 'auto',
                    };
                    horizontallyBoundLabels.add(cell.address);
                  } else if (
                    colonIdx > 0 &&
                    isPlaceholderValue(valuePart) &&
                    !initialAutoMapping.scalarBindings[cell.address]
                  ) {
                    initialAutoMapping.scalarBindings[cell.address] = {
                      fields: [matched],
                      fieldKey: matched,
                      separator: 'dash',
                      insertMode: 'smart',
                      origin: 'auto',
                    };
                    horizontallyBoundLabels.add(cell.address);
                  }
                }
              }
            });
          }

          rows.push({ rowIndex: rIdx, cells });
        });

        // Vertical label-above-empty-cell pass for non-schedule form tables
        if (!isScheduleTbl && rows.length >= 2) {
          for (let rIdx = 0; rIdx < rows.length - 1; rIdx++) {
            for (const cell of rows[rIdx].cells) {
              if (
                cell.isMergedSlave ||
                !cell.text ||
                cell.text.includes('{{') ||
                initialAutoMapping.scalarBindings[cell.address] ||
                horizontallyBoundLabels.has(cell.address)
              ) {
                continue;
              }
              const colonIdx = cell.text.indexOf(':');
              const labelCandidate = colonIdx > 0 ? cell.text.slice(0, colonIdx).trim() : cell.text;
              const valuePart = colonIdx > 0 ? cell.text.slice(colonIdx + 1).trim() : '';
              if (valuePart !== '' && !isPlaceholderValue(valuePart)) continue;

              const matched = detectAnyFieldFromLabel(labelCandidate);
              if (!matched) continue;

              const belowRowIdx = rIdx + (cell.rowSpan || 1);
              if (belowRowIdx >= rows.length) continue;
              const startGridCol = gridStartByAddress.get(cell.address);
              if (startGridCol === undefined) continue;
              const belowCell = rowGridMaps[belowRowIdx]?.get(startGridCol);
              if (
                belowCell &&
                !belowCell.isMergedSlave &&
                isPlaceholderValue(belowCell.text) &&
                !belowCell.text.includes('{{') &&
                !initialAutoMapping.scalarBindings[belowCell.address]
              ) {
                initialAutoMapping.scalarBindings[belowCell.address] = {
                  fields: [matched],
                  fieldKey: matched,
                  separator: 'dash',
                  insertMode: 'replace',
                  origin: 'auto',
                };
              }
            }
          }
        }

        blocks.push({
          kind: 'table',
          tableId,
          tableIndex: tIdx,
          rows,
          colWidthsPt: extractDocxTableColWidthsPt(el, contentWidthPt),
        });
      }
    }

    return blocks;
  };

  // Extract Word Headers (`word/header*.xml`)
  const headerPaths = xmlPaths.filter((p) => /^word\/header\d*\.xml$/i.test(p)).sort();
  const docxHeaders: VisualDocxSection[] = [];
  for (let hIdx = 0; hIdx < headerPaths.length; hIdx++) {
    const hPath = headerPaths[hIdx];
    const hXml = await zip.files[hPath].async('string');
    const hDoc = parseXmlDocument(hXml);
    getElementsByWordLocalName(hDoc, 'p').forEach((p) => coalesceSplitTagsInParagraph(p));
    const blocks = extractBlocksFromContainer(
      hDoc.documentElement,
      `docx:hdr:${hIdx}:p:`,
      `docx:hdr:${hIdx}:tbl:`,
      `docx-hdr-${hIdx}-table-`,
      false
    );
    if (blocks.length > 0) {
      docxHeaders.push({
        partPath: hPath,
        partIndex: hIdx,
        kind: 'header',
        label: headerPaths.length > 1 ? `Cabeçalho ${hIdx + 1}` : 'Cabeçalho do Documento',
        blocks,
      });
    }
  }

  // Extract Body (`word/document.xml`)
  const docxBlocks = bodyEl
    ? extractBlocksFromContainer(bodyEl, 'docx:p:', 'docx:tbl:', 'docx-table-', true)
    : [];

  // Extract Word Footers (`word/footer*.xml`)
  const footerPaths = xmlPaths.filter((p) => /^word\/footer\d*\.xml$/i.test(p)).sort();
  const docxFooters: VisualDocxSection[] = [];
  for (let fIdx = 0; fIdx < footerPaths.length; fIdx++) {
    const fPath = footerPaths[fIdx];
    const fXml = await zip.files[fPath].async('string');
    const fDoc = parseXmlDocument(fXml);
    getElementsByWordLocalName(fDoc, 'p').forEach((p) => coalesceSplitTagsInParagraph(p));
    const blocks = extractBlocksFromContainer(
      fDoc.documentElement,
      `docx:ftr:${fIdx}:p:`,
      `docx:ftr:${fIdx}:tbl:`,
      `docx-ftr-${fIdx}-table-`,
      false
    );
    if (blocks.length > 0) {
      docxFooters.push({
        partPath: fPath,
        partIndex: fIdx,
        kind: 'footer',
        label: footerPaths.length > 1 ? `Rodapé ${fIdx + 1}` : 'Rodapé do Documento',
        blocks,
      });
    }
  }

  // Automatically classify plan periodicity across all extracted text & headers
  const periodicityDetection = detectPlanPeriodicity({
    fileName,
    fullText: collectedTextParts.join(' '),
    tableHeaders: collectedTableHeaders,
    tagsFound: analysis.tagsFound,
  });

  // Pre-register auto-detected repeating tables using detected periodicity
  analysis.tables.forEach((tblInfo) => {
    const columnBindings: Record<number, VisualColumnCellBinding> = {};
    tblInfo.columns.forEach((col) => {
      if (col.suggestedKey !== 'ignore') {
        columnBindings[col.colIndex] = {
          keys: [col.suggestedKey],
          separator: 'newline',
        };
      }
    });
    if (Object.keys(columnBindings).length > 0) {
      const inferredRowMode: PlanPeriodicity =
        tblInfo.loopType === 'aulas'
          ? 'por-aula'
          : tblInfo.loopType === 'semanas'
          ? 'semanal'
          : tblInfo.loopType
          ? tblInfo.loopType
          : periodicityDetection.detected;
      initialAutoMapping.tableBindings[tblInfo.id] = {
        templateRowIndex: tblInfo.templateRowIndex,
        rowMode: inferredRowMode,
        columnBindings,
        origin: 'auto',
        trimTrailingBlankRows: false,
      };
    }
  });

  const fingerprint = computeTemplateFingerprint('docx', signatureParts);

  return {
    fileName,
    fileType: 'docx',
    fileSize: buffer.byteLength,
    fingerprint,
    analysis: {
      ...analysis,
      periodicityDetection,
    },
    periodicityDetection,
    docxHeaders,
    docxBlocks,
    docxFooters,
    docxPageLayout,
    initialAutoMapping,
  };
}

