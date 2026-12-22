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

  // Count how many times each block key is placed across multi-tag scalar & repeating cells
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

  // Group 1: Cabeçalho (dados fixos)
  const headerBlocks = useMemo(() => {
    const idBlocks = DRAGGABLE_BLOCKS.filter((b) => b.category === 'identificacao');
    const bimesterBlock = DRAGGABLE_BLOCKS.find((b) => b.id === 'scalar:bimestre');
    const base = bimesterBlock ? [...idBlocks.slice(0, 4), bimesterBlock, ...idBlocks.slice(4)] : idBlocks;
    return base.filter(matchesQuery);
  }, [q]);

  // Group 2: Colunas da tabela para a divisão atual
  const tableBlocks = useMemo(
    () =>
      DRAGGABLE_BLOCKS.filter(
        (b) => b.kind === 'column' && b.category === effectiveTableMode && matchesQuery(b)
      ),
    [effectiveTableMode, q]
  );

  // Collapsible extra summaries/dates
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
      return val ? `${block.description} — Ex: ${val.slice(0, 64)}` : block.description;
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
        className={`flex items-center justify-between gap-1.5 px-2.5 ${
          compactMobile ? 'min-h-[44px] py-2' : 'py-2'
        } rounded-md border text-left transition-colors cursor-pointer select-none ${colors.chip} ${colors.chipBorder} ${
          isSelected
            ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-card)]'
            : 'hover:brightness-[0.96] dark:hover:brightness-110'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0 text-xs font-medium">
          <Plus className="w-3.5 h-3.5 opacity-70 shrink-0" />
          <span className="truncate">{block.shortLabel}</span>
        </span>
        {count > 0 && (
          <span
            className="tabular-nums text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/15 shrink-0"
            title={`Já usado ${count} vez(es) no documento`}
          >
            {count}×
          </span>
        )}
      </button>
    );
  };

  return (
    <section
      className={
        compactMobile
          ? 'space-y-3'
          : 'ui-panel p-4 space-y-3'
      }
    >
      {!compactMobile && (
        <div className="space-y-1 pb-2.5 border-b border-[var(--border-subtle)]">
          <h2 className="ui-panel-title">Informações para inserir</h2>
          <p className="text-[11px] text-[var(--ink-secondary)] leading-snug">
            {hasSelectedTarget
              ? 'Clique em um item abaixo para colocá-lo no espaço selecionado.'
              : 'Clique primeiro em um espaço da folha ao lado, ou escolha um item abaixo.'}
          </p>
        </div>
      )}

      {/* Active click-to-place notice */}
      {activeBlock && !compactMobile && (
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs">
          <span className="text-[var(--accent-strong)] font-medium leading-snug">
            Agora clique no espaço do documento onde quer colocar:{' '}
            <strong className="font-semibold">{activeBlock.label}</strong>
          </span>
          <button
            type="button"
            onClick={() => onSelectActiveBlock(null)}
            className="ui-btn ui-btn-secondary h-7 px-2 text-[11px] shrink-0"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Simple search */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar informação (ex: Escola, Habilidades)…"
          className="ui-input pl-8 pr-7 py-1.5 text-xs"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            aria-label="Limpar busca"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 2 clear groups */}
      <div
        className={`space-y-4 overflow-y-auto atelier-scroll pr-1 ${
          compactMobile ? 'max-h-[48vh]' : 'max-h-[460px]'
        }`}
      >
        {headerBlocks.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
              Cabeçalho (dados fixos)
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {headerBlocks.map(renderBlockButton)}
            </div>
          </div>
        )}

        {tableBlocks.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
                Colunas da tabela
              </h3>
              <span className="text-[11px] text-[var(--ink-muted)]">
                {FRIENDLY_PERIOD_LABEL[effectiveTableMode]}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {tableBlocks.map(renderBlockButton)}
            </div>
          </div>
        )}

        {extraScalarBlocks.length > 0 && (
          <details open={Boolean(q)} className="group pt-2 border-t border-[var(--border-subtle)]">
            <summary className="list-none flex items-center justify-between gap-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer select-none">
              <span>Resumos do bimestre e outras opções</span>
              <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180 shrink-0" />
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {extraScalarBlocks.map(renderBlockButton)}
            </div>
          </details>
        )}

        {headerBlocks.length === 0 && tableBlocks.length === 0 && extraScalarBlocks.length === 0 && (
          <div className="py-6 text-center text-xs text-[var(--ink-muted)]">
            Nenhuma informação encontrada para &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>
    </section>
  );
}
