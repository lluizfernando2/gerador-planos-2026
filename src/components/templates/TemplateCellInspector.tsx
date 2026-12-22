import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Eraser,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_MULTI_TAG_SEPARATORS,
  ALL_PLAN_PERIODICITIES,
  applySmartTextInsertion,
  DRAGGABLE_BLOCKS,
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
  TemplateColumnKey,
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
  onAddTableColumnTag: (
    tableId: string,
    rowIndex: number,
    colIndex: number,
    colKey: TemplateColumnKey,
    recommendedRowMode?: PlanPeriodicity
  ) => void;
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

const FIXED_ID_TAGS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'escola', label: 'Nome da Escola' },
  { key: 'docente', label: 'Professor(a)' },
  { key: 'disciplina', label: 'Disciplina' },
  { key: 'serie', label: 'Ano / Série' },
  { key: 'bimestre', label: 'Bimestre' },
  { key: 'ano_letivo', label: 'Ano Letivo' },
  { key: 'periodo_letivo', label: 'Período de Datas' },
  { key: 'data_geracao', label: 'Data Atual' },
];

const FIXED_SUMMARY_TAGS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'resumo_conteudos', label: 'Conteúdos do Bimestre' },
  { key: 'resumo_habilidades', label: 'Habilidades do Bimestre' },
  { key: 'resumo_objetivos', label: 'Objetivos do Bimestre' },
  { key: 'resumo_estrategias', label: 'Estratégias do Bimestre' },
  { key: 'resumo_avaliacoes', label: 'Avaliações do Bimestre' },
  { key: 'data_trabalhos', label: 'Data de Trabalhos' },
  { key: 'data_avaliacoes', label: 'Data de Avaliações' },
  { key: 'data_saresp', label: 'Data SARESP' },
];

const FIXED_SEMESTER_TAGS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'semestre', label: 'Semestre' },
  { key: 'bimestres_incluidos', label: 'Bimestres Marcados' },
  { key: 'resumo_semestral', label: 'Síntese Semestral' },
];

const PERIODICITY_FRIENDLY_LABELS: Record<PlanPeriodicity, string> = {
  semanal: 'Por Semana',
  'por-aula': 'Aula por Aula',
  quinzenal: 'Por Quinzena',
  mensal: 'Por Mês',
  bimestral: 'Bimestral',
  semestral: 'Por Semestre',
};

