import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eraser,
  PenLine,
  Repeat,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_MULTI_TAG_SEPARATORS,
  ALL_PLAN_PERIODICITIES,
  applySmartTextInsertion,
  findColumnBlockDef,
  findScalarBlockDef,
  getBlockColorClasses,
  getDatasetForPeriodicity,
  getScalarBindingFields,
  getSeparatorFullLabel,
  getSeparatorShortLabel,
  interpolateInlineTags,
  MultiTagSeparator,
  PLAN_PERIODICITY_META,
  PlanPeriodicity,
  resolveColumnCellBindingValue,
  resolveScalarBindingValue,
  TemplatePlanContext,
  TemplateScalarKey,
  VisualColumnCellBinding,
  VisualInsertMode,
  VisualMappingState,
  VisualScalarBinding,
} from '../../features/templates';

export interface SelectedTemplateTarget {
  address: string;
  locationLabel: string;
  originalText: string;
  tableId?: string;
  rowIndex?: number;
  colIndex?: number;
}

export interface TemplateCellInspectorProps {
  target: SelectedTemplateTarget;
  mapping: VisualMappingState;
  activePeriodicity: PlanPeriodicity;
  previewContext: TemplatePlanContext | null;
  onClose: () => void;
  onChangeTextOverride: (address: string, text: string | null) => void;
  onAddQuickScalarTag: (address: string, fieldKey: TemplateScalarKey) => void;
  onRemoveScalarTag: (address: string, tagIndex: number) => void;
  onMoveScalarTag: (address: string, fromIdx: number, toIdx: number) => void;
  onUpdateScalarMeta: (
    address: string,
    patch: Partial<Pick<VisualScalarBinding, 'separator' | 'insertMode' | 'prefix' | 'suffix'>>
  ) => void;
  onRemoveTableColumnTag: (tableId: string, colIndex: number, keyIndex: number) => void;
  onMoveTableColumnTag: (tableId: string, colIndex: number, fromIdx: number, toIdx: number) => void;
  onUpdateTableColumnMeta: (
    tableId: string,
    colIndex: number,
    patch: Partial<Pick<VisualColumnCellBinding, 'separator' | 'prefix' | 'suffix'>>
  ) => void;
  onSetTableRepeatingRow: (tableId: string, rowIndex: number, rowMode: PlanPeriodicity) => void;
  onClearTableRepeating: (tableId: string) => void;
  onToggleTrimBlankRows: (tableId: string, trim: boolean) => void;
  onClearTargetAll: (target: SelectedTemplateTarget) => void;
}

const QUICK_SCALAR_TAGS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'escola', label: 'Escola' },
  { key: 'docente', label: 'Docente' },
  { key: 'disciplina', label: 'Disciplina' },
  { key: 'serie', label: 'Série' },
  { key: 'bimestre', label: 'Bimestre' },
  { key: 'periodo_letivo', label: 'Período' },
  { key: 'ano_letivo', label: 'Ano' },
];

