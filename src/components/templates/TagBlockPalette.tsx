import React, { useMemo, useState } from 'react';
import { ChevronDown, Plus, Search, X } from 'lucide-react';
import {
  DRAGGABLE_BLOCKS,
  DraggableBlockDef,
  getBlockColorClasses,
  getDatasetForPeriodicity,
  getScalarBindingFields,
  PLAN_PERIODICITY_META,
  PlanPeriodicity,
  TemplatePlanContext,
  VisualMappingState,
} from '../../features/templates';

export const BLOCK_DRAG_MIME = 'application/x-curriculo-block';

export interface TagBlockPaletteProps {
  activePeriodicity: PlanPeriodicity;
  visualMapping: VisualMappingState;
  previewContext: TemplatePlanContext | null;
  activeBlock: DraggableBlockDef | null;
  compactMobile?: boolean;
  hasSelectedTarget?: boolean;
  onSelectActiveBlock: (block: DraggableBlockDef | null) => void;
  onDragStartBlock: (block: DraggableBlockDef) => void;
  onDragEndBlock: () => void;
}

const FRIENDLY_PERIOD_LABEL: Record<PlanPeriodicity, string> = {
  semanal: 'Por semana',
  'por-aula': 'Aula por aula',
  quinzenal: 'Por quinzena',
  mensal: 'Por mês',
  bimestral: 'Bimestral',
  semestral: 'Por semestre',
};

