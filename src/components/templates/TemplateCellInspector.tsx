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
  { key: 'escola', label: 'Nome da escola' },
  { key: 'docente', label: 'Professor(a)' },
  { key: 'disciplina', label: 'Disciplina' },
  { key: 'serie', label: 'Ano / Série' },
  { key: 'bimestre', label: 'Bimestre' },
  { key: 'ano_letivo', label: 'Ano letivo' },
  { key: 'periodo_letivo', label: 'Período de datas' },
  { key: 'data_geracao', label: 'Data atual' },
];

const FIXED_SUMMARY_TAGS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'resumo_conteudos', label: 'Conteúdos do bimestre' },
  { key: 'resumo_habilidades', label: 'Habilidades do bimestre' },
  { key: 'resumo_objetivos', label: 'Objetivos do bimestre' },
  { key: 'resumo_estrategias', label: 'Estratégias do bimestre' },
  { key: 'resumo_avaliacoes', label: 'Avaliações do bimestre' },
  { key: 'data_trabalhos', label: 'Data de trabalhos' },
  { key: 'data_avaliacoes', label: 'Data de avaliações' },
  { key: 'data_saresp', label: 'Data SARESP' },
];

const FIXED_SEMESTER_TAGS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'semestre', label: 'Semestre' },
  { key: 'bimestres_incluidos', label: 'Bimestres marcados' },
  { key: 'resumo_semestral', label: 'Síntese semestral' },
];

const PERIODICITY_FRIENDLY_LABELS: Record<PlanPeriodicity, string> = {
  semanal: 'Por semana',
  'por-aula': 'Aula por aula',
  quinzenal: 'Por quinzena',
  mensal: 'Por mês',
  bimestral: 'Bimestral',
  semestral: 'Por semestre',
};

