import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bookmark,
  Check,
  Download,
  Eye,
  EyeOff,
  FileJson,
  Grid3X3,
  Layers,
  Maximize2,
  Minimize2,
  PenLine,
  Plus,
  Redo2,
  Repeat,
  RotateCcw,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ALL_PLAN_PERIODICITIES,
  applySmartTextInsertion,
  countVisualBindings,
  DraggableBlockDef,
  findColumnBlockDef,
  findScalarBlockDef,
  getBlockColorClasses,
  getDatasetForPeriodicity,
  getScalarBindingFields,
  getSeparatorFullLabel,
  getSeparatorShortLabel,
  interpolateInlineTags,
  isPlaceholderOrBlank,
  MultiTagSeparator,
  PLAN_PERIODICITY_META,
  PlanPeriodicity,
  resolveColumnCellBindingValue,
  resolveScalarBindingValue,
  TemplateColumnKey,
  TemplatePlanContext,
  TemplateScalarKey,
  VisualColumnCellBinding,
  VisualDocxBlock,
  VisualDocxSection,
  VisualInsertMode,
  VisualMappingState,
  VisualScalarBinding,
  VisualTemplateModel,
} from '../../features/templates';
import { BLOCK_DRAG_MIME } from './TagBlockPalette';
import { SelectedTemplateTarget, TemplateCellInspector } from './TemplateCellInspector';

export interface VisualTemplateCanvasProps {
  model: VisualTemplateModel;
  mapping: VisualMappingState;
  activePeriodicity: PlanPeriodicity;
  previewContext: TemplatePlanContext | null;
  draggingBlock: DraggableBlockDef | null;
  activeBlock: DraggableBlockDef | null;
  selectedTarget: SelectedTemplateTarget | null;
  onSelectTarget: (target: SelectedTemplateTarget | null) => void;
  isFocusMode: boolean;
  onToggleFocusMode: () => void;
  canUndo: boolean;
  canRedo: boolean;
  restoredSavedLabel: string | null;
  onDropScalar: (address: string, fieldKey: TemplateScalarKey) => void;
  onDropTableColumn: (
    tableId: string,
    rowIndex: number,
    colIndex: number,
    colKey: TemplateColumnKey,
    recommendedRowMode?: PlanPeriodicity
  ) => void;
  onRemoveScalarTag: (address: string, tagIndex: number) => void;
  onMoveScalarTag: (address: string, fromIdx: number, toIdx: number) => void;
  onCycleScalarSeparator: (address: string) => void;
  onToggleScalarInsertMode: (address: string) => void;
  onUpdateScalarMeta: (
    address: string,
    patch: Partial<Pick<VisualScalarBinding, 'separator' | 'insertMode' | 'prefix' | 'suffix'>>
  ) => void;
  onRemoveTableColumnTag: (tableId: string, colIndex: number, keyIndex: number) => void;
  onMoveTableColumnTag: (tableId: string, colIndex: number, fromIdx: number, toIdx: number) => void;
  onCycleTableColumnSeparator: (tableId: string, colIndex: number) => void;
  onUpdateTableColumnMeta: (
    tableId: string,
    colIndex: number,
    patch: Partial<Pick<VisualColumnCellBinding, 'separator' | 'prefix' | 'suffix'>>
  ) => void;
  onChangeTableRowMode: (tableId: string, rowMode: PlanPeriodicity) => void;
  onSetTableRepeatingRow: (tableId: string, rowIndex: number, rowMode: PlanPeriodicity) => void;
  onClearTableRepeating: (tableId: string) => void;
  onToggleTrimBlankRows: (tableId: string, trim: boolean) => void;
  onChangeTextOverride: (address: string, text: string | null) => void;
  onClearTargetAll: (target: SelectedTemplateTarget) => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetToAuto: () => void;
  onClearAll: () => void;
  onSaveMapping: (label: string) => void;
  onExportMappingJson: () => void;
  onTriggerImportMappingJson: () => void;
}