export function TagBlockPalette({
  activePeriodicity,
  visualMapping,
  previewContext,
  activeBlock,
  compactMobile = false,
  hasSelectedTarget = false,
  onSelectActiveBlock,
  onDragStartBlock,
  onDragEndBlock,
}: TagBlockPaletteProps) {
  const [query, setQuery] = useState('');

  const usageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.values(visualMapping.scalarBindings).forEach((b) => {
      getScalarBindingFields(b).forEach((fieldKey) => {
        const id = `scalar:${fieldKey}`;
        counts[id] = (counts[id] || 0) + 1;
      });
    });
    Object.values(visualMapping.tableBindings).forEach((tb) => {
      Object.values(tb.columnBindings).forEach((cellBinding) => {
        cellBinding.keys.forEach((colKey) => {
          if (colKey !== 'ignore') {
            const specificId = `col:${tb.rowMode}:${colKey}`;
            const genericId = `col:${colKey}`;
            counts[specificId] = (counts[specificId] || 0) + 1;
            counts[genericId] = (counts[genericId] || 0) + 1;
          }
        });
      });
    });
    return counts;
  }, [visualMapping]);

  const effectiveTableMode: PlanPeriodicity =
    activePeriodicity === 'bimestral' ? 'semanal' : activePeriodicity;

  const q = query.trim().toLowerCase();
  const matchesQuery = (block: DraggableBlockDef) => {
    if (!q) return true;
    return (
      block.label.toLowerCase().includes(q) ||
      block.shortLabel.toLowerCase().includes(q) ||
      block.description.toLowerCase().includes(q) ||
      block.key.toLowerCase().includes(q)
    );
  };

  const headerBlocks = useMemo(() => {
    const idBlocks = DRAGGABLE_BLOCKS.filter((b) => b.category === 'identificacao');
    const bimesterBlock = DRAGGABLE_BLOCKS.find((b) => b.id === 'scalar:bimestre');
    const base = bimesterBlock
      ? [...idBlocks.slice(0, 4), bimesterBlock, ...idBlocks.slice(4)]
      : idBlocks;
    return base.filter(matchesQuery);
  }, [q]);

  const tableBlocks = useMemo(
    () =>
      DRAGGABLE_BLOCKS.filter(
        (b) => b.kind === 'column' && b.category === effectiveTableMode && matchesQuery(b)
      ),
    [effectiveTableMode, q]
  );

  const extraScalarBlocks = useMemo(() => {
    const extras = DRAGGABLE_BLOCKS.filter(
      (b) =>
        b.kind === 'scalar' &&
        b.category !== 'identificacao' &&
        b.id !== 'scalar:bimestre' &&
        (b.category === activePeriodicity || b.category === 'bimestral')
    );
    return extras.filter(matchesQuery);
  }, [activePeriodicity, q]);

  const getSampleTooltip = (block: DraggableBlockDef): string => {
    if (!previewContext) return block.description;
    if (block.kind === 'scalar') {
      const val = previewContext.scalars[block.key as keyof typeof previewContext.scalars];
      return val ? `${block.description}. Ex.: ${val.slice(0, 64)}` : block.description;
    }
    const mode = block.recommendedRowMode || effectiveTableMode;
    const sampleRows = getDatasetForPeriodicity(previewContext, mode);
    return `${block.description} (${sampleRows.length} linha(s) na divisão ${PLAN_PERIODICITY_META[mode].label})`;
  };

  const getUsageCount = (block: DraggableBlockDef): number => {
    if (block.kind === 'scalar') {
      return usageCounts[`scalar:${block.key}`] || 0;
    }
    const mode = block.recommendedRowMode;
    if (mode) {
      return usageCounts[`col:${mode}:${block.key}`] || 0;
    }
    return usageCounts[`col:${block.key}`] || 0;
  };

  const renderBlockButton = (block: DraggableBlockDef) => {
    const colors = getBlockColorClasses(block.category);
    const isSelected = activeBlock?.id === block.id;
    const count = getUsageCount(block);

    return (
      <button
        key={block.id}
        type="button"
        draggable={!compactMobile}
        title={getSampleTooltip(block)}
        onDragStart={(e) => {
          e.dataTransfer.setData(BLOCK_DRAG_MIME, JSON.stringify(block));
          e.dataTransfer.effectAllowed = 'copy';
          onDragStartBlock(block);
        }}
        onDragEnd={() => onDragEndBlock()}
        onClick={() => onSelectActiveBlock(isSelected ? null : block)}
        className={`flex items-center justify-between gap-2 px-3 min-h-[44px] py-2 rounded-lg border text-left transition-colors cursor-pointer select-none ${colors.chip} ${colors.chipBorder} ${
          isSelected
            ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-card)]'
            : 'hover:border-[var(--accent)]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 text-[14px] font-semibold">
          <Plus className="w-4 h-4 opacity-80 shrink-0" />
          <span className="truncate">{block.shortLabel}</span>
        </span>
        {count > 0 && (
          <span
            className="tabular-nums text-[14px] font-semibold text-[var(--accent)] shrink-0"
            title={`Já usado ${count} vez(es) no documento`}
          >
            {count}×
          </span>
        )}
      </button>
    );
  };

  return (
    <section className={compactMobile ? 'space-y-4' : 'ui-panel p-5 space-y-4'}>
      {!compactMobile && (
        <div className="space-y-1 pb-3 border-b border-[var(--border-subtle)]">
          <h2 className="ui-panel-title">Campos para inserir</h2>
          <p className="text-[14px] text-[var(--ink-secondary)] leading-snug">
            {hasSelectedTarget
              ? 'Clique em um item abaixo para colocá-lo no espaço selecionado.'
              : 'Clique em qualquer célula da folha ao lado, ou escolha um campo abaixo e clique onde colocar.'}
          </p>
        </div>
      )}

      {activeBlock && !compactMobile && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[14px]">
          <span className="text-[var(--accent-strong)] font-medium leading-snug">
            Clique no espaço da folha para inserir:{' '}
            <strong className="font-semibold">{activeBlock.label}</strong>
          </span>
          <button
            type="button"
            onClick={() => onSelectActiveBlock(null)}
            className="ui-btn ui-btn-secondary px-3 shrink-0"
          >
            Cancelar
          </button>
        </div>
      )}

      <div className="relative">
        <label htmlFor="palette-search-input" className="sr-only">
          Buscar campo para inserir
        </label>
        <Search className="w-5 h-5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="palette-search-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar campo (ex: Escola, Habilidades)…"
          className="ui-input pl-10 pr-10"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            aria-label="Limpar busca"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div
        className={`space-y-5 overflow-y-auto atelier-scroll pr-1 ${
          compactMobile ? 'max-h-[52vh]' : 'max-h-[520px]'
        }`}
      >
        {headerBlocks.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-[16px] font-semibold text-[var(--ink-primary)]">
              Cabeçalho (dados fixos)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {headerBlocks.map(renderBlockButton)}
            </div>
          </div>
        )}

        {tableBlocks.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[var(--ink-primary)]">
                Colunas da tabela
              </h3>
              <span className="text-[14px] text-[var(--ink-muted)]">
                {FRIENDLY_PERIOD_LABEL[effectiveTableMode]}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {tableBlocks.map(renderBlockButton)}
            </div>
          </div>
        )}

        {extraScalarBlocks.length > 0 && (
          <details open={Boolean(q)} className="group pt-3 border-t border-[var(--border-subtle)]">
            <summary className="list-none flex items-center justify-between gap-2 py-2 text-[16px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer select-none">
              <span>Resumos do bimestre e datas</span>
              <ChevronDown className="w-5 h-5 transition-transform group-open:rotate-180 shrink-0" />
            </summary>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {extraScalarBlocks.map(renderBlockButton)}
            </div>
          </details>
        )}

        {headerBlocks.length === 0 && tableBlocks.length === 0 && extraScalarBlocks.length === 0 && (
          <div className="py-6 text-center text-[16px] text-[var(--ink-muted)]">
            Nenhum campo encontrado para &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>
    </section>
  );
}
