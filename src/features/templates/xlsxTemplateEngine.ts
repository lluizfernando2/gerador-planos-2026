import ExcelJS from 'exceljs';
import type { Cell, Row, Worksheet } from 'exceljs';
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
  sanitizeSpreadsheetText,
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
  numberToExcelColLetter,
  resolveColumnCellBindingValue,
  resolveScalarBindingValue,
  resolveScalarCellText,
  VisualColumnCellBinding,
  VisualMappingState,
  VisualTemplateModel,
  VisualXlsxCell,
  VisualXlsxSheet,
} from './visualTemplateModel';

const MAX_SCAN_ROWS = 500;
const MAX_SCAN_COLS = 40;
const TAG_REGEX = /\{\{\s*([#/]?[a-zA-Z0-9_\u00C0-\u017F\s-]+?)\s*\}\}/g;

function createWorkbook(): ExcelJS.Workbook {
  const WorkbookCtor =
    (ExcelJS as unknown as { Workbook?: typeof ExcelJS.Workbook; default?: { Workbook?: typeof ExcelJS.Workbook } })
      .Workbook ||
    (ExcelJS as unknown as { default?: { Workbook?: typeof ExcelJS.Workbook } }).default?.Workbook;

  if (!WorkbookCtor) {
    throw new Error('Biblioteca ExcelJS indisponível neste ambiente.');
  }
  return new WorkbookCtor();
}

function getCellText(cell: Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val instanceof Date) {
    return new Intl.DateTimeFormat('pt-BR').format(val);
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || '').join('');
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text;
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result);
    }
  }
  return '';
}

function isPlaceholderValue(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  return /^[_\-.…\s/:()\[\]]+$/.test(trimmed);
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

function cloneCellStyle(sourceCell: Cell, targetCell: Cell): void {
  if (sourceCell.font) targetCell.font = { ...sourceCell.font };
  if (sourceCell.fill) targetCell.fill = structuredClone(sourceCell.fill);
  if (sourceCell.border) targetCell.border = structuredClone(sourceCell.border);
  if (sourceCell.alignment) targetCell.alignment = { ...sourceCell.alignment };
  if (sourceCell.numFmt) targetCell.numFmt = sourceCell.numFmt;
}

function cloneRowStyle(sourceRow: Row, targetRow: Row, maxCol: number): void {
  if (sourceRow.height) {
    targetRow.height = sourceRow.height;
  }
  for (let col = 1; col <= maxCol; col++) {
    cloneCellStyle(sourceRow.getCell(col), targetRow.getCell(col));
  }
}

function inspectWorksheetTable(sheet: Worksheet, sheetIndex: number): DetectedTableInfo | null {
  const maxRow = Math.min(sheet.rowCount || 0, MAX_SCAN_ROWS);
  const maxCol = Math.min(Math.max(sheet.columnCount || 0, 12), MAX_SCAN_COLS);
  if (maxRow === 0) return null;

  // 1. Check for explicit row/loop tags (`{{#semestres}}`, `{{#meses}}`, `{{#quinzenas}}`, `{{#semanas}}`, `{{#aulas}}`, or >= 2 row tags in a row)
  for (let r = 1; r <= maxRow; r++) {
    const row = sheet.getRow(r);
    const cellTexts: string[] = [];
    for (let c = 1; c <= maxCol; c++) {
      cellTexts.push(getCellText(row.getCell(c)));
    }
    const rowJoined = cellTexts.join(' ');
    const tags = extractTagsFromText(rowJoined);
    const explicitLoopMode =
      tags.map((t) => resolveLoopTagPeriodicity(t)).find((m): m is PlanPeriodicity => m !== null) || null;
    const rowColTags = tags.map((t) => resolveRowTagAlias(t)).filter((k): k is TemplateColumnKey => k !== null);

    if (explicitLoopMode || rowColTags.length >= 2) {
      const headerRowIndex = r > 1 ? r - 1 : 1;
      const headerRow = sheet.getRow(headerRowIndex);
      const columns: DetectedTableColumn[] = [];

      for (let c = 1; c <= maxCol; c++) {
        const cellText = cellTexts[c - 1] || '';
        const headerText = getCellText(headerRow.getCell(c)).replace(/\s+/g, ' ').trim();
        const cellTags = extractTagsFromText(cellText);
        const matchedRowTag = cellTags.find((t) => resolveRowTagAlias(t) !== null);

        if (!cellText.trim() && !headerText) continue;

        const suggestedKey =
          (matchedRowTag ? resolveRowTagAlias(matchedRowTag) : null) ||
          detectColumnKeyFromHeader(headerText) ||
          'ignore';

        columns.push({
          colIndex: c,
          headerText: headerText || `Coluna ${c}`,
          suggestedKey,
          isTagColumn: Boolean(matchedRowTag),
          tagName: matchedRowTag ? `{{${matchedRowTag}}}` : undefined,
        });
      }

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
        id: `xlsx-sheet-${sheetIndex}`,
        name: `Aba "${sheet.name}" (com tags)`,
        sheetName: sheet.name,
        tableIndex: sheetIndex,
        headerRowIndex,
        templateRowIndex: r,
        existingDataRows: 1,
        hasLoopTags: true,
        loopType: inferredLoopType,
        columns,
      };
    }
  }

  // 2. Auto-detect table header row (>= 2 recognized educational columns)
  for (let r = 1; r <= Math.min(maxRow, 30); r++) {
    const row = sheet.getRow(r);
    let recognizedCount = 0;
    const columns: DetectedTableColumn[] = [];

    for (let c = 1; c <= maxCol; c++) {
      const headerText = getCellText(row.getCell(c)).replace(/\s+/g, ' ').trim();
      if (!headerText) continue;
      const detected = detectColumnKeyFromHeader(headerText);
      if (detected) recognizedCount++;
      columns.push({
        colIndex: c,
        headerText,
        suggestedKey: detected || 'ignore',
        isTagColumn: false,
      });
    }

    if (recognizedCount >= 2) {
      return {
        id: `xlsx-sheet-${sheetIndex}`,
        name: `Aba "${sheet.name}" (auto-detectada)`,
        sheetName: sheet.name,
        tableIndex: sheetIndex,
        headerRowIndex: r,
        templateRowIndex: r + 1,
        existingDataRows: Math.max(0, maxRow - r),
        hasLoopTags: false,
        columns,
      };
    }
  }

  return null;
}