function isDarkHexColor(hex?: string): boolean {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

function parseDroppedBlock(e: React.DragEvent, fallbackBlock: DraggableBlockDef | null): DraggableBlockDef | null {
  try {
    const raw = e.dataTransfer.getData(BLOCK_DRAG_MIME);
    if (raw) {
      return JSON.parse(raw) as DraggableBlockDef;
    }
  } catch {
    // Fallback to state block
  }
  return fallbackBlock;
}

export function VisualTemplateCanvas({
  model,
  mapping,
  activePeriodicity,
  previewContext,
  draggingBlock,
  activeBlock,
  selectedTarget,
  onSelectTarget,
  isFocusMode,
  onToggleFocusMode,
  canUndo,
  canRedo,
  restoredSavedLabel,
  onDropScalar,
  onDropTableColumn,
  onRemoveScalarTag,
  onMoveScalarTag,
  onCycleScalarSeparator,
  onToggleScalarInsertMode,
  onUpdateScalarMeta,
  onRemoveTableColumnTag,
  onMoveTableColumnTag,
  onCycleTableColumnSeparator,
  onUpdateTableColumnMeta,
  onChangeTableRowMode,
  onSetTableRepeatingRow,
  onClearTableRepeating,
  onToggleTrimBlankRows,
  onChangeTextOverride,
  onClearTargetAll,
  onUndo,
  onRedo,
  onResetToAuto,
  onClearAll,
  onSaveMapping,
  onExportMappingJson,
  onTriggerImportMappingJson,
}: VisualTemplateCanvasProps) {
  const [viewMode, setViewMode] = useState<'blocks' | 'preview'>('blocks');
  const [showEmptyParagraphs, setShowEmptyParagraphs] = useState(false);
  const [hoverAddress, setHoverAddress] = useState<string | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [isSavingPromptOpen, setIsSavingPromptOpen] = useState(false);
  const [saveLabel, setSaveLabel] = useState(() => model.fileName.replace(/\.(docx|xlsx)$/i, ''));
  const [justSaved, setJustSaved] = useState(false);

  const counts = useMemo(() => countVisualBindings(mapping), [mapping]);
  const livePointerBlock = draggingBlock || activeBlock;
  const revealEmptyParagraphs = showEmptyParagraphs || Boolean(livePointerBlock);
  const textOverrides = mapping.textOverrides || {};

  const hasTextOverrideAt = (address: string): boolean =>
    Object.prototype.hasOwnProperty.call(textOverrides, address);

  const getEffectiveText = (address: string, originalText: string): string =>
    hasTextOverrideAt(address) ? textOverrides[address] : originalText;

  const handleTriggerDrop = (
    block: DraggableBlockDef,
    target: {
      address: string;
      tableId?: string;
      rowIndex?: number;
      colIndex?: number;
    }
  ) => {
    if (
      block.kind === 'column' &&
      target.tableId !== undefined &&
      target.rowIndex !== undefined &&
      target.colIndex !== undefined
    ) {
      onDropTableColumn(
        target.tableId,
        target.rowIndex,
        target.colIndex,
        block.key as TemplateColumnKey,
        block.recommendedRowMode || activePeriodicity
      );
    } else if (block.kind === 'scalar') {
      onDropScalar(target.address, block.key as TemplateScalarKey);
    }
  };

  const getInsertModeLabel = (mode: VisualInsertMode): string => {
    if (mode === 'replace') return 'Substituir';
    if (mode === 'append') return 'Anexar';
    return 'Inteligente';
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMapping(saveLabel || model.fileName.replace(/\.(docx|xlsx)$/i, ''));
    setIsSavingPromptOpen(false);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2200);
  };

  const renderSeparatorButton = (
    separator: MultiTagSeparator,
    onClick: () => void
  ) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`Separador entre tags: ${getSeparatorFullLabel(separator)} (clique para alternar)`}
      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-zinc-300 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-mono text-[10px] font-semibold transition-colors cursor-pointer shrink-0"
    >
      <span>{getSeparatorShortLabel(separator)}</span>
    </button>
  );

  const renderSnappedScalarChips = (
    address: string,
    originalText: string,
    binding: VisualScalarBinding
  ) => {
    const baseText = getEffectiveText(address, originalText);
    const fields = getScalarBindingFields(binding);
    const hasOriginalLabel = !isPlaceholderOrBlank(baseText) && !baseText.includes('{{');

    if (viewMode === 'preview' && previewContext) {
      const value = resolveScalarBindingValue(binding, previewContext);
      const inserted = applySmartTextInsertion(baseText, value, binding.insertMode);
      const resolved = interpolateInlineTags(inserted, previewContext);
      return (
        <div className="text-[11px] leading-snug text-zinc-900 whitespace-pre-line bg-[var(--accent-soft)] border border-[var(--accent-border)] rounded px-1.5 py-0.5">
          {resolved}
        </div>
      );
    }

    return (
      <div className="space-y-1">
        {hasOriginalLabel && binding.insertMode !== 'replace' && (
          <div className="text-[10px] text-zinc-500 truncate">{baseText}</div>
        )}
        <div className="flex flex-wrap items-center gap-1">
          {binding.prefix && (
            <span className="text-[10px] font-mono px-1 rounded bg-zinc-100 text-zinc-600 border border-zinc-200">
              {binding.prefix}
            </span>
          )}
          {fields.map((fieldKey, idx) => {
            const def = findScalarBlockDef(fieldKey);
            const colors = getBlockColorClasses(def.category);
            return (
              <React.Fragment key={`${address}-${fieldKey}-${idx}`}>
                {idx > 0 && (
                  <span className="text-[10px] font-mono text-zinc-400 select-none">
                    {getSeparatorShortLabel(binding.separator)}
                  </span>
                )}
                <motion.span
                  initial={{ scale: 0.92, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.14 }}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-semibold max-w-full ${colors.chip} ${colors.chipBorder}`}
                >
                  <span className="truncate">{def.shortLabel}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveScalarTag(address, idx);
                    }}
                    title={`Remover ${def.label}`}
                    className="p-0.5 rounded hover:bg-black/10 transition-colors cursor-pointer shrink-0"
                    aria-label={`Remover ${def.label}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </motion.span>
              </React.Fragment>
            );
          })}
          {binding.suffix && (
            <span className="text-[10px] font-mono px-1 rounded bg-zinc-100 text-zinc-600 border border-zinc-200">
              {binding.suffix}
            </span>
          )}

          {fields.length > 1 &&
            renderSeparatorButton(binding.separator, () => onCycleScalarSeparator(address))}

          {hasOriginalLabel && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleScalarInsertMode(address);
              }}
              title="Alternar modo de preenchimento (Inteligente / Substituir / Anexar)"
              className="px-1 py-0.5 rounded text-[9px] font-mono font-semibold bg-zinc-100 hover:bg-zinc-200 text-zinc-600 border border-zinc-200 transition-colors cursor-pointer shrink-0"
            >
              {getInsertModeLabel(binding.insertMode)}
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderSnappedColumnChips = (
    tableId: string,
    colIndex: number,
    cellBinding: VisualColumnCellBinding,
    rowMode: PlanPeriodicity
  ) => {
    const keys = cellBinding.keys.filter((k) => k !== 'ignore');
    if (keys.length === 0) return null;

    return (
      <div className="flex flex-wrap items-center gap-1">
        {cellBinding.prefix && (
          <span className="text-[10px] font-mono px-1 rounded bg-zinc-100 text-zinc-600 border border-zinc-200">
            {cellBinding.prefix}
          </span>
        )}
        {keys.map((colKey, idx) => {
          const def = findColumnBlockDef(colKey, rowMode);
          const colors = getBlockColorClasses(rowMode);
          return (
            <React.Fragment key={`${tableId}-${colIndex}-${colKey}-${idx}`}>
              {idx > 0 && (
                <span className="text-[10px] font-mono text-zinc-400 select-none">
                  {getSeparatorShortLabel(cellBinding.separator)}
                </span>
              )}
              <motion.span
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.14 }}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-semibold max-w-full ${colors.chip} ${colors.chipBorder}`}
              >
                <span className="truncate">{def.shortLabel}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveTableColumnTag(tableId, colIndex, idx);
                  }}
                  title={`Remover ${def.label}`}
                  className="p-0.5 rounded hover:bg-black/10 transition-colors cursor-pointer shrink-0"
                  aria-label={`Remover coluna ${def.label}`}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </motion.span>
            </React.Fragment>
          );
        })}
        {cellBinding.suffix && (
          <span className="text-[10px] font-mono px-1 rounded bg-zinc-100 text-zinc-600 border border-zinc-200">
            {cellBinding.suffix}
          </span>
        )}

        {keys.length > 1 &&
          renderSeparatorButton(cellBinding.separator, () =>
            onCycleTableColumnSeparator(tableId, colIndex)
          )}
      </div>
    );
  };

  const renderDocxBlock = (block: VisualDocxBlock, sectionName = 'Corpo') => {
    if (block.kind === 'paragraph') {
      const bound = mapping.scalarBindings[block.address];
      const hasOverride = hasTextOverrideAt(block.address);
      const effectiveText = getEffectiveText(block.address, block.text);
      const isHovered = hoverAddress === block.address;
      const isSelected = selectedTarget?.address === block.address;
      const isBlank = !effectiveText.trim();
      const canDropHere = Boolean(livePointerBlock && livePointerBlock.kind === 'scalar');

      if (isBlank && !bound && !hasOverride && !revealEmptyParagraphs && !isSelected) {
        return null;
      }

      const previewParagraphText =
        viewMode === 'preview' && previewContext
          ? interpolateInlineTags(effectiveText, previewContext)
          : effectiveText;

      return (
        <div
          key={block.address}
          onDragOver={(e) => {
            if (livePointerBlock?.kind === 'scalar') {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              setHoverAddress(block.address);
            }
          }}
          onDragLeave={() => {
            if (hoverAddress === block.address) setHoverAddress(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setHoverAddress(null);
            const dropped = parseDroppedBlock(e, draggingBlock);
            if (dropped && dropped.kind === 'scalar') {
              handleTriggerDrop(dropped, { address: block.address });
            }
          }}
          onClick={() => {
            if (activeBlock && activeBlock.kind === 'scalar') {
              handleTriggerDrop(activeBlock, { address: block.address });
            } else {
              onSelectTarget(
                isSelected
                  ? null
                  : {
                      address: block.address,
                      locationLabel: `${sectionName} · Parágrafo #${block.paragraphIndex + 1}`,
                      originalText: block.text,
                    }
              );
            }
          }}
          className={`group relative rounded-md px-2.5 py-1.5 transition-all border cursor-pointer ${
            block.align === 'center'
              ? 'text-center'
              : block.align === 'right'
              ? 'text-right'
              : 'text-left'
          } ${
            isSelected
              ? 'border-[var(--mark)] bg-[var(--mark-soft)]/55 ring-2 ring-[var(--mark)]/25'
              : isHovered
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/25'
              : canDropHere
              ? 'border-dashed border-[var(--accent-border)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/60'
              : bound || hasOverride
              ? 'border-zinc-200 bg-zinc-50/70 hover:border-zinc-300'
              : isBlank
              ? 'border-dashed border-zinc-200/80 hover:border-zinc-300'
              : 'border-transparent hover:border-zinc-200 hover:bg-zinc-50/50'
          }`}
        >
          {hasOverride && viewMode === 'blocks' && (
            <span
              className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--mark-solid)]"
              title="Texto editado diretamente"
            />
          )}

          {bound ? (
            <div className="space-y-1">
              {renderSnappedScalarChips(block.address, block.text, bound)}
              {canDropHere && viewMode === 'blocks' && (
                <div className="text-[10px] font-medium text-[var(--accent)] inline-flex items-center gap-0.5">
                  <Plus className="w-2.5 h-2.5" /> Combinar outra tag aqui
                </div>
              )}
            </div>
          ) : isBlank ? (
            <div className="text-[10px] italic text-zinc-400">
              {canDropHere
                ? '+ Solte aqui para inserir tag nesta linha'
                : 'Linha livre (clique para digitar texto ou solte uma tag)'}
            </div>
          ) : (
            <p
              className={`text-xs leading-relaxed whitespace-pre-line text-zinc-800 ${
                block.isBold ? 'font-bold text-sm text-zinc-950' : ''
              } ${
                hasOverride && viewMode === 'preview'
                  ? 'bg-[var(--mark-soft)]/50 rounded px-1 py-0.5'
                  : ''
              }`}
            >
              {previewParagraphText}
            </p>
          )}
        </div>
      );
    }

    // Table block
    const tb = mapping.tableBindings[block.tableId];
    const hasRepeating =
      Boolean(tb) && Object.values(tb.columnBindings).some((cb) => cb.keys.length > 0);
    const tableMeta = hasRepeating && tb ? PLAN_PERIODICITY_META[tb.rowMode] : null;
    const datasetRows =
      hasRepeating && tb && previewContext ? getDatasetForPeriodicity(previewContext, tb.rowMode) : [];

    return (
      <div
        key={block.tableId}
        className="paper-scope space-y-0 rounded-md border border-zinc-300 overflow-hidden bg-white"
      >
        {hasRepeating && tb && tableMeta && (
          <div
            className={`px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[11px] ${tableMeta.subtleSurface}`}
          >
            <div className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
              <Repeat className="w-3.5 h-3.5 opacity-80 shrink-0" />
              <span>
                Tabela repetível &middot; Linha modelo #{tb.templateRowIndex + 1} &middot;{' '}
                <span className="font-mono tabular-nums">{datasetRows.length}</span> {tableMeta.unitLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1 text-[10px] text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(tb.trimTrailingBlankRows)}
                  onChange={(e) => onToggleTrimBlankRows(block.tableId, e.target.checked)}
                  className="rounded border-zinc-300 text-[var(--accent)] cursor-pointer"
                />
                <span>Limpar vazias</span>
              </label>

              <select
                value={tb.rowMode}
                onChange={(e) => onChangeTableRowMode(block.tableId, e.target.value as PlanPeriodicity)}
                className="px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-[11px] font-semibold focus:outline-none cursor-pointer"
              >
                {ALL_PLAN_PERIODICITIES.map((p) => (
                  <option key={p} value={p}>
                    {PLAN_PERIODICITY_META[p].label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="overflow-x-auto atelier-scroll">
          <table className="w-full border-collapse text-xs">
            <tbody>
              {block.rows.map((row) => {
                const isRepeatingRow = hasRepeating && tb && tb.templateRowIndex === row.rowIndex;

                if (viewMode === 'preview' && isRepeatingRow && previewContext && tb) {
                  const previewSample = datasetRows.slice(0, 5);
                  const hiddenCount = Math.max(0, datasetRows.length - previewSample.length);

                  return (
                    <React.Fragment key={`${block.tableId}-preview-rows-${row.rowIndex}`}>
                      {previewSample.map((dataRow, sampleIdx) => (
                        <tr
                          key={`${block.tableId}-sample-${sampleIdx}`}
                          className="border-t border-zinc-200 bg-[var(--accent-soft)]/35"
                        >
                          {row.cells.map((cell) => {
                            if (cell.isMergedSlave) return null;
                            const colBinding = tb.columnBindings[cell.colIndex];
                            const effectiveStatic = interpolateInlineTags(
                              getEffectiveText(cell.address, cell.text),
                              previewContext
                            );
                            const val = colBinding
                              ? resolveColumnCellBindingValue(colBinding, dataRow)
                              : effectiveStatic;
                            return (
                              <td
                                key={`${cell.address}-s-${sampleIdx}`}
                                colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                                className="border border-zinc-300 px-2 py-1.5 align-top text-[11px] text-zinc-900 whitespace-pre-line leading-snug"
                              >
                                {val || <span className="text-zinc-300">—</span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      {hiddenCount > 0 && (
                        <tr className="bg-zinc-50 text-zinc-500 text-[11px]">
                          <td
                            colSpan={row.cells
                              .filter((c) => !c.isMergedSlave)
                              .reduce((sum, c) => sum + c.colSpan, 0)}
                            className="border border-zinc-200 px-3 py-1.5 text-center font-mono tabular-nums"
                          >
                            + {hiddenCount} linha(s) adicional(is) geradas no arquivo final
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }

                return (
                  <tr
                    key={`${block.tableId}-r-${row.rowIndex}`}
                    className={isRepeatingRow ? 'bg-[var(--bg-inset)]' : ''}
                  >
                    {row.cells.map((cell) => {
                      if (cell.isMergedSlave) return null;

                      const scalarBinding = mapping.scalarBindings[cell.address];
                      const hasOverride = hasTextOverrideAt(cell.address);
                      const effectiveText = getEffectiveText(cell.address, cell.text);
                      const previewStaticText =
                        viewMode === 'preview' && previewContext
                          ? interpolateInlineTags(effectiveText, previewContext)
                          : effectiveText;
                      const colBinding = isRepeatingRow && tb ? tb.columnBindings[cell.colIndex] : undefined;
                      const hasColBinding = Boolean(colBinding && colBinding.keys.length > 0);
                      const isHovered = hoverAddress === cell.address;
                      const isSelected = selectedTarget?.address === cell.address;
                      const isDarkBg = isDarkHexColor(cell.fillHex);
                      const canDrop = Boolean(livePointerBlock);

                      return (
                        <td
                          key={cell.address}
                          colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                          rowSpan={cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined}
                          style={
                            cell.fillHex && !isHovered && !isSelected && !scalarBinding && !hasColBinding
                              ? { backgroundColor: cell.fillHex }
                              : undefined
                          }
                          onDragOver={(e) => {
                            if (livePointerBlock) {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'copy';
                              setHoverAddress(cell.address);
                            }
                          }}
                          onDragLeave={() => {
                            if (hoverAddress === cell.address) setHoverAddress(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setHoverAddress(null);
                            const dropped = parseDroppedBlock(e, draggingBlock);
                            if (dropped) {
                              handleTriggerDrop(dropped, {
                                address: cell.address,
                                tableId: block.tableId,
                                rowIndex: cell.rowIndex,
                                colIndex: cell.colIndex,
                              });
                            }
                          }}
                          onClick={() => {
                            if (activeBlock) {
                              handleTriggerDrop(activeBlock, {
                                address: cell.address,
                                tableId: block.tableId,
                                rowIndex: cell.rowIndex,
                                colIndex: cell.colIndex,
                              });
                            } else {
                              onSelectTarget(
                                isSelected
                                  ? null
                                  : {
                                      address: cell.address,
                                      locationLabel: `${sectionName} · Tabela ${block.tableIndex + 1} (L${cell.rowIndex + 1} C${cell.colIndex + 1})`,
                                      originalText: cell.text,
                                      tableId: block.tableId,
                                      rowIndex: cell.rowIndex,
                                      colIndex: cell.colIndex,
                                    }
                              );
                            }
                          }}
                          className={`relative border border-zinc-300 px-2 py-1.5 align-top min-w-[84px] transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--mark-soft)]/80 ring-2 ring-inset ring-[var(--mark)]'
                              : isHovered
                              ? 'bg-[var(--accent-soft)] ring-2 ring-inset ring-[var(--accent)]'
                              : canDrop
                              ? 'hover:bg-[var(--accent-soft)]/70'
                              : 'hover:bg-zinc-50/75'
                          } ${
                            cell.align === 'center'
                              ? 'text-center'
                              : cell.align === 'right'
                              ? 'text-right'
                              : 'text-left'
                          }`}
                        >
                          {hasOverride && viewMode === 'blocks' && (
                            <span
                              className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--mark-solid)]"
                              title="Texto editado diretamente"
                            />
                          )}

                          {hasColBinding && colBinding && tb ? (
                            <div className="space-y-1">
                              {renderSnappedColumnChips(block.tableId, cell.colIndex, colBinding, tb.rowMode)}
                              {canDrop && viewMode === 'blocks' && (
                                <span className="text-[9px] text-[var(--accent)] font-medium inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5" /> Combinar
                                </span>
                              )}
                            </div>
                          ) : scalarBinding ? (
                            <div className="space-y-1">
                              {renderSnappedScalarChips(cell.address, cell.text, scalarBinding)}
                              {canDrop && viewMode === 'blocks' && (
                                <span className="text-[9px] text-[var(--accent)] font-medium inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5" /> Combinar
                                </span>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`text-[11px] leading-snug block whitespace-pre-line ${
                                cell.isBold ? 'font-bold' : ''
                              } ${
                                isDarkBg && !isHovered && !isSelected ? 'text-white' : 'text-zinc-800'
                              }`}
                            >
                              {previewStaticText || (
                                <span className="text-zinc-300 italic text-[10px]">
                                  {canDrop ? '+ soltar' : isRepeatingRow ? '↻ vazio' : 'editar'}
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderDocxSections = (sections: VisualDocxSection[] | undefined, zoneTitle: string) => {
    if (!sections || sections.length === 0) return null;
    return (
      <div className="space-y-2">
        {sections.map((sec) => {
          const secLabel = sec.label || zoneTitle;
          return (
            <div
              key={sec.partPath}
              className="rounded-md border border-dashed border-zinc-300 bg-[var(--bg-card)] p-3 space-y-2"
            >
              <div className="flex items-center justify-between text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-500">
                <span>{secLabel}</span>
                <span>Editável</span>
              </div>
              <div className="space-y-2">{sec.blocks.map((b) => renderDocxBlock(b, secLabel))}</div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderDocxCanvas = () => {
    const blocks = model.docxBlocks || [];
    const hasHeaders = Boolean(model.docxHeaders && model.docxHeaders.length > 0);
    const hasFooters = Boolean(model.docxFooters && model.docxFooters.length > 0);

    if (blocks.length === 0 && !hasHeaders && !hasFooters) {
      return (
        <div className="py-12 text-center text-xs text-[var(--ink-secondary)]">
          Nenhum parágrafo ou tabela detectável foi encontrado neste documento .docx.
        </div>
      );
    }

    return (
      <div className="p-4 sm:p-7 atelier-drafting-mat overflow-auto atelier-scroll">
        <div
          style={{
            zoom: zoomPct / 100,
          }}
          className={`mx-auto ${
            isFocusMode ? 'max-w-[1140px]' : 'max-w-[860px]'
          } paper-scope bg-white text-zinc-900 rounded-[4px] atelier-paper-sheet p-5 sm:p-8 space-y-4 transition-all`}
        >
          {/* Word Header Zone */}
          {renderDocxSections(model.docxHeaders, 'Cabeçalho')}

          {/* Word Body Zone */}
          <div className="space-y-3">{blocks.map((b) => renderDocxBlock(b, 'Corpo'))}</div>

          {/* Word Footer Zone */}
          {renderDocxSections(model.docxFooters, 'Rodapé')}
        </div>
      </div>
    );
  };

  const renderXlsxCanvas = () => {
    const sheets = model.xlsxSheets || [];
    if (sheets.length === 0) {
      return (
        <div className="py-12 text-center text-xs text-[var(--ink-secondary)]">
          Nenhuma aba encontrada nesta planilha.
        </div>
      );
    }

    const safeIdx = Math.min(activeSheetIdx, sheets.length - 1);
    const sheet = sheets[safeIdx];
    const tb = mapping.tableBindings[sheet.tableId];
    const hasRepeating =
      Boolean(tb) && Object.values(tb.columnBindings).some((cb) => cb.keys.length > 0);
    const tableMeta = hasRepeating && tb ? PLAN_PERIODICITY_META[tb.rowMode] : null;
    const datasetRows =
      hasRepeating && tb && previewContext ? getDatasetForPeriodicity(previewContext, tb.rowMode) : [];

    return (
      <div className="space-y-0">
        {sheets.length > 1 && (
          <div className="px-4 py-2 bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] flex items-center gap-1.5 overflow-x-auto atelier-scroll">
            {sheets.map((s, idx) => (
              <button
                key={s.tableId}
                type="button"
                onClick={() => setActiveSheetIdx(idx)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                  idx === safeIdx
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-card)] border-[var(--ink-primary)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {s.sheetName}
              </button>
            ))}
          </div>
        )}

        {hasRepeating && tb && tableMeta && (
          <div
            className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${tableMeta.subtleSurface}`}
          >
            <div className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
              <Repeat className="w-3.5 h-3.5 opacity-80 shrink-0" />
              <span>
                Linha modelo repetível #{tb.templateRowIndex} &middot;{' '}
                <span className="font-mono tabular-nums">{datasetRows.length}</span> {tableMeta.unitLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(tb.trimTrailingBlankRows)}
                  onChange={(e) => onToggleTrimBlankRows(sheet.tableId, e.target.checked)}
                  className="rounded border-zinc-300 text-[var(--accent)] cursor-pointer"
                />
                <span>Limpar linhas vazias</span>
              </label>

              <select
                value={tb.rowMode}
                onChange={(e) => onChangeTableRowMode(sheet.tableId, e.target.value as PlanPeriodicity)}
                className="px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-semibold focus:outline-none cursor-pointer"
              >
                {ALL_PLAN_PERIODICITIES.map((p) => (
                  <option key={p} value={p}>
                    {PLAN_PERIODICITY_META[p].label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="paper-scope overflow-auto atelier-scroll bg-white max-h-[680px]">
          <table
            style={{ zoom: zoomPct / 100 }}
            className="w-full border-collapse text-xs text-zinc-900"
          >
            <thead className="sticky top-0 z-10">
              <tr className="bg-[var(--bg-inset)] border-b border-zinc-300 text-[10px] font-mono text-zinc-600">
                <th className="w-10 border-r border-zinc-300 py-1.5 text-center select-none">#</th>
                {Array.from({ length: sheet.colCount }).map((_, cIdx) => {
                  const colLetter = sheet.rows[0]?.[cIdx]?.colLetter || String.fromCharCode(65 + cIdx);
                  return (
                    <th
                      key={`col-h-${cIdx}`}
                      className="border-r border-zinc-300 py-1.5 px-2 text-center font-semibold select-none min-w-[100px]"
                    >
                      {colLetter}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sheet.rows.map((rowCells, rArrIdx) => {
                const excelRowNum = rArrIdx + 1;
                const isRepeatingRow = hasRepeating && tb && tb.templateRowIndex === excelRowNum;

                if (viewMode === 'preview' && isRepeatingRow && previewContext && tb) {
                  const previewSample = datasetRows.slice(0, 5);
                  const hiddenCount = Math.max(0, datasetRows.length - previewSample.length);

                  return (
                    <React.Fragment key={`xlsx-preview-${excelRowNum}`}>
                      {previewSample.map((dataRow, sampleIdx) => (
                        <tr
                          key={`xlsx-s-${sampleIdx}`}
                          className="border-b border-zinc-200 bg-[var(--accent-soft)]/35"
                        >
                          <td className="border-r border-zinc-300 bg-[var(--bg-inset)] text-center font-mono text-[10px] text-zinc-500 tabular-nums">
                            {excelRowNum + sampleIdx}
                          </td>
                          {rowCells.map((cell) => {
                            if (cell.isMergedSlave) return null;
                            const colBinding = tb.columnBindings[cell.col];
                            const effectiveStatic = interpolateInlineTags(
                              getEffectiveText(cell.address, cell.text),
                              previewContext
                            );
                            const val = colBinding
                              ? resolveColumnCellBindingValue(colBinding, dataRow)
                              : effectiveStatic;
                            return (
                              <td
                                key={`${cell.address}-s-${sampleIdx}`}
                                rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                                colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                                className="border-r border-zinc-200 px-2 py-1.5 align-top text-[11px] whitespace-pre-line leading-snug"
                              >
                                {val || <span className="text-zinc-300">—</span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      {hiddenCount > 0 && (
                        <tr className="bg-zinc-50 text-zinc-500 text-[11px]">
                          <td
                            colSpan={sheet.colCount + 1}
                            className="border-b border-zinc-200 px-3 py-1.5 text-center font-mono tabular-nums"
                          >
                            + {hiddenCount} linha(s) adicional(is) geradas no arquivo final
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }

                return (
                  <tr
                    key={`xlsx-row-${excelRowNum}`}
                    className={`border-b border-zinc-200 ${isRepeatingRow ? 'bg-[var(--bg-inset)]' : ''}`}
                  >
                    <td
                      className={`border-r border-zinc-300 text-center font-mono text-[10px] select-none tabular-nums ${
                        isRepeatingRow
                          ? 'bg-[var(--accent-solid)] text-white font-bold'
                          : 'bg-[var(--bg-inset)] text-zinc-500'
                      }`}
                      title={isRepeatingRow ? 'Linha modelo repetível' : `Linha ${excelRowNum}`}
                    >
                      {isRepeatingRow ? `↻${excelRowNum}` : excelRowNum}
                    </td>
                    {rowCells.map((cell) => {
                      if (cell.isMergedSlave) return null;
                      const scalarBinding = mapping.scalarBindings[cell.address];
                      const hasOverride = hasTextOverrideAt(cell.address);
                      const effectiveText = getEffectiveText(cell.address, cell.text);
                      const previewStaticText =
                        viewMode === 'preview' && previewContext
                          ? interpolateInlineTags(effectiveText, previewContext)
                          : effectiveText;
                      const colBinding = isRepeatingRow && tb ? tb.columnBindings[cell.col] : undefined;
                      const hasColBinding = Boolean(colBinding && colBinding.keys.length > 0);
                      const isHovered = hoverAddress === cell.address;
                      const isSelected = selectedTarget?.address === cell.address;
                      const isDarkBg = isDarkHexColor(cell.fillHex);
                      const canDrop = Boolean(livePointerBlock);

                      return (
                        <td
                          key={cell.address}
                          rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                          colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                          style={
                            cell.fillHex && !isHovered && !isSelected && !scalarBinding && !hasColBinding
                              ? { backgroundColor: cell.fillHex }
                              : undefined
                          }
                          onDragOver={(e) => {
                            if (livePointerBlock) {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'copy';
                              setHoverAddress(cell.address);
                            }
                          }}
                          onDragLeave={() => {
                            if (hoverAddress === cell.address) setHoverAddress(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setHoverAddress(null);
                            const dropped = parseDroppedBlock(e, draggingBlock);
                            if (dropped) {
                              handleTriggerDrop(dropped, {
                                address: cell.address,
                                tableId: sheet.tableId,
                                rowIndex: cell.row,
                                colIndex: cell.col,
                              });
                            }
                          }}
                          onClick={() => {
                            if (activeBlock) {
                              handleTriggerDrop(activeBlock, {
                                address: cell.address,
                                tableId: sheet.tableId,
                                rowIndex: cell.row,
                                colIndex: cell.col,
                              });
                            } else {
                              onSelectTarget(
                                isSelected
                                  ? null
                                  : {
                                      address: cell.address,
                                      locationLabel: `Aba "${sheet.sheetName}" · Célula ${cell.colLetter}${cell.row}`,
                                      originalText: cell.text,
                                      tableId: sheet.tableId,
                                      rowIndex: cell.row,
                                      colIndex: cell.col,
                                    }
                              );
                            }
                          }}
                          className={`relative border-r border-zinc-200 px-2 py-1.5 align-top transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--mark-soft)]/80 ring-2 ring-inset ring-[var(--mark)]'
                              : isHovered
                              ? 'bg-[var(--accent-soft)] ring-2 ring-inset ring-[var(--accent)]'
                              : canDrop
                              ? 'hover:bg-[var(--accent-soft)]/70'
                              : 'hover:bg-zinc-50/75'
                          } ${
                            cell.align === 'center'
                              ? 'text-center'
                              : cell.align === 'right'
                              ? 'text-right'
                              : 'text-left'
                          }`}
                        >
                          {hasOverride && viewMode === 'blocks' && (
                            <span
                              className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--mark-solid)]"
                              title="Texto editado diretamente"
                            />
                          )}

                          {hasColBinding && colBinding && tb ? (
                            <div className="space-y-1">
                              {renderSnappedColumnChips(sheet.tableId, cell.col, colBinding, tb.rowMode)}
                              {canDrop && viewMode === 'blocks' && (
                                <span className="text-[9px] text-[var(--accent)] font-medium inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5" /> Combinar
                                </span>
                              )}
                            </div>
                          ) : scalarBinding ? (
                            <div className="space-y-1">
                              {renderSnappedScalarChips(cell.address, cell.text, scalarBinding)}
                              {canDrop && viewMode === 'blocks' && (
                                <span className="text-[9px] text-[var(--accent)] font-medium inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5" /> Combinar
                                </span>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`text-[11px] leading-snug block whitespace-pre-line ${
                                cell.isBold ? 'font-bold' : ''
                              } ${isDarkBg && !isHovered && !isSelected ? 'text-white' : 'text-zinc-800'}`}
                            >
                              {previewStaticText || (
                                <span className="text-zinc-300 italic text-[10px]">
                                  {canDrop ? '+ soltar' : ''}
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <section className="editorial-panel rounded-lg overflow-hidden flex flex-col">
      {/* Canvas Studio Toolbar */}
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: View Switcher + Zoom + Focus Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('blocks')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'blocks'
                  ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Edição & Blocos</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'preview'
                  ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Prévia Real</span>
            </button>
          </div>

          {/* Zoom Strip */}
          <div className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs">
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.max(75, z - 10))}
              className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded hover:bg-[var(--bg-inset)] cursor-pointer"
              title="Reduzir zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomPct(100)}
              className="px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] tabular-nums cursor-pointer"
              title="Redefinir zoom (100%)"
            >
              {zoomPct}%
            </button>
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.min(130, z + 10))}
              className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded hover:bg-[var(--bg-inset)] cursor-pointer"
              title="Ampliar zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFocusMode}
            className={`hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isFocusMode
                ? 'border-[var(--mark)] bg-[var(--mark-soft)] text-[var(--mark-strong)] font-semibold'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
            title={isFocusMode ? 'Voltar ao painel dividido' : 'Expandir mesa de edição em tela ampla'}
          >
            {isFocusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFocusMode ? 'Painel Duplo' : 'Tela Ampla'}</span>
          </button>
        </div>

        {/* Right: Undo/Redo, Empty Lines, Auto, Export/Import JSON, Save */}
        <div className="flex flex-wrap items-center gap-1.5">
          {model.fileType === 'docx' && (
            <button
              type="button"
              onClick={() => setShowEmptyParagraphs((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                showEmptyParagraphs
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
              title="Exibir ou ocultar parágrafos vazios para edição livre"
            >
              {showEmptyParagraphs ? <EyeOff className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span className="hidden xl:inline">Linhas vazias</span>
            </button>
          )}

          <div className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] overflow-hidden">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Desfazer (Ctrl+Z)"
              className="px-2 py-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer border-r border-[var(--border-subtle)]"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Refazer (Ctrl+Y / Ctrl+Shift+Z)"
              className="px-2 py-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onResetToAuto}
            title="Reaplicar detecção automática"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Auto</span>
          </button>

          <button
            type="button"
            onClick={onClearAll}
            disabled={counts.editableTotal === 0}
            title="Limpar todas as tags e edições"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-red-700 dark:hover:text-red-400 hover:border-red-300 disabled:opacity-35 disabled:cursor-not-allowed text-xs font-medium transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {/* Export / Import Preset JSON */}
          <div className="hidden sm:inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] overflow-hidden">
            <button
              type="button"
              onClick={onExportMappingJson}
              disabled={counts.editableTotal === 0}
              title="Exportar mapa deste template (.json) para compartilhar"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer border-r border-[var(--border-subtle)]"
            >
              <Download className="w-3 h-3" />
              <span className="hidden xl:inline">.json</span>
            </button>
            <button
              type="button"
              onClick={onTriggerImportMappingJson}
              title="Importar mapa (.json)"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
            >
              <Upload className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsSavingPromptOpen((prev) => !prev)}
            disabled={counts.editableTotal === 0}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
              justSaved
                ? 'bg-[var(--success-solid)] text-white'
                : 'bg-[var(--ink-primary)] text-[var(--bg-card)] hover:opacity-90'
            }`}
          >
            {justSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            <span>{justSaved ? 'Salvo' : 'Salvar Mapa'}</span>
          </button>
        </div>
      </div>

      {/* Inline Save Mapping Bar */}
      {isSavingPromptOpen && (
        <form
          onSubmit={handleConfirmSave}
          className="px-4 py-2.5 bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-2 text-xs"
        >
          <FileJson className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <label htmlFor="save-mapping-name" className="font-semibold text-[var(--ink-primary)]">
            Nome deste modelo salvo:
          </label>
          <input
            id="save-mapping-name"
            type="text"
            value={saveLabel}
            onChange={(e) => setSaveLabel(e.target.value)}
            placeholder="Ex: Plano Quinzenal E.E. Modelo"
            className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
            autoFocus
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md bg-[var(--accent-solid)] hover:bg-[var(--accent-solid-hover)] text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Confirmar
          </button>
          <button
            type="button"
            onClick={() => setIsSavingPromptOpen(false)}
            className="px-2.5 py-1.5 rounded-md text-[var(--ink-secondary)] hover:bg-black/5 dark:hover:bg-white/10 font-medium transition-colors cursor-pointer"
          >
            Cancelar
          </button>
        </form>
      )}

      {/* Saved Mapping Restored Notice */}
      {restoredSavedLabel && (
        <div className="px-4 py-2 bg-[var(--accent-soft)]/80 border-b border-[var(--accent-border)] flex items-center justify-between gap-2 text-xs text-[var(--accent-strong)]">
          <span className="flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 shrink-0" />
            <span>
              Mapa restaurado automaticamente: <strong>{restoredSavedLabel}</strong>
            </span>
          </span>
        </div>
      )}

      {/* Direct Field & Cell Inspector (opens whenever user clicks a paragraph or cell!) */}
      {selectedTarget && (
        <TemplateCellInspector
          target={selectedTarget}
          mapping={mapping}
          activePeriodicity={activePeriodicity}
          previewContext={previewContext}
          onClose={() => onSelectTarget(null)}
          onChangeTextOverride={onChangeTextOverride}
          onAddQuickScalarTag={onDropScalar}
          onRemoveScalarTag={onRemoveScalarTag}
          onMoveScalarTag={onMoveScalarTag}
          onUpdateScalarMeta={onUpdateScalarMeta}
          onRemoveTableColumnTag={onRemoveTableColumnTag}
          onMoveTableColumnTag={onMoveTableColumnTag}
          onUpdateTableColumnMeta={onUpdateTableColumnMeta}
          onSetTableRepeatingRow={onSetTableRepeatingRow}
          onClearTableRepeating={onClearTableRepeating}
          onToggleTrimBlankRows={onToggleTrimBlankRows}
          onClearTargetAll={onClearTargetAll}
        />
      )}

      {/* Document / Spreadsheet Visual Drafting Surface */}
      <div className="flex-1 min-h-[440px]">
        {model.fileType === 'docx' ? renderDocxCanvas() : renderXlsxCanvas()}
      </div>

      {/* Editorial Status Footer Bar */}
      <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-secondary)]">
        <span className="flex items-center gap-1.5">
          {livePointerBlock ? (
            <>
              <Grid3X3 className="w-3.5 h-3.5 text-[var(--mark)] shrink-0" />
              <span>
                Modo carimbo: clique ou solte sobre qualquer célula para aplicar{' '}
                <strong>&ldquo;{livePointerBlock.shortLabel}&rdquo;</strong>.
              </span>
            </>
          ) : (
            <>
              <PenLine className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>
                Clique em qualquer célula ou parágrafo para editar o texto, prefixos, ordem de tags ou linha repetível.
              </span>
            </>
          )}
        </span>
        <span className="font-mono tabular-nums text-[var(--ink-muted)]">
          {counts.scalarCount} fixo(s) &middot; {counts.columnCount} coluna(s)
          {counts.textOverrideCount > 0 ? ` · ${counts.textOverrideCount} texto(s) editado(s)` : ''}
        </span>
      </div>
    </section>
  );
}