export function TemplateCellInspector({
  target,
  mapping,
  activePeriodicity,
  previewContext,
  onClose,
  onChangeTextOverride,
  onAddQuickScalarTag,
  onRemoveScalarTag,
  onMoveScalarTag,
  onUpdateScalarMeta,
  onRemoveTableColumnTag,
  onMoveTableColumnTag,
  onUpdateTableColumnMeta,
  onSetTableRepeatingRow,
  onClearTableRepeating,
  onToggleTrimBlankRows,
  onClearTargetAll,
}: TemplateCellInspectorProps) {
  const hasTextOverride = Boolean(
    mapping.textOverrides && Object.prototype.hasOwnProperty.call(mapping.textOverrides, target.address)
  );
  const currentBaseText = hasTextOverride
    ? mapping.textOverrides![target.address]
    : target.originalText;

  const scalarBinding = mapping.scalarBindings[target.address];
  const scalarFields = scalarBinding ? getScalarBindingFields(scalarBinding) : [];

  const tableBinding = target.tableId ? mapping.tableBindings[target.tableId] : undefined;
  const isRepeatingRow = Boolean(
    tableBinding &&
      target.rowIndex !== undefined &&
      tableBinding.templateRowIndex === target.rowIndex
  );
  const colBinding =
    isRepeatingRow && tableBinding && target.colIndex !== undefined
      ? tableBinding.columnBindings[target.colIndex]
      : undefined;
  const colKeys = colBinding ? colBinding.keys.filter((k) => k !== 'ignore') : [];

  // Live resolved preview of this exact cell/paragraph
  const resolvedPreview = (() => {
    if (!previewContext) return currentBaseText || '—';
    if (colKeys.length > 0 && colBinding && tableBinding) {
      const sampleRows = getDatasetForPeriodicity(previewContext, tableBinding.rowMode);
      if (sampleRows.length === 0) return '—';
      return resolveColumnCellBindingValue(colBinding, sampleRows[0]);
    }
    if (scalarBinding && scalarFields.length > 0) {
      const val = resolveScalarBindingValue(scalarBinding, previewContext);
      const inserted = applySmartTextInsertion(currentBaseText, val, scalarBinding.insertMode);
      return interpolateInlineTags(inserted, previewContext);
    }
    return interpolateInlineTags(currentBaseText, previewContext) || '—';
  })();

  const isInsideTable =
    target.tableId !== undefined && target.rowIndex !== undefined && target.colIndex !== undefined;

  return (
    <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3.5 space-y-3 text-xs">
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--ink-primary)] text-[var(--bg-card)] font-mono text-[10px] font-bold tracking-wide uppercase">
            <PenLine className="w-3 h-3" />
            Inspetor de Campo
          </span>
          <span className="font-mono text-[11px] font-semibold text-[var(--ink-primary)] truncate">
            {target.locationLabel}
          </span>
          {isRepeatingRow && tableBinding && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${
                PLAN_PERIODICITY_META[tableBinding.rowMode].chip
              } ${PLAN_PERIODICITY_META[tableBinding.rowMode].chipBorder}`}
            >
              <Repeat className="w-2.5 h-2.5" />
              Linha Repetível ({PLAN_PERIODICITY_META[tableBinding.rowMode].label})
            </span>
          )}
          {hasTextOverride && (
            <span className="px-1.5 py-0.5 rounded bg-[var(--mark-soft)] text-[var(--mark-strong)] border border-[var(--mark-border)] font-mono text-[10px] font-semibold">
              Texto editado
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(hasTextOverride || scalarFields.length > 0 || colKeys.length > 0) && (
            <button
              type="button"
              onClick={() => onClearTargetAll(target)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-red-300 hover:text-red-700 dark:hover:text-red-400 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors cursor-pointer"
              title="Limpar edições e tags deste campo"
            >
              <Eraser className="w-3 h-3" />
              <span>Limpar campo</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
            title="Fechar inspetor (Esc)"
            aria-label="Fechar inspetor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main 2-Column Inspector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        {/* LEFT (7 cols): Direct Text Editor + Tag Composition */}
        <div className="xl:col-span-7 space-y-3">
          {/* Direct Inline Text / Expression Editor (hidden only when cell is exclusively a repeating column cell, though user can convert it!) */}
          {!isRepeatingRow || colKeys.length === 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-[var(--ink-primary)] text-[11px]">
                  Texto do campo (aceita texto livre e marcadores como{' '}
                  <code className="font-mono text-[var(--accent)]">{'{{escola}}'}</code>)
                </label>
                {hasTextOverride && (
                  <button
                    type="button"
                    onClick={() => onChangeTextOverride(target.address, null)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--mark)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Restaurar original
                  </button>
                )}
              </div>

              <textarea
                rows={2}
                value={currentBaseText}
                onChange={(e) => onChangeTextOverride(target.address, e.target.value)}
                placeholder="Digite texto fixo, rótulo (ex: Turma 6ºA —) ou insira {{marcadores}}..."
                className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] text-xs font-sans leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20 focus:border-[var(--accent)] resize-y"
              />

              {/* Quick Scalar Tag Pill Bar */}
              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)] mr-1">
                  + Tag rápida:
                </span>
                {QUICK_SCALAR_TAGS.map((qt) => (
                  <button
                    key={qt.key}
                    type="button"
                    onClick={() => onAddQuickScalarTag(target.address, qt.key)}
                    className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent)] text-[10px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                  >
                    + {qt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Snapped Scalar Tags Editor (Reorder, Prefix/Suffix, Separator, InsertMode) */}
          {scalarBinding && scalarFields.length > 0 && (
            <div className="p-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--ink-primary)]">
                  Blocos encaixados neste campo ({scalarFields.length})
                </span>
                <div className="inline-flex items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-[10px] font-semibold">
                  {(
                    [
                      { id: 'smart', label: 'Inteligente' },
                      { id: 'replace', label: 'Substituir' },
                      { id: 'append', label: 'Anexar' },
                    ] as { id: VisualInsertMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateScalarMeta(target.address, { insertMode: m.id })}
                      className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                        scalarBinding.insertMode === m.id
                          ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ordered Chips with Move Left / Right */}
              <div className="flex flex-wrap items-center gap-1.5">
                {scalarFields.map((fieldKey, idx) => {
                  const def = findScalarBlockDef(fieldKey);
                  const colors = getBlockColorClasses(def.category);
                  return (
                    <div
                      key={`insp-sc-${fieldKey}-${idx}`}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold ${colors.chip} ${colors.chipBorder}`}
                    >
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => onMoveScalarTag(target.address, idx, idx - 1)}
                          className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                          title="Mover para a esquerda"
                        >
                          <ArrowLeft className="w-2.5 h-2.5" />
                        </button>
                      )}
                      <span>{def.shortLabel}</span>
                      {idx < scalarFields.length - 1 && (
                        <button
                          type="button"
                          onClick={() => onMoveScalarTag(target.address, idx, idx + 1)}
                          className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                          title="Mover para a direita"
                        >
                          <ArrowRight className="w-2.5 h-2.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveScalarTag(target.address, idx)}
                        className="p-0.5 rounded hover:bg-black/10 cursor-pointer ml-0.5"
                        title={`Remover ${def.label}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Prefix / Suffix / Separator */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] font-mono text-[var(--ink-muted)] mb-0.5">
                    Prefixo
                  </label>
                  <input
                    type="text"
                    value={scalarBinding.prefix || ''}
                    onChange={(e) => onUpdateScalarMeta(target.address, { prefix: e.target.value })}
                    placeholder="Ex: Prof.: "
                    className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-[var(--ink-muted)] mb-0.5">
                    Separador entre tags
                  </label>
                  <select
                    value={scalarBinding.separator || 'dash'}
                    onChange={(e) =>
                      onUpdateScalarMeta(target.address, {
                        separator: e.target.value as MultiTagSeparator,
                      })
                    }
                    className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {ALL_MULTI_TAG_SEPARATORS.map((sep) => (
                      <option key={sep} value={sep}>
                        {getSeparatorShortLabel(sep)} · {getSeparatorFullLabel(sep)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-[var(--ink-muted)] mb-0.5">
                    Sufixo
                  </label>
                  <input
                    type="text"
                    value={scalarBinding.suffix || ''}
                    onChange={(e) => onUpdateScalarMeta(target.address, { suffix: e.target.value })}
                    placeholder="Ex:  (SEDUC-SP)"
                    className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Snapped Repeating Column Tags Editor */}
          {isRepeatingRow && tableBinding && colBinding && colKeys.length > 0 && target.tableId !== undefined && target.colIndex !== undefined && (
            <div className="p-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--ink-primary)]">
                  Colunas repetíveis combinadas nesta célula ({colKeys.length})
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  Repete a cada {PLAN_PERIODICITY_META[tableBinding.rowMode].unitLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {colKeys.map((colKey, idx) => {
                  const def = findColumnBlockDef(colKey, tableBinding.rowMode);
                  const colors = getBlockColorClasses(tableBinding.rowMode);
                  return (
                    <div
                      key={`insp-col-${colKey}-${idx}`}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold ${colors.chip} ${colors.chipBorder}`}
                    >
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onMoveTableColumnTag(target.tableId!, target.colIndex!, idx, idx - 1)
                          }
                          className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                          title="Mover para a esquerda"
                        >
                          <ArrowLeft className="w-2.5 h-2.5" />
                        </button>
                      )}
                      <span>{def.shortLabel}</span>
                      {idx < colKeys.length - 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onMoveTableColumnTag(target.tableId!, target.colIndex!, idx, idx + 1)
                          }
                          className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                          title="Mover para a direita"
                        >
                          <ArrowRight className="w-2.5 h-2.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onRemoveTableColumnTag(target.tableId!, target.colIndex!, idx)
                        }
                        className="p-0.5 rounded hover:bg-black/10 cursor-pointer ml-0.5"
                        title={`Remover ${def.label}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] font-mono text-[var(--ink-muted)] mb-0.5">
                    Prefixo em cada linha
                  </label>
                  <input
                    type="text"
                    value={colBinding.prefix || ''}
                    onChange={(e) =>
                      onUpdateTableColumnMeta(target.tableId!, target.colIndex!, {
                        prefix: e.target.value,
                      })
                    }
                    placeholder="Ex: Tema: "
                    className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-[var(--ink-muted)] mb-0.5">
                    Separador entre colunas
                  </label>
                  <select
                    value={colBinding.separator || 'newline'}
                    onChange={(e) =>
                      onUpdateTableColumnMeta(target.tableId!, target.colIndex!, {
                        separator: e.target.value as MultiTagSeparator,
                      })
                    }
                    className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {ALL_MULTI_TAG_SEPARATORS.map((sep) => (
                      <option key={sep} value={sep}>
                        {getSeparatorShortLabel(sep)} · {getSeparatorFullLabel(sep)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-[var(--ink-muted)] mb-0.5">
                    Sufixo em cada linha
                  </label>
                  <input
                    type="text"
                    value={colBinding.suffix || ''}
                    onChange={(e) =>
                      onUpdateTableColumnMeta(target.tableId!, target.colIndex!, {
                        suffix: e.target.value,
                      })
                    }
                    placeholder="Ex: ."
                    className="w-full px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT (5 cols): Table Row Controls + Live Output Preview */}
        <div className="xl:col-span-5 space-y-2.5">
          {/* Table Row Role Controls */}
          {isInsideTable && target.tableId && target.rowIndex !== undefined && (
            <div className="p-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
                  <Repeat className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Comportamento da Linha
                </span>
                {isRepeatingRow && tableBinding ? (
                  <button
                    type="button"
                    onClick={() => onClearTableRepeating(target.tableId!)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                    Tornar linha fixa
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onSetTableRepeatingRow(
                        target.tableId!,
                        target.rowIndex!,
                        tableBinding?.rowMode || activePeriodicity
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] text-[10px] font-semibold hover:brightness-95 transition cursor-pointer"
                  >
                    <Repeat className="w-2.5 h-2.5" />
                    Usar como linha modelo repetível
                  </button>
                )}
              </div>

              {isRepeatingRow && tableBinding && (
                <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--ink-secondary)]">Cadência da tabela:</span>
                    <select
                      value={tableBinding.rowMode}
                      onChange={(e) =>
                        onSetTableRepeatingRow(
                          target.tableId!,
                          tableBinding.templateRowIndex,
                          e.target.value as PlanPeriodicity
                        )
                      }
                      className="px-2 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-card)] text-[11px] font-semibold text-[var(--ink-primary)]"
                    >
                      {ALL_PLAN_PERIODICITIES.map((p) => (
                        <option key={p} value={p}>
                          {PLAN_PERIODICITY_META[p].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center gap-2 text-[11px] text-[var(--ink-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(tableBinding.trimTrailingBlankRows)}
                      onChange={(e) => onToggleTrimBlankRows(target.tableId!, e.target.checked)}
                      className="rounded border-[var(--border-strong)] text-[var(--accent)] focus:ring-[var(--accent)] cursor-pointer"
                    />
                    <span>Remover linhas em branco excedentes abaixo</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Live Output Preview Box */}
          <div className="p-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)]/70 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[var(--mark)]" />
                Resultado na exportação {isRepeatingRow ? '(1ª linha)' : ''}
              </span>
            </div>
            <div className="max-h-24 overflow-y-auto atelier-scroll text-[11px] text-[var(--ink-primary)] whitespace-pre-line leading-relaxed font-sans bg-[var(--bg-elevated)] px-2.5 py-1.5 rounded border border-[var(--border-subtle)]">
              {resolvedPreview}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