export async function analyzeXlsxTemplate(
  buffer: ArrayBuffer,
  fileName: string
): Promise<TemplateAnalysisResult> {
  validateTemplateFile(fileName, buffer.byteLength, buffer);
  const workbook = createWorkbook();
  await workbook.xlsx.load(buffer);

  const allTagsSet = new Set<string>();
  const headerFields: DetectedHeaderField[] = [];
  const seenHeaderKeys = new Set<string>();
  const tables: DetectedTableInfo[] = [];
  const warnings: string[] = [];

  workbook.worksheets.forEach((sheet, sheetIdx) => {
    const maxRow = Math.min(sheet.rowCount || 0, MAX_SCAN_ROWS);
    const maxCol = Math.min(Math.max(sheet.columnCount || 0, 12), MAX_SCAN_COLS);

    const detectedTable = inspectWorksheetTable(sheet, sheetIdx);
    if (detectedTable) {
      tables.push(detectedTable);
    }

    const headerScanLimit = detectedTable ? Math.max(1, detectedTable.headerRowIndex - 1) : Math.min(maxRow, 25);

    for (let r = 1; r <= maxRow; r++) {
      const row = sheet.getRow(r);
      for (let c = 1; c <= maxCol; c++) {
        const text = getCellText(row.getCell(c));
        if (!text) continue;

        const tags = extractTagsFromText(text);
        tags.forEach((t) => {
          allTagsSet.add(t);
          const scalarKey = resolveScalarTagAlias(t);
          if (scalarKey && !seenHeaderKeys.has(`tag:${scalarKey}`)) {
            seenHeaderKeys.add(`tag:${scalarKey}`);
            headerFields.push({
              id: `xlsx-tag-${scalarKey}-${sheetIdx}-${r}-${c}`,
              label: `{{${t}}}`,
              matchedKey: scalarKey,
              source: 'tag',
              location: `Aba "${sheet.name}" (L${r})`,
            });
          }
        });

        // Auto-label metadata detection above schedule table
        if (r <= headerScanLimit && !text.includes('{{')) {
          const trimmed = text.replace(/\s+/g, ' ').trim();
          const colonIdx = trimmed.indexOf(':');
          const labelCandidate = colonIdx > 0 ? trimmed.slice(0, colonIdx).trim() : trimmed;
          const valuePart = colonIdx > 0 ? trimmed.slice(colonIdx + 1).trim() : '';
          const matchedKey = detectScalarFieldFromLabel(labelCandidate);

          if (matchedKey && !seenHeaderKeys.has(`auto:${matchedKey}`)) {
            const hasEmptyAdjacent =
              c + 1 <= maxCol &&
              isPlaceholderValue(getCellText(row.getCell(c + 1))) &&
              !getCellText(row.getCell(c + 1)).includes('{{');

            if (valuePart === '' && hasEmptyAdjacent) {
              seenHeaderKeys.add(`auto:${matchedKey}`);
              headerFields.push({
                id: `xlsx-auto-adj-${matchedKey}-${sheetIdx}-${r}-${c}`,
                label: trimmed,
                matchedKey,
                source: 'auto-label',
                location: `Aba "${sheet.name}" (L${r})`,
              });
              continue;
            }

            if (colonIdx > 0 && isPlaceholderValue(valuePart)) {
              seenHeaderKeys.add(`auto:${matchedKey}`);
              headerFields.push({
                id: `xlsx-auto-inline-${matchedKey}-${sheetIdx}-${r}-${c}`,
                label: `${labelCandidate}:`,
                matchedKey,
                source: 'auto-label',
                location: `Aba "${sheet.name}" (L${r})`,
              });
              continue;
            }
          }
        }
      }
    }
  });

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
      'Nenhuma tag {{...}} ou tabela compatível foi detectada automaticamente na planilha. Clique nas células da página para escolher o preenchimento ou insira tags do Guia de Marcadores.'
    );
  }

  return {
    fileName,
    fileType: 'xlsx',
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

function estimateRowHeight(texts: string[], minHeight = 22): number {
  let maxLines = 1;
  for (const text of texts) {
    if (!text) continue;
    const explicitLines = text.split('\n');
    let count = 0;
    for (const line of explicitLines) {
      count += Math.max(1, Math.ceil(line.length / 42));
    }
    if (count > maxLines) maxLines = count;
  }
  return Math.min(200, Math.max(minHeight, maxLines * 15 + 8));
}

export async function fillXlsxTemplate(
  buffer: ArrayBuffer,
  fileName: string,
  context: TemplatePlanContext,
  options: TemplateFillOptions,
  columnOverrides: ColumnMappingOverrides = {},
  visualMapping?: VisualMappingState
): Promise<TemplateFillResult> {
  validateTemplateFile(fileName, buffer.byteLength, buffer);
  const workbook = createWorkbook();
  await workbook.xlsx.load(buffer);

  let tagsReplaced = 0;
  let headerFieldsFilled = 0;
  let tablesFilled = 0;
  let rowsInserted = 0;

  const normalizedVisualMapping = visualMapping ? normalizeVisualMappingState(visualMapping) : undefined;

  workbook.worksheets.forEach((sheet, sheetIdx) => {
    const maxCol = Math.min(Math.max(sheet.columnCount || 0, 14), MAX_SCAN_COLS);
    const tableId = `xlsx-sheet-${sheetIdx}`;

    if (normalizedVisualMapping) {
      // 1A. Apply explicit visual multi-tag scalar cell bindings & direct text overrides BEFORE row splicing
      const overrides = normalizedVisualMapping.textOverrides || {};
      const sheetPrefix = `xlsx:s:${sheetIdx}:`;
      const touchedAddresses = new Set<string>([
        ...Object.keys(overrides).filter((a) => a.startsWith(sheetPrefix)),
        ...Object.keys(normalizedVisualMapping.scalarBindings).filter((a) => a.startsWith(sheetPrefix)),
      ]);

      touchedAddresses.forEach((address) => {
        const match = address.match(/^xlsx:s:(\d+):r:(\d+):c:(\d+)$/);
        if (!match) return;
        const sIdx = parseInt(match[1], 10);
        if (sIdx !== sheetIdx) return;
        const r = parseInt(match[2], 10);
        const c = parseInt(match[3], 10);

        const hasOverride = Object.prototype.hasOwnProperty.call(overrides, address);
        const overrideText = hasOverride ? overrides[address] : undefined;
        const binding = normalizedVisualMapping.scalarBindings[address];
        const scalarValue = binding ? resolveScalarBindingValue(binding, context) : '';

        if (!hasOverride && !scalarValue) return;

        const cell = sheet.getRow(r).getCell(c);
        const baseText = hasOverride ? (overrideText ?? '') : getCellText(cell);
        const nextText =
          binding && scalarValue
            ? resolveScalarCellText(baseText, binding, context)
            : baseText;

        cell.value = sanitizeSpreadsheetText(nextText);
        if (nextText.includes('\n')) {
          cell.alignment = { ...(cell.alignment || {}), wrapText: true };
        }
        headerFieldsFilled++;
      });

      // 1B. Apply explicit visual repeating row binding across all 6 periodicities
      const tb = normalizedVisualMapping.tableBindings[tableId];
      if (tb) {
        const activeCols = Object.entries(tb.columnBindings)
          .map(([colStr, colBinding]) => ({ colIndex: parseInt(colStr, 10), colBinding }))
          .filter((entry) => entry.colBinding.keys.some((k) => k !== 'ignore'));
        const dataset = getDatasetForPeriodicity(context, tb.rowMode);

        if (activeCols.length > 0 && dataset.length > 0) {
          const startRowIdx = Math.max(1, tb.templateRowIndex);
          const styleSourceRow = sheet.getRow(startRowIdx);

          // Count existing blank/template rows directly below startRowIdx across ALL columns so footer text in any column is preserved
          let reusableCount = 1;
          for (let r = startRowIdx + 1; r <= Math.min(sheet.rowCount || 0, startRowIdx + dataset.length + 12); r++) {
            const row = sheet.getRow(r);
            let allColsBlank = true;
            for (let c = 1; c <= maxCol; c++) {
              if (!isPlaceholderValue(getCellText(row.getCell(c)))) {
                allColsBlank = false;
                break;
              }
            }
            if (allColsBlank) {
              reusableCount++;
            } else {
              break;
            }
          }

          const rowsToInsert = Math.max(0, dataset.length - reusableCount);
          if (rowsToInsert > 0) {
            const insertAt = startRowIdx + reusableCount;
            const emptyRows = Array.from({ length: rowsToInsert }, () => []);
            sheet.spliceRows(insertAt, 0, ...emptyRows);
          } else if (tb.trimTrailingBlankRows && reusableCount > dataset.length) {
            sheet.spliceRows(startRowIdx + dataset.length, reusableCount - dataset.length);
          }

          dataset.forEach((item, idx) => {
            const targetRow = sheet.getRow(startRowIdx + idx);
            if (idx > 0) {
              cloneRowStyle(styleSourceRow, targetRow, maxCol);
            }
            const writtenTexts: string[] = [];
            activeCols.forEach(({ colIndex, colBinding }) => {
              const value = resolveColumnCellBindingValue(colBinding, item);
              const cell = targetRow.getCell(colIndex);
              cell.value = sanitizeSpreadsheetText(value);
              cell.alignment = { ...(cell.alignment || {}), wrapText: true, vertical: cell.alignment?.vertical || 'top' };
              writtenTexts.push(value);
            });
            targetRow.height = estimateRowHeight(writtenTexts, styleSourceRow.height || 24);
            rowsInserted++;
          });

          tablesFilled++;
        }
      }
    } else {
    const detectedTable = inspectWorksheetTable(sheet, sheetIdx);

    // 1. Fill auto-label metadata cells BEFORE inserting rows so header row indices stay untouched
    const headerScanLimit = detectedTable
      ? Math.max(1, detectedTable.headerRowIndex - 1)
      : Math.min(sheet.rowCount || 0, 25);

    for (let r = 1; r <= headerScanLimit; r++) {
      const row = sheet.getRow(r);
      for (let c = 1; c <= maxCol; c++) {
        const cell = row.getCell(c);
        const text = getCellText(cell);
        if (!text || text.includes('{{')) continue;

        const trimmed = text.replace(/\s+/g, ' ').trim();
        const colonIdx = trimmed.indexOf(':');
        const labelCandidate = colonIdx > 0 ? trimmed.slice(0, colonIdx).trim() : trimmed;
        const valuePart = colonIdx > 0 ? trimmed.slice(colonIdx + 1).trim() : '';
        const matchedKey = detectScalarFieldFromLabel(labelCandidate);

        if (matchedKey) {
          const nextCell = c + 1 <= maxCol ? row.getCell(c + 1) : null;
          const nextText = nextCell ? getCellText(nextCell) : '';
          const hasEmptyAdjacent = Boolean(nextCell && isPlaceholderValue(nextText) && !nextText.includes('{{'));

          if (valuePart === '' && hasEmptyAdjacent && nextCell) {
            nextCell.value = sanitizeSpreadsheetText(context.scalars[matchedKey]);
            headerFieldsFilled++;
            continue;
          }

          if (colonIdx > 0 && isPlaceholderValue(valuePart)) {
            cell.value = sanitizeSpreadsheetText(`${labelCandidate}: ${context.scalars[matchedKey]}`);
            headerFieldsFilled++;
            continue;
          }
        }
      }
    }

    // 2. Fill detected schedule / lessons table
    if (detectedTable) {
      const resolvedPeriodicity: PlanPeriodicity =
        detectedTable.hasLoopTags && detectedTable.loopType
          ? detectedTable.loopType === 'aulas'
            ? 'por-aula'
            : detectedTable.loopType === 'semanas'
            ? 'semanal'
            : detectedTable.loopType
          : options.rowMode;
      const dataset = getDatasetForPeriodicity(context, resolvedPeriodicity);

      if (dataset.length > 0) {
        if (detectedTable.hasLoopTags) {
          const templateRowIdx = detectedTable.templateRowIndex;
          const templateRow = sheet.getRow(templateRowIdx);
          const templateCellTexts: Record<number, string> = {};
          for (let c = 1; c <= maxCol; c++) {
            templateCellTexts[c] = getCellText(templateRow.getCell(c));
          }

          // Insert additional rows right below template row to preserve any footer rows below
          if (dataset.length > 1) {
            const emptyRows = Array.from({ length: dataset.length - 1 }, () => []);
            sheet.spliceRows(templateRowIdx + 1, 0, ...emptyRows);
          }

          dataset.forEach((item, idx) => {
            const targetRow = sheet.getRow(templateRowIdx + idx);
            if (idx > 0) {
              cloneRowStyle(templateRow, targetRow, maxCol);
            }

            const rowData = buildAllRowFieldsRecord(item);

            const writtenTexts: string[] = [];
            for (let c = 1; c <= maxCol; c++) {
              const rawCellText = templateCellTexts[c];
              if (!rawCellText) continue;

              if (rawCellText.includes('{{')) {
                const filled = rawCellText.replace(TAG_REGEX, (fullMatch, rawTag: string) => {
                  const trimmed = rawTag.trim();
                  const lower = trimmed.toLowerCase();
                  if (LOOP_TAG_NAMES.has(lower)) {
                    return '';
                  }
                  const rowColKey = resolveRowTagAlias(trimmed);
                  if (rowColKey && Object.prototype.hasOwnProperty.call(rowData, rowColKey)) {
                    tagsReplaced++;
                    return rowData[rowColKey];
                  }
                  const normTag = normalizeTagName(trimmed);
                  if (Object.prototype.hasOwnProperty.call(context.tagLookup, normTag)) {
                    tagsReplaced++;
                    return context.tagLookup[normTag];
                  }
                  return fullMatch;
                });

                const cell = targetRow.getCell(c);
                cell.value = sanitizeSpreadsheetText(filled);
                cell.alignment = { ...(cell.alignment || {}), wrapText: true, vertical: cell.alignment?.vertical || 'top' };
                writtenTexts.push(filled);
              }
            }

            targetRow.height = estimateRowHeight(writtenTexts, templateRow.height || 24);
            rowsInserted++;
          });

          tablesFilled++;
        } else {
          // Auto-detected table without tags
          const overrides = columnOverrides[detectedTable.id] || {};
          const activeColumns = detectedTable.columns
            .map((col) => ({
              colIndex: col.colIndex,
              key: overrides[col.colIndex] ?? col.suggestedKey,
            }))
            .filter((c) => c.key !== 'ignore');

          if (activeColumns.length > 0) {
            const startRowIdx = detectedTable.headerRowIndex + 1;
            const styleSourceRow = sheet.getRow(startRowIdx);

            // Count existing blank rows directly under header
            let blankRowCount = 0;
            for (let r = startRowIdx; r <= Math.min(sheet.rowCount || 0, startRowIdx + dataset.length + 5); r++) {
              const row = sheet.getRow(r);
              const joined = activeColumns.map((col) => getCellText(row.getCell(col.colIndex))).join('');
              if (isPlaceholderValue(joined)) {
                blankRowCount++;
              } else {
                break;
              }
            }

            const rowsToInsert = Math.max(0, dataset.length - Math.max(1, blankRowCount));
            if (rowsToInsert > 0) {
              const insertAt = startRowIdx + Math.max(1, blankRowCount);
              const emptyRows = Array.from({ length: rowsToInsert }, () => []);
              sheet.spliceRows(insertAt, 0, ...emptyRows);
            }

            dataset.forEach((item, idx) => {
              const targetRow = sheet.getRow(startRowIdx + idx);
              if (idx > 0) {
                cloneRowStyle(styleSourceRow, targetRow, maxCol);
              }

              const writtenTexts: string[] = [];
              activeColumns.forEach(({ colIndex, key }) => {
                const value = getRowFieldValue(item, key);
                const cell = targetRow.getCell(colIndex);
                cell.value = sanitizeSpreadsheetText(value);
                cell.alignment = { ...(cell.alignment || {}), wrapText: true, vertical: cell.alignment?.vertical || 'top' };
                writtenTexts.push(value);
              });

              targetRow.height = estimateRowHeight(writtenTexts, styleSourceRow.height || 24);
              rowsInserted++;
            });

            tablesFilled++;
          }
        }
      }
    }
    } // end else (!visualMapping)

    // 3. Replace remaining scalar `{{tag}}` placeholders across the entire worksheet
    const finalRowCount = Math.min(sheet.rowCount || 0, MAX_SCAN_ROWS + 200);
    for (let r = 1; r <= finalRowCount; r++) {
      const row = sheet.getRow(r);
      for (let c = 1; c <= maxCol; c++) {
        const cell = row.getCell(c);
        const text = getCellText(cell);
        if (!text || !text.includes('{{')) continue;

        let touched = false;
        const nextText = text.replace(TAG_REGEX, (fullMatch, rawTag: string) => {
          const normTag = normalizeTagName(rawTag);
          if (Object.prototype.hasOwnProperty.call(context.tagLookup, normTag)) {
            touched = true;
            tagsReplaced++;
            return context.tagLookup[normTag];
          }
          return fullMatch;
        });

        if (touched) {
          cell.value = sanitizeSpreadsheetText(nextText);
          if (nextText.includes('\n')) {
            cell.alignment = { ...(cell.alignment || {}), wrapText: true };
          }
        }
      }
    }
  });

  const outBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const outputFileName = buildFilledFileName(
    fileName,
    'xlsx',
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

function getExcelCellFillHex(cell: Cell): string | undefined {
  const fill = cell.fill as { type?: string; fgColor?: { argb?: string } } | undefined;
  if (!fill || fill.type !== 'pattern' || !fill.fgColor?.argb) return undefined;
  const argb = fill.fgColor.argb.trim();
  const hex = argb.length === 8 ? argb.slice(2) : argb;
  if (!/^[0-9a-fA-F]{6}$/.test(hex) || hex.toUpperCase() === 'FFFFFF') return undefined;
  return `#${hex}`;
}

function parseExcelRange(range: string): { top: number; left: number; bottom: number; right: number } | null {
  const match = range.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
  if (!match) return null;
  const colToNum = (letters: string) =>
    letters
      .toUpperCase()
      .split('')
      .reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0);

  return {
    left: colToNum(match[1]),
    top: parseInt(match[2], 10),
    right: colToNum(match[3]),
    bottom: parseInt(match[4], 10),
  };
}

/**
 * Extracts a structured visual grid model of every worksheet in an `.xlsx` file,
 * honoring merged cells, fill colors, and pre-mapped auto-detected fields/tables.
 */
export async function extractVisualXlsxModel(
  buffer: ArrayBuffer,
  fileName: string
): Promise<VisualTemplateModel> {
  const analysis = await analyzeXlsxTemplate(buffer, fileName);
  const workbook = createWorkbook();
  await workbook.xlsx.load(buffer);

  const xlsxSheets: VisualXlsxSheet[] = [];
  const initialAutoMapping = createEmptyVisualMapping();
  const signatureParts: string[] = [];
  const collectedTextParts: string[] = [];
  const collectedTableHeaders: string[] = [];

  const tableBySheet = new Map(analysis.tables.map((t) => [t.tableIndex, t]));

  workbook.worksheets.forEach((sheet, sheetIdx) => {
    const tableId = `xlsx-sheet-${sheetIdx}`;
    const detectedTable = tableBySheet.get(sheetIdx);

    const rowCount = Math.min(60, Math.max((sheet.rowCount || 0) + 4, 12));
    const colCount = Math.min(18, Math.max((sheet.columnCount || 0) + 2, 8));
    collectedTextParts.push(sheet.name);

    // Build merge map from worksheet model
    const masterSpans = new Map<string, { rowSpan: number; colSpan: number }>();
    const slaveSet = new Set<string>();
    const rawMerges: string[] = Array.isArray((sheet.model as { merges?: string[] })?.merges)
      ? (sheet.model as { merges: string[] }).merges
      : [];

    rawMerges.forEach((rangeStr) => {
      const bounds = parseExcelRange(rangeStr);
      if (!bounds) return;
      masterSpans.set(`${bounds.top}:${bounds.left}`, {
        rowSpan: bounds.bottom - bounds.top + 1,
        colSpan: bounds.right - bounds.left + 1,
      });
      for (let r = bounds.top; r <= bounds.bottom; r++) {
        for (let c = bounds.left; c <= bounds.right; c++) {
          if (r === bounds.top && c === bounds.left) continue;
          slaveSet.add(`${r}:${c}`);
        }
      }
    });

    signatureParts.push(`s${sheetIdx}:${sheet.name.toLowerCase()}:${sheet.rowCount}x${sheet.columnCount}`);

    const headerScanLimit = detectedTable
      ? Math.max(1, detectedTable.headerRowIndex - 1)
      : Math.min(rowCount, 20);
    const horizontallyBoundLabels = new Set<string>();

    const rows: VisualXlsxCell[][] = [];
    for (let r = 1; r <= rowCount; r++) {
      const rowObj = sheet.getRow(r);
      const rowCells: VisualXlsxCell[] = [];

      for (let c = 1; c <= colCount; c++) {
        const cell = rowObj.getCell(c);
        const text = getCellText(cell).trim();
        const span = masterSpans.get(`${r}:${c}`);
        const isMergedSlave = slaveSet.has(`${r}:${c}`);
        const alignRaw = cell.alignment?.horizontal;
        const align: 'left' | 'center' | 'right' =
          alignRaw === 'center' ? 'center' : alignRaw === 'right' ? 'right' : 'left';
        const address = `xlsx:s:${sheetIdx}:r:${r}:c:${c}`;

        if (text && !isMergedSlave) {
          collectedTextParts.push(text);
          if (detectedTable && r === detectedTable.headerRowIndex) {
            collectedTableHeaders.push(text);
          } else if (!detectedTable && r <= 12) {
            collectedTableHeaders.push(text);
          }
        }

        rowCells.push({
          address,
          sheetIndex: sheetIdx,
          row: r,
          col: c,
          colLetter: numberToExcelColLetter(c),
          text,
          rowSpan: span?.rowSpan || 1,
          colSpan: span?.colSpan || 1,
          isMergedSlave,
          fillHex: getExcelCellFillHex(cell),
          isBold: Boolean(cell.font?.bold),
          align,
        });

        if (r <= 6 && text && signatureParts.length < 18) {
          signatureParts.push(text.slice(0, 14).toLowerCase());
        }

        // Auto-map scalar tags (1 or more tags) & auto-labels (skip repeating table rows)
        const isOnTemplateRow = Boolean(detectedTable && r === detectedTable.templateRowIndex);
        if (!isMergedSlave && !isOnTemplateRow && text) {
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
          } else if (r <= headerScanLimit && !text.includes('{{')) {
            const colonIdx = text.indexOf(':');
            const labelCandidate = colonIdx > 0 ? text.slice(0, colonIdx).trim() : text;
            const valuePart = colonIdx > 0 ? text.slice(colonIdx + 1).trim() : '';
            const matched = detectAnyFieldFromLabel(labelCandidate);

            if (matched) {
              const nextCol = c + (span?.colSpan || 1);
              const nextText = nextCol <= colCount ? getCellText(rowObj.getCell(nextCol)) : '';
              const nextAddr = `xlsx:s:${sheetIdx}:r:${r}:c:${nextCol}`;
              const nextCellHasTagOrBinding =
                nextCol <= colCount &&
                (nextText.includes('{{') || Boolean(initialAutoMapping.scalarBindings[nextAddr]));
              const hasEmptyAdj =
                nextCol <= colCount &&
                isPlaceholderValue(nextText) &&
                !nextText.includes('{{') &&
                !initialAutoMapping.scalarBindings[nextAddr];

              if (valuePart === '' && nextCellHasTagOrBinding) {
                horizontallyBoundLabels.add(address);
              } else if (valuePart === '' && hasEmptyAdj) {
                initialAutoMapping.scalarBindings[nextAddr] = {
                  fields: [matched],
                  fieldKey: matched,
                  separator: 'dash',
                  insertMode: 'replace',
                  origin: 'auto',
                };
                horizontallyBoundLabels.add(address);
              } else if (
                colonIdx > 0 &&
                isPlaceholderValue(valuePart) &&
                !initialAutoMapping.scalarBindings[address]
              ) {
                initialAutoMapping.scalarBindings[address] = {
                  fields: [matched],
                  fieldKey: matched,
                  separator: 'dash',
                  insertMode: 'smart',
                  origin: 'auto',
                };
                horizontallyBoundLabels.add(address);
              }
            }
          }
        }
      }

      rows.push(rowCells);
    }

    // Vertical label-above-empty-cell pass (e.g. A2="Escola", A3="")
    for (let r = 1; r <= headerScanLimit; r++) {
      if (detectedTable && (r === detectedTable.headerRowIndex || r === detectedTable.templateRowIndex)) {
        continue;
      }
      const rowCells = rows[r - 1];
      if (!rowCells) continue;
      for (let c = 1; c <= colCount; c++) {
        const cell = rowCells[c - 1];
        if (
          !cell ||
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

        const belowRowIdx = r + (cell.rowSpan || 1);
        if (belowRowIdx > rowCount) continue;
        if (
          detectedTable &&
          (belowRowIdx === detectedTable.headerRowIndex || belowRowIdx === detectedTable.templateRowIndex)
        ) {
          continue;
        }
        const belowCell = rows[belowRowIdx - 1]?.[c - 1];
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

    const colWidths = Array.from({ length: colCount }, (_, idx) => Number(sheet.getColumn(idx + 1).width) || 14);

    xlsxSheets.push({
      tableId,
      sheetIndex: sheetIdx,
      sheetName: sheet.name,
      rowCount,
      colCount,
      rows,
      colWidths,
    });
  });

  const periodicityDetection = detectPlanPeriodicity({
    fileName,
    fullText: collectedTextParts.join(' '),
    tableHeaders: collectedTableHeaders,
    tagsFound: analysis.tagsFound,
  });

  // Pre-register detected repeating tables using detected periodicity
  analysis.tables.forEach((detectedTable) => {
    const colBindings: Record<number, VisualColumnCellBinding> = {};
    detectedTable.columns.forEach((col) => {
      if (col.suggestedKey !== 'ignore') {
        colBindings[col.colIndex] = {
          keys: [col.suggestedKey],
          separator: 'newline',
        };
      }
    });
    if (Object.keys(colBindings).length > 0) {
      const inferredRowMode: PlanPeriodicity =
        detectedTable.loopType === 'aulas'
          ? 'por-aula'
          : detectedTable.loopType === 'semanas'
          ? 'semanal'
          : detectedTable.loopType
          ? detectedTable.loopType
          : periodicityDetection.detected;

      initialAutoMapping.tableBindings[detectedTable.id] = {
        templateRowIndex: detectedTable.templateRowIndex,
        rowMode: inferredRowMode,
        columnBindings: colBindings,
        origin: 'auto',
        trimTrailingBlankRows: false,
      };
    }
  });

  const fingerprint = computeTemplateFingerprint('xlsx', signatureParts);

  return {
    fileName,
    fileType: 'xlsx',
    fileSize: buffer.byteLength,
    fingerprint,
    analysis: {
      ...analysis,
      periodicityDetection,
    },
    periodicityDetection,
    xlsxSheets,
    initialAutoMapping,
  };
}

