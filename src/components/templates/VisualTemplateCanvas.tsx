import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bookmark,
  Check,
  Eye,
  EyeOff,
  Grid3X3,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  X,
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

export interface VisualTemplateCanvasProps {
  model: VisualTemplateModel;
  mapping: VisualMappingState;
  activePeriodicity: PlanPeriodicity;
  previewContext: TemplatePlanContext | null;
  draggingBlock: DraggableBlockDef | null;
  activeBlock: DraggableBlockDef | null;
  canUndo: boolean;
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
  onCycleScalarSeparator: (address: string) => void;
  onToggleScalarInsertMode: (address: string) => void;
  onRemoveTableColumnTag: (tableId: string, colIndex: number, keyIndex: number) => void;
  onCycleTableColumnSeparator: (tableId: string, colIndex: number) => void;
  onChangeTableRowMode: (tableId: string, rowMode: PlanPeriodicity) => void;
  onUndo: () => void;
  onResetToAuto: () => void;
  onClearAll: () => void;
  onSaveMapping: (label: string) => void;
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
  canUndo,
  restoredSavedLabel,
  onDropScalar,
  onDropTableColumn,
  onRemoveScalarTag,
  onCycleScalarSeparator,
  onToggleScalarInsertMode,
  onRemoveTableColumnTag,
  onCycleTableColumnSeparator,
  onChangeTableRowMode,
  onUndo,
  onResetToAuto,
  onClearAll,
  onSaveMapping,
}: VisualTemplateCanvasProps) {
  const [viewMode, setViewMode] = useState<'blocks' | 'preview'>('blocks');
  const [showEmptyParagraphs, setShowEmptyParagraphs] = useState(false);
  const [hoverAddress, setHoverAddress] = useState<string | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [isSavingPromptOpen, setIsSavingPromptOpen] = useState(false);
  const [saveLabel, setSaveLabel] = useState(() => model.fileName.replace(/\.(docx|xlsx)$/i, ''));
  const [justSaved, setJustSaved] = useState(false);

  const counts = useMemo(() => countVisualBindings(mapping), [mapping]);
  const livePointerBlock = draggingBlock || activeBlock;
  const revealEmptyParagraphs = showEmptyParagraphs || Boolean(livePointerBlock);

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
    const fields = getScalarBindingFields(binding);
    const hasOriginalLabel = !isPlaceholderOrBlank(originalText) && !originalText.includes('{{');

    if (viewMode === 'preview' && previewContext) {
      const value = resolveScalarBindingValue(binding, previewContext);
      const resolved = applySmartTextInsertion(originalText, value, binding.insertMode);
      return (
        <div className="text-[11px] leading-snug text-zinc-900 whitespace-pre-line bg-blue-50/70 border border-blue-200 rounded px-1.5 py-0.5">
          {resolved}
        </div>
      );
    }

    return (
      <div className="space-y-1">
        {hasOriginalLabel && binding.insertMode !== 'replace' && (
          <div className="text-[10px] text-zinc-500 truncate">{originalText}</div>
        )}
        <div className="flex flex-wrap items-center gap-1">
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

        {keys.length > 1 &&
          renderSeparatorButton(cellBinding.separator, () =>
            onCycleTableColumnSeparator(tableId, colIndex)
          )}
      </div>
    );
  };

  const renderDocxBlock = (block: VisualDocxBlock) => {
    if (block.kind === 'paragraph') {
      const bound = mapping.scalarBindings[block.address];
      const isHovered = hoverAddress === block.address;
      const isBlank = !block.text.trim();
      const canDropHere = Boolean(livePointerBlock && livePointerBlock.kind === 'scalar');

      if (isBlank && !bound && !revealEmptyParagraphs) {
        return null;
      }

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
            }
          }}
          className={`rounded-md px-2.5 py-1.5 transition-colors border ${
            block.align === 'center'
              ? 'text-center'
              : block.align === 'right'
              ? 'text-right'
              : 'text-left'
          } ${
            isHovered
              ? 'border-blue-600 bg-blue-50/80 ring-2 ring-blue-500/25'
              : canDropHere
              ? 'border-dashed border-blue-300 hover:border-blue-600 hover:bg-blue-50/50 cursor-pointer'
              : bound
              ? 'border-zinc-200 bg-zinc-50/60'
              : isBlank
              ? 'border-dashed border-zinc-200/80 hover:border-zinc-300'
              : 'border-transparent hover:border-zinc-200 hover:bg-zinc-50/40'
          }`}
        >
          {bound ? (
            <div className="space-y-1">
              {renderSnappedScalarChips(block.address, block.text, bound)}
              {canDropHere && viewMode === 'blocks' && (
                <div className="text-[10px] font-medium text-blue-700 inline-flex items-center gap-0.5">
                  <Plus className="w-2.5 h-2.5" /> Combinar outra tag aqui
                </div>
              )}
            </div>
          ) : isBlank ? (
            <div className="text-[10px] italic text-zinc-400">
              {canDropHere ? '+ Solte aqui para inserir tag nesta linha' : 'Parágrafo vazio (área livre para tag)'}
            </div>
          ) : (
            <p
              className={`text-xs leading-relaxed text-zinc-800 ${
                block.isBold ? 'font-bold text-sm text-zinc-950' : ''
              }`}
            >
              {block.text}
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
        className="space-y-1.5 rounded-md border border-zinc-200 overflow-hidden bg-white"
      >
        {hasRepeating && tb && tableMeta && (
          <div
            className={`px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[11px] ${tableMeta.subtleSurface}`}
          >
            <div className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
              <span className={`w-2 h-2 rounded-xs shrink-0 ${tableMeta.dot}`} />
              <span>
                Tabela repetível &middot; Linha {tb.templateRowIndex + 1} &middot;{' '}
                <span className="font-mono tabular-nums">{datasetRows.length}</span> {tableMeta.unitLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <label className="text-[10px] text-zinc-600 dark:text-zinc-300 font-medium">
                Periodicidade:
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

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <tbody>
              {block.rows.map((row) => {
                const isRepeatingRow = hasRepeating && tb && tb.templateRowIndex === row.rowIndex;

                if (viewMode === 'preview' && isRepeatingRow && previewContext && tb) {
                  const previewSample = datasetRows.slice(0, 4);
                  const hiddenCount = Math.max(0, datasetRows.length - previewSample.length);

                  return (
                    <React.Fragment key={`${block.tableId}-preview-rows-${row.rowIndex}`}>
                      {previewSample.map((dataRow, sampleIdx) => (
                        <tr
                          key={`${block.tableId}-sample-${sampleIdx}`}
                          className="border-t border-zinc-200 bg-blue-50/25"
                        >
                          {row.cells.map((cell) => {
                            const colBinding = tb.columnBindings[cell.colIndex];
                            const val = colBinding
                              ? resolveColumnCellBindingValue(colBinding, dataRow)
                              : cell.text;
                            return (
                              <td
                                key={`${cell.address}-s-${sampleIdx}`}
                                colSpan={cell.colSpan}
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
                            colSpan={row.cells.reduce((sum, c) => sum + c.colSpan, 0)}
                            className="border border-zinc-200 px-3 py-1.5 text-center font-mono tabular-nums"
                          >
                            + {hiddenCount} linha(s) adicional(is) geradas no download
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }

                return (
                  <tr
                    key={`${block.tableId}-r-${row.rowIndex}`}
                    className={isRepeatingRow ? 'bg-zinc-50/80' : ''}
                  >
                    {row.cells.map((cell) => {
                      const scalarBinding = mapping.scalarBindings[cell.address];
                      const colBinding = isRepeatingRow && tb ? tb.columnBindings[cell.colIndex] : undefined;
                      const hasColBinding = Boolean(colBinding && colBinding.keys.length > 0);
                      const isHovered = hoverAddress === cell.address;
                      const isDarkBg = isDarkHexColor(cell.fillHex);
                      const canDrop = Boolean(livePointerBlock);

                      return (
                        <td
                          key={cell.address}
                          colSpan={cell.colSpan}
                          style={
                            cell.fillHex && !isHovered && !scalarBinding && !hasColBinding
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
                            }
                          }}
                          className={`border border-zinc-300 px-2 py-1.5 align-top min-w-[82px] transition-colors ${
                            isHovered
                              ? 'bg-blue-100/80 ring-2 ring-inset ring-blue-600'
                              : canDrop
                              ? 'cursor-pointer hover:bg-blue-50/70'
                              : ''
                          } ${
                            cell.align === 'center'
                              ? 'text-center'
                              : cell.align === 'right'
                              ? 'text-right'
                              : 'text-left'
                          }`}
                        >
                          {hasColBinding && colBinding && tb ? (
                            <div className="space-y-1">
                              {renderSnappedColumnChips(block.tableId, cell.colIndex, colBinding, tb.rowMode)}
                              {canDrop && viewMode === 'blocks' && (
                                <span className="text-[9px] text-blue-700 font-medium inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5" /> Combinar
                                </span>
                              )}
                            </div>
                          ) : scalarBinding ? (
                            <div className="space-y-1">
                              {renderSnappedScalarChips(cell.address, cell.text, scalarBinding)}
                              {canDrop && viewMode === 'blocks' && (
                                <span className="text-[9px] text-blue-700 font-medium inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5" /> Combinar
                                </span>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`text-[11px] leading-snug block whitespace-pre-line ${
                                cell.isBold ? 'font-bold' : ''
                              } ${
                                isDarkBg && !isHovered ? 'text-white' : 'text-zinc-800'
                              }`}
                            >
                              {cell.text || (
                                <span className="text-zinc-300 italic text-[10px]">
                                  {canDrop ? '+ soltar' : 'vazio'}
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
        {sections.map((sec) => (
          <div
            key={sec.partPath}
            className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/70 p-3 space-y-2"
          >
            <div className="flex items-center justify-between text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-500">
              <span>{sec.label || zoneTitle}</span>
              <span>Editável</span>
            </div>
            <div className="space-y-2">{sec.blocks.map(renderDocxBlock)}</div>
          </div>
        ))}
      </div>
    );
  };

  const renderDocxCanvas = () => {
    const blocks = model.docxBlocks || [];
    const hasHeaders = Boolean(model.docxHeaders && model.docxHeaders.length > 0);
    const hasFooters = Boolean(model.docxFooters && model.docxFooters.length > 0);

    if (blocks.length === 0 && !hasHeaders && !hasFooters) {
      return (
        <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
          Nenhum parágrafo ou tabela detectável foi encontrado neste documento .docx.
        </div>
      );
    }

    return (
      <div className="p-3 sm:p-5 bg-[#F2F2EE] dark:bg-zinc-950/80 overflow-x-auto">
        <div className="mx-auto max-w-[820px] bg-white text-zinc-900 rounded-md border border-zinc-200/90 shadow-xs p-4 sm:p-7 space-y-4">
          {/* Word Header Zone */}
          {renderDocxSections(model.docxHeaders, 'Cabeçalho do Documento')}

          {/* Word Body Zone */}
          <div className="space-y-3">{blocks.map(renderDocxBlock)}</div>

          {/* Word Footer Zone */}
          {renderDocxSections(model.docxFooters, 'Rodapé do Documento')}
        </div>
      </div>
    );
  };

  const renderXlsxCanvas = () => {
    const sheets = model.xlsxSheets || [];
    if (sheets.length === 0) {
      return (
        <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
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
          <div className="px-4 py-2 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 overflow-x-auto">
            {sheets.map((s, idx) => (
              <button
                key={s.tableId}
                type="button"
                onClick={() => setActiveSheetIdx(idx)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                  idx === safeIdx
                    ? 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-950 dark:border-zinc-100'
                    : 'bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-950'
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
              <span className={`w-2 h-2 rounded-xs shrink-0 ${tableMeta.dot}`} />
              <span>
                Linha repetível {tb.templateRowIndex} &middot;{' '}
                <span className="font-mono tabular-nums">{datasetRows.length}</span> {tableMeta.unitLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <label className="text-[11px] text-zinc-600 dark:text-zinc-300 font-medium">
                Periodicidade:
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

        <div className="overflow-x-auto bg-white">
          <table className="w-full border-collapse text-xs text-zinc-900">
            <thead>
              <tr className="bg-zinc-100 border-b border-zinc-300 text-[10px] font-mono text-zinc-500">
                <th className="w-9 border-r border-zinc-300 py-1 text-center select-none">#</th>
                {Array.from({ length: sheet.colCount }).map((_, cIdx) => {
                  const colLetter = sheet.rows[0]?.[cIdx]?.colLetter || String.fromCharCode(65 + cIdx);
                  return (
                    <th
                      key={`col-h-${cIdx}`}
                      className="border-r border-zinc-300 py-1 px-2 text-center font-semibold select-none min-w-[96px]"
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
                  const previewSample = datasetRows.slice(0, 4);
                  const hiddenCount = Math.max(0, datasetRows.length - previewSample.length);

                  return (
                    <React.Fragment key={`xlsx-preview-${excelRowNum}`}>
                      {previewSample.map((dataRow, sampleIdx) => (
                        <tr
                          key={`xlsx-s-${sampleIdx}`}
                          className="border-b border-zinc-200 bg-blue-50/25"
                        >
                          <td className="border-r border-zinc-300 bg-zinc-50 text-center font-mono text-[10px] text-zinc-400 tabular-nums">
                            {excelRowNum + sampleIdx}
                          </td>
                          {rowCells.map((cell) => {
                            if (cell.isMergedSlave) return null;
                            const colBinding = tb.columnBindings[cell.col];
                            const val = colBinding
                              ? resolveColumnCellBindingValue(colBinding, dataRow)
                              : cell.text;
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
                            + {hiddenCount} linha(s) adicional(is) geradas no download
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }

                return (
                  <tr
                    key={`xlsx-row-${excelRowNum}`}
                    className={`border-b border-zinc-200 ${isRepeatingRow ? 'bg-zinc-50/90' : ''}`}
                  >
                    <td className="border-r border-zinc-300 bg-zinc-50 text-center font-mono text-[10px] text-zinc-400 select-none tabular-nums">
                      {excelRowNum}
                    </td>
                    {rowCells.map((cell) => {
                      if (cell.isMergedSlave) return null;
                      const scalarBinding = mapping.scalarBindings[cell.address];
                      const colBinding = isRepeatingRow && tb ? tb.columnBindings[cell.col] : undefined;
                      const hasColBinding = Boolean(colBinding && colBinding.keys.length > 0);
                      const isHovered = hoverAddress === cell.address;
                      const isDarkBg = isDarkHexColor(cell.fillHex);
                      const canDrop = Boolean(livePointerBlock);

                      return (
                        <td
                          key={cell.address}
                          rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                          colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                          style={
                            cell.fillHex && !isHovered && !scalarBinding && !hasColBinding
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
                            }
                          }}
                          className={`border-r border-zinc-200 px-2 py-1.5 align-top transition-colors ${
                            isHovered
                              ? 'bg-blue-100/80 ring-2 ring-inset ring-blue-600'
                              : canDrop
                              ? 'cursor-pointer hover:bg-blue-50/70'
                              : ''
                          } ${
                            cell.align === 'center'
                              ? 'text-center'
                              : cell.align === 'right'
                              ? 'text-right'
                              : 'text-left'
                          }`}
                        >
                          {hasColBinding && colBinding && tb ? (
                            <div className="space-y-1">
                              {renderSnappedColumnChips(sheet.tableId, cell.col, colBinding, tb.rowMode)}
                              {canDrop && viewMode === 'blocks' && (
                                <span className="text-[9px] text-blue-700 font-medium inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5" /> Combinar
                                </span>
                              )}
                            </div>
                          ) : scalarBinding ? (
                            <div className="space-y-1">
                              {renderSnappedScalarChips(cell.address, cell.text, scalarBinding)}
                              {canDrop && viewMode === 'blocks' && (
                                <span className="text-[9px] text-blue-700 font-medium inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5" /> Combinar
                                </span>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`text-[11px] leading-snug block whitespace-pre-line ${
                                cell.isBold ? 'font-bold' : ''
                              } ${isDarkBg && !isHovered ? 'text-white' : 'text-zinc-800'}`}
                            >
                              {cell.text || (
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
    <section className="bg-white dark:bg-[#11141B] border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden flex flex-col">
      {/* Canvas Toolbar */}
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 flex flex-wrap items-center justify-between gap-3">
        {/* View Mode Switcher */}
        <div className="inline-flex items-center p-0.5 bg-zinc-200/70 dark:bg-zinc-800 rounded-md">
          <button
            type="button"
            onClick={() => setViewMode('blocks')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'blocks'
                ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Blocos</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'preview'
                ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Prévia Preenchida</span>
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mr-1 hidden sm:inline">
            {counts.total} tag(s)
          </span>

          {model.fileType === 'docx' && (
            <button
              type="button"
              onClick={() => setShowEmptyParagraphs((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                showEmptyParagraphs
                  ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="Exibir ou ocultar parágrafos em branco para inserir tags em qualquer linha"
            >
              {showEmptyParagraphs ? <EyeOff className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">Linhas vazias</span>
            </button>
          )}

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Desfazer</span>
          </button>

          <button
            type="button"
            onClick={onResetToAuto}
            title="Reaplicar detecção automática"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Auto</span>
          </button>

          <button
            type="button"
            onClick={onClearAll}
            disabled={counts.total === 0}
            title="Limpar todos os blocos"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/60 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Limpar</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSavingPromptOpen((prev) => !prev)}
            disabled={counts.total === 0}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
              justSaved
                ? 'bg-emerald-700 text-white'
                : 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90'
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
          className="px-4 py-2.5 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 text-xs"
        >
          <label htmlFor="save-mapping-name" className="font-semibold text-zinc-800 dark:text-zinc-200">
            Nome para reutilizar este template:
          </label>
          <input
            id="save-mapping-name"
            type="text"
            value={saveLabel}
            onChange={(e) => setSaveLabel(e.target.value)}
            placeholder="Ex: Plano Quinzenal E.E. Modelo"
            className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            autoFocus
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Confirmar
          </button>
          <button
            type="button"
            onClick={() => setIsSavingPromptOpen(false)}
            className="px-2.5 py-1.5 rounded-md text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 font-medium transition-colors cursor-pointer"
          >
            Cancelar
          </button>
        </form>
      )}

      {/* Saved Mapping Notice */}
      {restoredSavedLabel && (
        <div className="px-4 py-2 bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-300">
          <span className="flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
            <span>
              Mapeamento salvo restaurado: <strong>{restoredSavedLabel}</strong>
            </span>
          </span>
        </div>
      )}

      {/* Document / Spreadsheet Visual Surface */}
      <div className="flex-1 min-h-[420px]">
        {model.fileType === 'docx' ? renderDocxCanvas() : renderXlsxCanvas()}
      </div>

      {/* Subtle Footer Bar */}
      <div className="px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
        <span className="flex items-center gap-1.5">
          <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {livePointerBlock
              ? `Solte ou toque em qualquer campo para adicionar "${livePointerBlock.shortLabel}".`
              : 'Múltiplas tags no mesmo campo: arraste outro bloco e clique no separador (↵ / — / ␣).'}
          </span>
        </span>
        <span className="font-mono tabular-nums">
          {counts.scalarCount} fixo(s) &middot; {counts.columnCount} coluna(s)
        </span>
      </div>
    </section>
  );
}