export function TemplateCellInspector({
  target,
  mapping,
  activePeriodicity,
  previewContext,
  onClose,
  onChangeTextOverride,
  onAddQuickScalarTag,
  onAddTableColumnTag,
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
  const colKeys: TemplateColumnKey[] = colBinding
    ? colBinding.keys.filter((k) => k !== 'ignore')
    : [];

  const isInsideTable =
    target.tableId !== undefined && target.rowIndex !== undefined && target.colIndex !== undefined;

  // Determine the periodicity used for repeating table column suggestions
  const rawTableMode: PlanPeriodicity = tableBinding?.rowMode || activePeriodicity;
  const effectiveRowMode: PlanPeriodicity = rawTableMode === 'bimestral' ? 'semanal' : rawTableMode;

  const columnOptions = DRAGGABLE_BLOCKS.filter(
    (b) => b.kind === 'column' && b.category === effectiveRowMode
  );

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

  const hasAnyChange = hasTextOverride || scalarFields.length > 0 || colKeys.length > 0;
  const shortOriginal =
    target.originalText.trim().length > 55
      ? `${target.originalText.trim().slice(0, 55)}…`
      : target.originalText.trim();

  const handleToggleColumnOption = (colKey: TemplateColumnKey) => {
    if (!isInsideTable || !target.tableId || target.rowIndex === undefined || target.colIndex === undefined) return;
    const existingIdx = colKeys.indexOf(colKey);
    if (existingIdx >= 0) {
      onRemoveTableColumnTag(target.tableId, target.colIndex, existingIdx);
    } else {
      onAddTableColumnTag(target.tableId, target.rowIndex, target.colIndex, colKey, effectiveRowMode);
    }
  };

  const handleToggleScalarOption = (fieldKey: TemplateScalarKey) => {
    const existingIdx = scalarFields.indexOf(fieldKey);
    if (existingIdx >= 0) {
      onRemoveScalarTag(target.address, existingIdx);
    } else {
      onAddQuickScalarTag(target.address, fieldKey);
    }
  };

  const summaryButtons =
    activePeriodicity === 'semestral'
      ? [...FIXED_SEMESTER_TAGS, ...FIXED_SUMMARY_TAGS]
      : FIXED_SUMMARY_TAGS;

  return (
    <div className="bg-[var(--bg-card)] px-4 py-4 space-y-4 text-xs">
      {/* Friendly Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)] tracking-tight">
            O que você quer colocar neste espaço?
          </h3>
          <p className="text-[11px] text-[var(--ink-muted)] truncate">
            {target.locationLabel}
            {shortOriginal ? ` · Texto original: "${shortOriginal}"` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasAnyChange && (
            <button
              type="button"
              onClick={() => onClearTargetAll(target)}
              className="ui-btn ui-btn-ghost h-7 px-2.5 text-[11px] text-[var(--ink-secondary)] hover:text-red-700 dark:hover:text-red-400"
              title="Remover tudo que foi colocado neste espaço"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Limpar este espaço</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-secondary h-7 px-2.5 text-[11px]"
            title="Fechar painel (Esc)"
          >
            <span>Fechar</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Currently Selected Items + Instant Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
        <div className="xl:col-span-7 p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">
              Colocado aqui agora:
            </span>
            {isRepeatingRow && tableBinding && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)]">
                <Repeat className="w-3 h-3" />
                Repete {PERIODICITY_FRIENDLY_LABELS[tableBinding.rowMode].toLowerCase()}
              </span>
            )}
          </div>

          {colKeys.length > 0 && tableBinding && target.tableId && target.colIndex !== undefined ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {colKeys.map((colKey, idx) => {
                const def = findColumnBlockDef(colKey, tableBinding.rowMode);
                const colors = getBlockColorClasses(tableBinding.rowMode);
                return (
                  <span
                    key={`sel-col-${colKey}-${idx}`}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold ${colors.chip} ${colors.chipBorder}`}
                  >
                    {colKeys.length > 1 && idx > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onMoveTableColumnTag(target.tableId!, target.colIndex!, idx, idx - 1)
                        }
                        className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                        title="Mover para a esquerda"
                        aria-label={`Mover ${def.label} para a esquerda`}
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                    )}
                    <span>{def.label}</span>
                    {colKeys.length > 1 && idx < colKeys.length - 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onMoveTableColumnTag(target.tableId!, target.colIndex!, idx, idx + 1)
                        }
                        className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                        title="Mover para a direita"
                        aria-label={`Mover ${def.label} para a direita`}
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveTableColumnTag(target.tableId!, target.colIndex!, idx)}
                      className="p-0.5 rounded hover:bg-black/10 cursor-pointer ml-0.5"
                      title={`Remover ${def.label}`}
                      aria-label={`Remover ${def.label}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          ) : scalarFields.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {scalarFields.map((fieldKey, idx) => {
                const def = findScalarBlockDef(fieldKey);
                const colors = getBlockColorClasses(def.category);
                return (
                  <span
                    key={`sel-sc-${fieldKey}-${idx}`}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold ${colors.chip} ${colors.chipBorder}`}
                  >
                    {scalarFields.length > 1 && idx > 0 && (
                      <button
                        type="button"
                        onClick={() => onMoveScalarTag(target.address, idx, idx - 1)}
                        className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                        title="Mover para a esquerda"
                        aria-label={`Mover ${def.label} para a esquerda`}
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                    )}
                    <span>{def.label}</span>
                    {scalarFields.length > 1 && idx < scalarFields.length - 1 && (
                      <button
                        type="button"
                        onClick={() => onMoveScalarTag(target.address, idx, idx + 1)}
                        className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                        title="Mover para a direita"
                        aria-label={`Mover ${def.label} para a direita`}
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveScalarTag(target.address, idx)}
                      className="p-0.5 rounded hover:bg-black/10 cursor-pointer ml-0.5"
                      title={`Remover ${def.label}`}
                      aria-label={`Remover ${def.label}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">
              Nada escolhido ainda. Clique em um dos botões abaixo para preencher automaticamente.
            </p>
          )}
        </div>

        <div className="xl:col-span-5 p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-1">
          <span className="text-[11px] font-semibold text-[var(--ink-secondary)] block">
            Como vai aparecer no documento{isRepeatingRow ? ' (1ª linha)' : ''}:
          </span>
          <div className="max-h-20 overflow-y-auto atelier-scroll text-xs text-[var(--ink-primary)] whitespace-pre-line leading-relaxed">
            {resolvedPreview}
          </div>
        </div>
      </div>

      {/* 1-CLICK VISUAL PICKER BUTTONS */}
      {isInsideTable && target.tableId && target.rowIndex !== undefined ? (
        <div className="space-y-4">
          {/* Block 1: Repeating Table Columns */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-primary)]">
                Preencher várias linhas da tabela automaticamente
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                <span>Divisão da tabela:</span>
                <select
                  value={rawTableMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as PlanPeriodicity;
                    onSetTableRepeatingRow(target.tableId!, target.rowIndex!, nextMode);
                  }}
                  className="px-2 py-1 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--ink-primary)] cursor-pointer"
                >
                  {ALL_PLAN_PERIODICITIES.map((p) => (
                    <option key={p} value={p}>
                      {PERIODICITY_FRIENDLY_LABELS[p]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              {columnOptions.map((block) => {
                const isActive = colKeys.includes(block.key as TemplateColumnKey);
                return (
                  <button
                    key={block.id}
                    type="button"
                    onClick={() => handleToggleColumnOption(block.key as TemplateColumnKey)}
                    className={`px-3 py-2 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
                    }`}
                  >
                    {isActive ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                    )}
                    <span>{block.shortLabel}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Ao clicar acima, esta linha vira modelo e será copiada automaticamente para cada{' '}
              {PLAN_PERIODICITY_META[effectiveRowMode].shortLabel.toLowerCase()} do bimestre.
            </p>
          </div>

          {/* Block 2: Fixed Single Data */}
          <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
            <span className="text-xs font-semibold text-[var(--ink-primary)] block">
              Ou colocar um dado fixo (aparece uma única vez aqui)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {FIXED_ID_TAGS.map((tag) => {
                const isActive = scalarFields.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => handleToggleScalarOption(tag.key)}
                    className={`px-2.5 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {isActive ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                    <span>{tag.label}</span>
                  </button>
                );
              })}
              {summaryButtons.slice(0, 6).map((tag) => {
                const isActive = scalarFields.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => handleToggleScalarOption(tag.key)}
                    className={`px-2.5 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {isActive ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                    <span>{tag.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Non-table paragraph: direct fixed choices */
        <div className="space-y-3.5">
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[var(--ink-primary)] block">
              Dados da escola e da turma
            </span>
            <div className="flex flex-wrap gap-2">
              {FIXED_ID_TAGS.map((tag) => {
                const isActive = scalarFields.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => handleToggleScalarOption(tag.key)}
                    className={`px-3 py-2 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
                    }`}
                  >
                    {isActive ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                    )}
                    <span>{tag.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
            <span className="text-xs font-semibold text-[var(--ink-primary)] block">
              Resumos e datas do bimestre
            </span>
            <div className="flex flex-wrap gap-1.5">
              {summaryButtons.map((tag) => {
                const isActive = scalarFields.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => handleToggleScalarOption(tag.key)}
                    className={`px-2.5 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {isActive ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                    <span>{tag.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Advanced / Free Text Section */}
      <details className="group pt-2 border-t border-[var(--border-subtle)]">
        <summary className="list-none flex items-center justify-between gap-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer select-none">
          <span>Digitar um texto próprio ou ajustes opcionais</span>
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180 shrink-0" />
        </summary>

        <div className="mt-3 space-y-3 pt-2">
          {/* Free text edit */}
          {(!isRepeatingRow || colKeys.length === 0) && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="ui-label mb-0">
                  Escrever ou editar o texto fixo deste espaço
                </label>
                {hasTextOverride && (
                  <button
                    type="button"
                    onClick={() => onChangeTextOverride(target.address, null)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Voltar ao texto original
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={currentBaseText}
                onChange={(e) => onChangeTextOverride(target.address, e.target.value)}
                placeholder="Digite um texto fixo se quiser alterar o rótulo deste espaço..."
                className="ui-input resize-y"
              />
            </div>
          )}

          {/* Optional prefix/suffix/separator for scalar bindings */}
          {scalarBinding && scalarFields.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="ui-label">Texto antes (ex: Prof.: )</label>
                <input
                  type="text"
                  value={scalarBinding.prefix || ''}
                  onChange={(e) => onUpdateScalarMeta(target.address, { prefix: e.target.value })}
                  placeholder="Opcional"
                  className="ui-input py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="ui-label">Texto depois</label>
                <input
                  type="text"
                  value={scalarBinding.suffix || ''}
                  onChange={(e) => onUpdateScalarMeta(target.address, { suffix: e.target.value })}
                  placeholder="Opcional"
                  className="ui-input py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="ui-label">Separador entre itens</label>
                <select
                  value={scalarBinding.separator || 'dash'}
                  onChange={(e) =>
                    onUpdateScalarMeta(target.address, {
                      separator: e.target.value as MultiTagSeparator,
                    })
                  }
                  className="ui-input py-1.5 text-xs"
                >
                  {ALL_MULTI_TAG_SEPARATORS.map((sep) => (
                    <option key={sep} value={sep}>
                      {getSeparatorShortLabel(sep)} · {getSeparatorFullLabel(sep)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="ui-label">Como encaixar no texto</label>
                <select
                  value={scalarBinding.insertMode}
                  onChange={(e) =>
                    onUpdateScalarMeta(target.address, {
                      insertMode: e.target.value as VisualInsertMode,
                    })
                  }
                  className="ui-input py-1.5 text-xs"
                >
                  <option value="smart">Inteligente</option>
                  <option value="replace">Substituir tudo</option>
                  <option value="append">Adicionar ao final</option>
                </select>
              </div>
            </div>
          )}

          {/* Optional prefix/suffix/separator for repeating column bindings */}
          {isRepeatingRow &&
            tableBinding &&
            colBinding &&
            colKeys.length > 0 &&
            target.tableId &&
            target.colIndex !== undefined && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="ui-label">Texto antes em cada linha</label>
                  <input
                    type="text"
                    value={colBinding.prefix || ''}
                    onChange={(e) =>
                      onUpdateTableColumnMeta(target.tableId!, target.colIndex!, {
                        prefix: e.target.value,
                      })
                    }
                    placeholder="Ex: Tema: "
                    className="ui-input py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="ui-label">Separador entre itens</label>
                  <select
                    value={colBinding.separator || 'newline'}
                    onChange={(e) =>
                      onUpdateTableColumnMeta(target.tableId!, target.colIndex!, {
                        separator: e.target.value as MultiTagSeparator,
                      })
                    }
                    className="ui-input py-1.5 text-xs"
                  >
                    {ALL_MULTI_TAG_SEPARATORS.map((sep) => (
                      <option key={sep} value={sep}>
                        {getSeparatorShortLabel(sep)} · {getSeparatorFullLabel(sep)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ui-label">Texto depois em cada linha</label>
                  <input
                    type="text"
                    value={colBinding.suffix || ''}
                    onChange={(e) =>
                      onUpdateTableColumnMeta(target.tableId!, target.colIndex!, {
                        suffix: e.target.value,
                      })
                    }
                    placeholder="Ex: ."
                    className="ui-input py-1.5 text-xs"
                  />
                </div>
              </div>
            )}

          {/* Repeating row options */}
          {isInsideTable && target.tableId && isRepeatingRow && tableBinding && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
              <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(tableBinding.trimTrailingBlankRows)}
                  onChange={(e) => onToggleTrimBlankRows(target.tableId!, e.target.checked)}
                  className="rounded border-[var(--border-strong)] cursor-pointer"
                />
                <span>Apagar linhas em branco que sobrarem abaixo</span>
              </label>

              <button
                type="button"
                onClick={() => onClearTableRepeating(target.tableId!)}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Não repetir linhas nesta tabela</span>
              </button>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
