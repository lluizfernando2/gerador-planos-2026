import React, { useMemo, useState } from 'react';
import { GripVertical, Plus, Repeat, Search, X } from 'lucide-react';
import {
  ALL_PLAN_PERIODICITIES,
  BlockCategory,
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
  onSelectActiveBlock: (block: DraggableBlockDef | null) => void;
  onDragStartBlock: (block: DraggableBlockDef) => void;
  onDragEndBlock: () => void;
}

type PaletteTab = 'recomendadas' | 'identificacao' | PlanPeriodicity;

export function TagBlockPalette({
  activePeriodicity,
  visualMapping,
  previewContext,
  activeBlock,
  compactMobile = false,
  onSelectActiveBlock,
  onDragStartBlock,
  onDragEndBlock,
}: TagBlockPaletteProps) {
  const [selectedTab, setSelectedTab] = useState<PaletteTab>('recomendadas');
  const [query, setQuery] = useState('');

  const activeMeta = PLAN_PERIODICITY_META[activePeriodicity];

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

  const sections = useMemo(() => {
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

    if (q) {
      const activeBlocks = DRAGGABLE_BLOCKS.filter(
        (b) => b.category === activePeriodicity && matchesQuery(b)
      );
      const idBlocks = DRAGGABLE_BLOCKS.filter(
        (b) => b.category === 'identificacao' && matchesQuery(b)
      );
      const otherBlocks = DRAGGABLE_BLOCKS.filter(
        (b) => b.category !== activePeriodicity && b.category !== 'identificacao' && matchesQuery(b)
      );
      return [
        ...(activeBlocks.length > 0
          ? [{ title: `Plano ${activeMeta.label}`, category: activePeriodicity as BlockCategory, blocks: activeBlocks }]
          : []),
        ...(idBlocks.length > 0
          ? [{ title: 'Identificação Institucional', category: 'identificacao' as BlockCategory, blocks: idBlocks }]
          : []),
        ...(otherBlocks.length > 0
          ? [{ title: 'Outras Cadências', category: 'identificacao' as BlockCategory, blocks: otherBlocks }]
          : []),
      ];
    }

    if (selectedTab === 'recomendadas') {
      return [
        {
          title: `Cadência ${activeMeta.label}`,
          category: activePeriodicity as BlockCategory,
          blocks: DRAGGABLE_BLOCKS.filter((b) => b.category === activePeriodicity),
        },
        {
          title: 'Identificação Institucional',
          category: 'identificacao' as BlockCategory,
          blocks: DRAGGABLE_BLOCKS.filter((b) => b.category === 'identificacao'),
        },
      ];
    }

    if (selectedTab === 'identificacao') {
      return [
        {
          title: 'Identificação Institucional',
          category: 'identificacao' as BlockCategory,
          blocks: DRAGGABLE_BLOCKS.filter((b) => b.category === 'identificacao'),
        },
      ];
    }

    const tabMeta = PLAN_PERIODICITY_META[selectedTab];
    return [
      {
        title: `Cadência ${tabMeta.label}`,
        category: selectedTab as BlockCategory,
        blocks: DRAGGABLE_BLOCKS.filter((b) => b.category === selectedTab),
      },
    ];
  }, [activeMeta.label, activePeriodicity, query, selectedTab]);

  const getSampleTooltip = (block: DraggableBlockDef): string => {
    if (!previewContext) return block.description;
    if (block.kind === 'scalar') {
      const val = previewContext.scalars[block.key as keyof typeof previewContext.scalars];
      return val ? `${block.description} — Ex: ${val.slice(0, 64)}` : block.description;
    }
    const mode = block.recommendedRowMode || activePeriodicity;
    const sampleRows = getDatasetForPeriodicity(previewContext, mode);
    return `${block.description} (${sampleRows.length} linha(s) na cadência ${PLAN_PERIODICITY_META[mode].label})`;
  };

  const getSampleSnippet = (block: DraggableBlockDef): string | null => {
    if (!previewContext) return null;
    if (block.kind === 'scalar') {
      const val = previewContext.scalars[block.key as keyof typeof previewContext.scalars];
      if (!val) return null;
      const firstLine = val.split('\n')[0].trim();
      return firstLine.length > 26 ? `${firstLine.slice(0, 26)}…` : firstLine;
    }
    const mode = block.recommendedRowMode || activePeriodicity;
    const rows = getDatasetForPeriodicity(previewContext, mode);
    return `${rows.length} ${PLAN_PERIODICITY_META[mode].unitLabel}`;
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

  return (
    <section
      className={
        compactMobile
          ? 'space-y-3'
          : 'editorial-panel rounded-lg p-4 space-y-3'
      }
    >
      {!compactMobile && (
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
          <h2 className="ui-panel-title truncate">Marcadores curriculares</h2>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${activeMeta.chip} ${activeMeta.chipBorder}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeMeta.dot}`} />
            {activeMeta.label}
          </span>
        </div>
      )}

      {/* Active Click-to-Place Callout */}
      {activeBlock && !compactMobile && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[var(--mark-soft)] border border-[var(--mark-border)] text-xs">
          <div className="min-w-0">
            <span className="font-semibold text-[var(--mark-strong)] block truncate">
              Modo carimbo ativo: {activeBlock.label}
            </span>
            <span className="text-[11px] text-[var(--mark-strong)]">
              Clique nos campos da folha para aplicar (Esc para sair)
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectActiveBlock(null)}
            className="p-1 rounded text-[var(--mark-strong)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Sair do modo carimbo"
            title="Sair do modo carimbo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Periodicity & Category Filter Strip */}
      <div className="flex items-center gap-1 overflow-x-auto atelier-scroll pb-1">
        <button
          type="button"
          onClick={() => setSelectedTab('recomendadas')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            selectedTab === 'recomendadas'
              ? 'bg-[var(--ink-primary)] text-[var(--bg-card)] border-[var(--ink-primary)]'
              : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeMeta.dot}`} />
          <span>Recomendadas</span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedTab('identificacao')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            selectedTab === 'identificacao'
              ? 'bg-[var(--ink-primary)] text-[var(--bg-card)] border-[var(--ink-primary)]'
              : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--ink-secondary)] shrink-0" />
          <span>Geral</span>
        </button>

        {ALL_PLAN_PERIODICITIES.map((p) => {
          const meta = PLAN_PERIODICITY_META[p];
          const isSelected = selectedTab === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setSelectedTab(p)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                isSelected
                  ? meta.activeTab
                  : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSelected ? 'bg-white' : meta.dot}`} />
              <span>{meta.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrar marcador (Escola, Quinzena, Habilidades)..."
          className="w-full pl-8 pr-7 py-1.5 text-xs rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20 focus:border-[var(--accent)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            aria-label="Limpar busca"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Grouped Tactile Typecase Blocks */}
      <div
        className={`space-y-3.5 overflow-y-auto atelier-scroll pr-1 ${
          compactMobile ? 'max-h-[48vh]' : 'max-h-[410px]'
        }`}
      >
        {sections.map((section) => (
          <div key={section.title} className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider font-semibold text-[var(--ink-muted)]">
              <span>{section.title}</span>
              <span className="tabular-nums">{section.blocks.length}</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {section.blocks.map((block) => {
                const colors = getBlockColorClasses(block.category);
                const isSelected = activeBlock?.id === block.id;
                const count = getUsageCount(block);
                const isTableCol = block.kind === 'column';
                const snippet = getSampleSnippet(block);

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
                    className={`group flex flex-col justify-between gap-1 px-2.5 ${
                      compactMobile ? 'min-h-[48px] py-2' : 'py-2'
                    } rounded-md border text-left transition-all duration-150 ${
                      compactMobile ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                    } active:scale-[0.98] select-none ${colors.chip} ${colors.chipBorder} ${
                      isSelected
                        ? `ring-2 ${colors.ring} ring-offset-1 ring-offset-[var(--bg-card)] shadow-xs`
                        : 'hover:brightness-[0.97] dark:hover:brightness-110'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="flex items-center gap-1.5 min-w-0 text-xs font-semibold">
                        {compactMobile ? (
                          <Plus className="w-3.5 h-3.5 opacity-65 shrink-0" />
                        ) : (
                          <GripVertical className="w-3.5 h-3.5 opacity-45 group-hover:opacity-90 shrink-0" />
                        )}
                        <span className="truncate">{block.shortLabel}</span>
                      </span>

                      <span className="flex items-center gap-1 shrink-0">
                        {isTableCol && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[9px] font-mono uppercase opacity-75 px-1 rounded bg-black/5 dark:bg-white/10"
                            title="Repete linhas automaticamente na tabela"
                          >
                            <Repeat className="w-2.5 h-2.5" />
                            tab
                          </span>
                        )}
                        {count > 0 && (
                          <span className="font-mono tabular-nums text-[10px] font-bold px-1 rounded bg-black/10 dark:bg-white/15">
                            {count}×
                          </span>
                        )}
                      </span>
                    </div>

                    {snippet && !compactMobile && (
                      <span className="text-[10px] opacity-70 truncate w-full pl-5 font-normal">
                        {snippet}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {sections.length === 0 && (
          <div className="py-6 text-center text-xs text-[var(--ink-muted)]">
            Nenhum marcador encontrado para &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>

      {/* Concise Editorial Footnote */}
      <div className="pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--ink-secondary)] leading-relaxed">
        <strong>Dica:</strong> clique em qualquer célula do documento para editar o texto diretamente, reordenar tags ou definir prefixos.
      </div>
    </section>
  );
}