const PERIODICITY_SINGULAR_NOUN: Record<PlanPeriodicity, string> = {
  semanal: 'semana',
  'por-aula': 'aula',
  quinzenal: 'quinzena',
  mensal: 'mês',
  bimestral: 'bimestre',
  semestral: 'bimestre do semestre',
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

  const rawTableMode: PlanPeriodicity = tableBinding?.rowMode || activePeriodicity;
  const effectiveRowMode: PlanPeriodicity = rawTableMode === 'bimestral' ? 'semanal' : rawTableMode;

  const columnOptions = DRAGGABLE_BLOCKS.filter(
    (b) => b.kind === 'column' && b.category === effectiveRowMode
  );

  const resolvedPreview = (() => {
    if (!previewContext) return currentBaseText || 'Vazio';
    if (colKeys.length > 0 && colBinding && tableBinding) {
      const sampleRows = getDatasetForPeriodicity(previewContext, tableBinding.rowMode);
      if (sampleRows.length === 0) return 'Vazio';
      return resolveColumnCellBindingValue(colBinding, sampleRows[0]);
    }
    if (scalarBinding && scalarFields.length > 0) {
      const val = resolveScalarBindingValue(scalarBinding, previewContext);
      const inserted = applySmartTextInsertion(currentBaseText, val, scalarBinding.insertMode);
      return interpolateInlineTags(inserted, previewContext);
    }
    return interpolateInlineTags(currentBaseText, previewContext) || 'Vazio';
  })();

  const hasAnyChange = hasTextOverride || scalarFields.length > 0 || colKeys.length > 0;
  const shortOriginal =
    target.originalText.trim().length > 50
      ? `${target.originalText.trim().slice(0, 50)}…`
      : target.originalText.trim();

  const handleToggleColumnOption = (colKey: TemplateColumnKey) => {
    if (!isInsideTable || !target.tableId || target.rowIndex === undefined || target.colIndex === undefined) {
      return;
    }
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
    <section className="ui-panel p-5 space-y-5">
      {/* Cabeçalho acoplado na coluna lateral (não cobre o documento!) */}
      <div className="space-y-2 pb-3.5 border-b border-[var(--border-subtle)]">
        <div className="flex items-start justify-between gap-2">
          <h2 className="ui-panel-title">Editar espaço selecionado</h2>
          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-secondary px-3 shrink-0"
            title="Voltar à lista de campos (Esc)"
          >
            <X className="w-4 h-4" />
            <span>Fechar</span>
          </button>
        </div>

        <p className="text-[14px] text-[var(--ink-muted)] leading-snug">
          {target.locationLabel}
          {shortOriginal ? ` · Original: "${shortOriginal}"` : ''}
        </p>

        {hasAnyChange && (
          <button
            type="button"
            onClick={() => onClearTargetAll(target)}
            className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--pdf)] hover:underline cursor-pointer pt-1"
          >
            <Eraser className="w-4 h-4" />
            <span>Limpar tudo deste espaço</span>
          </button>
        )}
      </div>

      {/* Itens aplicados atualmente */}
      <div className="p-4 rounded-lg bg-[var(--bg-inset)] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[14px] font-semibold text-[var(--ink-primary)]">
            Conteúdo configurado aqui
          </span>
          {isRepeatingRow && tableBinding && (
            <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-[var(--accent)]">
              <Repeat className="w-4 h-4" />
              <span>Repete {PERIODICITY_FRIENDLY_LABELS[tableBinding.rowMode].toLowerCase()}</span>
            </span>
          )}
        </div>

        {colKeys.length > 0 && tableBinding && target.tableId && target.colIndex !== undefined ? (
          <div className="flex flex-wrap items-center gap-2">
            {colKeys.map((colKey, idx) => {
              const def = findColumnBlockDef(colKey, tableBinding.rowMode);
              const colors = getBlockColorClasses(tableBinding.rowMode);
              return (
                <span
                  key={`sel-col-${colKey}-${idx}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[14px] font-semibold ${colors.chip} ${colors.chipBorder}`}
                >
                  {colKeys.length > 1 && idx > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onMoveTableColumnTag(target.tableId!, target.colIndex!, idx, idx - 1)
                      }
                      className="p-1 rounded hover:bg-black/10 cursor-pointer"
                      aria-label={`Mover ${def.label} para a esquerda`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span>{def.label}</span>
                  {colKeys.length > 1 && idx < colKeys.length - 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onMoveTableColumnTag(target.tableId!, target.colIndex!, idx, idx + 1)
                      }
                      className="p-1 rounded hover:bg-black/10 cursor-pointer"
                      aria-label={`Mover ${def.label} para a direita`}
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveTableColumnTag(target.tableId!, target.colIndex!, idx)}
                    className="p-1 rounded hover:bg-black/10 cursor-pointer"
                    aria-label={`Remover ${def.label}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              );
            })}
          </div>
        ) : scalarFields.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {scalarFields.map((fieldKey, idx) => {
              const def = findScalarBlockDef(fieldKey);
              const colors = getBlockColorClasses(def.category);
              return (
                <span
                  key={`sel-sc-${fieldKey}-${idx}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[14px] font-semibold ${colors.chip} ${colors.chipBorder}`}
                >
                  {scalarFields.length > 1 && idx > 0 && (
                    <button
                      type="button"
                      onClick={() => onMoveScalarTag(target.address, idx, idx - 1)}
                      className="p-1 rounded hover:bg-black/10 cursor-pointer"
                      aria-label={`Mover ${def.label} para a esquerda`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span>{def.label}</span>
                  {scalarFields.length > 1 && idx < scalarFields.length - 1 && (
                    <button
                      type="button"
                      onClick={() => onMoveScalarTag(target.address, idx, idx + 1)}
                      className="p-1 rounded hover:bg-black/10 cursor-pointer"
                      aria-label={`Mover ${def.label} para a direita`}
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveScalarTag(target.address, idx)}
                    className="p-1 rounded hover:bg-black/10 cursor-pointer"
                    aria-label={`Remover ${def.label}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              );
            })}
          </div>
        ) : (
          <p className="text-[14px] text-[var(--ink-muted)]">
            Nenhum campo automático escolhido ainda. Selecione uma opção abaixo ou escreva um texto próprio.
          </p>
        )}

        <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1">
          <span className="text-[14px] font-semibold text-[var(--ink-secondary)] block">
            Prévia{isRepeatingRow ? ' (1ª linha)' : ''}:
          </span>
          <div className="max-h-24 overflow-y-auto atelier-scroll text-[14px] text-[var(--ink-primary)] whitespace-pre-line leading-relaxed">
            {resolvedPreview}
          </div>
        </div>
      </div>

      {/* Escolhas diretas de preenchimento */}
      {isInsideTable && target.tableId && target.rowIndex !== undefined ? (
        <div className="space-y-5">
          <div className="space-y-3">
            <div>
              <label htmlFor="inspector-row-mode" className="ui-label">
                Divisão automática desta tabela
              </label>
              <select
                id="inspector-row-mode"
                value={rawTableMode}
                onChange={(e) => {
                  const nextMode = e.target.value as PlanPeriodicity;
                  onSetTableRepeatingRow(target.tableId!, target.rowIndex!, nextMode);
                }}
                className="ui-input"
              >
                {ALL_PLAN_PERIODICITIES.map((p) => (
                  <option key={p} value={p}>
                    {PERIODICITY_FRIENDLY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
                Colunas que se repetem na tabela
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {columnOptions.map((block) => {
                  const isActive = colKeys.includes(block.key as TemplateColumnKey);
                  return (
                    <button
                      key={block.id}
                      type="button"
                      onClick={() => handleToggleColumnOption(block.key as TemplateColumnKey)}
                      className={`min-h-[44px] px-3 py-2 rounded-lg border text-[14px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer text-left ${
                        isActive
                          ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
                      }`}
                    >
                      {isActive ? (
                        <Check className="w-4 h-4 shrink-0" />
                      ) : (
                        <Plus className="w-4 h-4 shrink-0 text-[var(--accent)]" />
                      )}
                      <span className="truncate">{block.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[14px] text-[var(--ink-muted)] leading-snug">
                Esta linha serve de modelo e será repetida automaticamente para cada{' '}
                {PERIODICITY_SINGULAR_NOUN[effectiveRowMode]} do bimestre.
              </p>
            </div>
          </div>

          <details className="group pt-3 border-t border-[var(--border-subtle)]">
            <summary className="list-none flex items-center justify-between gap-2 py-2 text-[16px] font-semibold text-[var(--ink-primary)] cursor-pointer select-none">
              <span>Ou colocar dado fixo (escola, docente, resumo)</span>
              <ChevronDown className="w-5 h-5 transition-transform group-open:rotate-180 shrink-0" />
            </summary>
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[...FIXED_ID_TAGS, ...summaryButtons.slice(0, 6)].map((tag) => {
                const isActive = scalarFields.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => handleToggleScalarOption(tag.key)}
                    className={`min-h-[44px] px-3 py-2 rounded-lg border text-[14px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer text-left ${
                      isActive
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)] font-semibold'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
                    }`}
                  >
                    {isActive ? <Check className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0 text-[var(--accent)]" />}
                    <span className="truncate">{tag.label}</span>
                  </button>
                );
              })}
            </div>
          </details>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
              Dados da escola e da turma
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {FIXED_ID_TAGS.map((tag) => {
                const isActive = scalarFields.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => handleToggleScalarOption(tag.key)}
                    className={`min-h-[44px] px-3 py-2 rounded-lg border text-[14px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer text-left ${
                      isActive
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
                    }`}
                  >
                    {isActive ? <Check className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0 text-[var(--accent)]" />}
                    <span className="truncate">{tag.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <details className="group pt-3 border-t border-[var(--border-subtle)]">
            <summary className="list-none flex items-center justify-between gap-2 py-2 text-[16px] font-semibold text-[var(--ink-primary)] cursor-pointer select-none">
              <span>Resumos e datas do bimestre</span>
              <ChevronDown className="w-5 h-5 transition-transform group-open:rotate-180 shrink-0" />
            </summary>
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {summaryButtons.map((tag) => {
                const isActive = scalarFields.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => handleToggleScalarOption(tag.key)}
                    className={`min-h-[44px] px-3 py-2 rounded-lg border text-[14px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer text-left ${
                      isActive
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)] font-semibold'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
                    }`}
                  >
                    {isActive ? <Check className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0 text-[var(--accent)]" />}
                    <span className="truncate">{tag.label}</span>
                  </button>
                );
              })}
            </div>
          </details>
        </div>
      )}

      {/* Texto livre e opções avançadas */}
      <details className="group pt-3 border-t border-[var(--border-subtle)]">
        <summary className="list-none flex items-center justify-between gap-2 py-2 text-[16px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer select-none">
          <span>Digitar texto próprio ou ajustes</span>
          <ChevronDown className="w-5 h-5 transition-transform group-open:rotate-180 shrink-0" />
        </summary>

        <div className="mt-3 space-y-4">
          {(!isRepeatingRow || colKeys.length === 0) && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="inspector-free-text" className="ui-label mb-0">
                  Texto fixo deste espaço
                </label>
                {hasTextOverride && (
                  <button
                    type="button"
                    onClick={() => onChangeTextOverride(target.address, null)}
                    className="inline-flex items-center gap-1 text-[14px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Restaurar original</span>
                  </button>
                )}
              </div>
              <textarea
                id="inspector-free-text"
                rows={3}
                value={currentBaseText}
                onChange={(e) => onChangeTextOverride(target.address, e.target.value)}
                placeholder="Digite o texto desejado para este campo..."
                className="ui-input resize-y"
              />
            </div>
          )}

          {scalarBinding && scalarFields.length > 0 && (
            <div className="space-y-3">
              <div>
                <label htmlFor="inspector-scalar-prefix" className="ui-label">
                  Texto antes (ex: Prof.: )
                </label>
                <input
                  id="inspector-scalar-prefix"
                  type="text"
                  value={scalarBinding.prefix || ''}
                  onChange={(e) => onUpdateScalarMeta(target.address, { prefix: e.target.value })}
                  placeholder="Opcional"
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="inspector-scalar-mode" className="ui-label">
                  Como encaixar no texto
                </label>
                <select
                  id="inspector-scalar-mode"
                  value={scalarBinding.insertMode}
                  onChange={(e) =>
                    onUpdateScalarMeta(target.address, {
                      insertMode: e.target.value as VisualInsertMode,
                    })
                  }
                  className="ui-input"
                >
                  <option value="smart">Inteligente (mantém rótulo)</option>
                  <option value="replace">Substituir tudo</option>
                  <option value="append">Adicionar ao final</option>
                </select>
              </div>
              <div>
                <label htmlFor="inspector-scalar-sep" className="ui-label">
                  Separador entre itens
                </label>
                <select
                  id="inspector-scalar-sep"
                  value={scalarBinding.separator || 'dash'}
                  onChange={(e) =>
                    onUpdateScalarMeta(target.address, {
                      separator: e.target.value as MultiTagSeparator,
                    })
                  }
                  className="ui-input"
                >
                  {ALL_MULTI_TAG_SEPARATORS.map((sep) => (
                    <option key={sep} value={sep}>
                      {getSeparatorShortLabel(sep)} · {getSeparatorFullLabel(sep)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {isRepeatingRow &&
            tableBinding &&
            colBinding &&
            colKeys.length > 0 &&
            target.tableId &&
            target.colIndex !== undefined && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="inspector-col-prefix" className="ui-label">
                    Texto antes em cada linha
                  </label>
                  <input
                    id="inspector-col-prefix"
                    type="text"
                    value={colBinding.prefix || ''}
                    onChange={(e) =>
                      onUpdateTableColumnMeta(target.tableId!, target.colIndex!, {
                        prefix: e.target.value,
                      })
                    }
                    placeholder="Ex: Tema: "
                    className="ui-input"
                  />
                </div>
                <div>
                  <label htmlFor="inspector-col-sep" className="ui-label">
                    Separador entre itens
                  </label>
                  <select
                    id="inspector-col-sep"
                    value={colBinding.separator || 'newline'}
                    onChange={(e) =>
                      onUpdateTableColumnMeta(target.tableId!, target.colIndex!, {
                        separator: e.target.value as MultiTagSeparator,
                      })
                    }
                    className="ui-input"
                  >
                    {ALL_MULTI_TAG_SEPARATORS.map((sep) => (
                      <option key={sep} value={sep}>
                        {getSeparatorShortLabel(sep)} · {getSeparatorFullLabel(sep)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

          {isInsideTable && target.tableId && isRepeatingRow && tableBinding && (
            <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
              <label className="flex items-center gap-3 text-[14px] text-[var(--ink-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(tableBinding.trimTrailingBlankRows)}
                  onChange={(e) => onToggleTrimBlankRows(target.tableId!, e.target.checked)}
                  className="w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                />
                <span>Apagar linhas em branco que sobrarem abaixo</span>
              </label>

              <button
                type="button"
                onClick={() => onClearTableRepeating(target.tableId!)}
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--pdf)] hover:underline cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Não repetir linhas nesta tabela</span>
              </button>
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
