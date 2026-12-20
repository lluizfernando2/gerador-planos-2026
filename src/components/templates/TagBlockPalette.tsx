import React, { useMemo, useState } from 'react';
import { GripVertical, Layers, Plus, Search, X } from 'lucide-react';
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
      // Prioritize active periodicity + identificacao when searching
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
          ? [{ title: 'Identificação Geral', category: 'identificacao' as BlockCategory, blocks: idBlocks }]
          : []),
        ...(otherBlocks.length > 0
          ? [{ title: 'Outras Periodicidades', category: 'identificacao' as BlockCategory, blocks: otherBlocks }]
          : []),
      ];
    }

    if (selectedTab === 'recomendadas') {
      return [
        {
          title: `Tags do Plano ${activeMeta.label}`,
          category: activePeriodicity as BlockCategory,
          blocks: DRAGGABLE_BLOCKS.filter((b) => b.category === activePeriodicity),
        },
        {
          title: 'Identificação Geral',
          category: 'identificacao' as BlockCategory,
          blocks: DRAGGABLE_BLOCKS.filter((b) => b.category === 'identificacao'),
        },
      ];
    }

    if (selectedTab === 'identificacao') {
      return [
        {
          title: 'Identificação Geral',
          category: 'identificacao' as BlockCategory,
          blocks: DRAGGABLE_BLOCKS.filter((b) => b.category === 'identificacao'),
        },
      ];
    }

    const tabMeta = PLAN_PERIODICITY_META[selectedTab];
    return [
      {
        title: `Tags do Plano ${tabMeta.label}`,
        category: selectedTab as BlockCategory,
        blocks: DRAGGABLE_BLOCKS.filter((b) => b.category === selectedTab),
      },
    ];
  }, [activeMeta.label, activePeriodicity, query, selectedTab]);

  const getSampleTooltip = (block: DraggableBlockDef): string => {
    if (!previewContext) return block.description;
    if (block.kind === 'scalar') {
      const val = previewContext.scalars[block.key as keyof typeof previewContext.scalars];
      return val ? `${block.description} — Ex: ${val.slice(0, 52)}` : block.description;
    }
    const mode = block.recommendedRowMode || activePeriodicity;
    const sampleRows = getDatasetForPeriodicity(previewContext, mode);
    return `${block.description} (${sampleRows.length} linha(s) no modo ${PLAN_PERIODICITY_META[mode].label})`;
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
          : 'bg-white dark:bg-[#11141B] border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 space-y-3'
      }
    >
      {!compactMobile && (
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-4 h-4 text-zinc-700 dark:text-zinc-300 shrink-0" />
            <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
              Blocos de Tags
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap ${activeMeta.accentText}`}
          >
            <span className={`w-2 h-2 rounded-xs shrink-0 ${activeMeta.dot}`} />
            {activeMeta.label}
          </span>
        </div>
      )}

      {/* Active Click-to-Place Callout */}
      {activeBlock && !compactMobile && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs">
          <div className="min-w-0">
            <span className="font-semibold text-blue-950 dark:text-blue-100 block truncate">
              Inserindo: {activeBlock.label}
            </span>
            <span className="text-[11px] text-blue-700 dark:text-blue-300">
              Clique em quantos campos quiser no documento
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectActiveBlock(null)}
            className="p-1 rounded text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer shrink-0"
            aria-label="Cancelar inserção"
            title="Cancelar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Periodicity & Category Filter Strip */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedTab('recomendadas')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            selectedTab === 'recomendadas'
              ? 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-950 dark:border-zinc-100'
              : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100'
          }`}
        >
          <span className={`w-2 h-2 rounded-xs shrink-0 ${activeMeta.dot}`} />
          <span>Recomendadas</span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedTab('identificacao')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            selectedTab === 'identificacao'
              ? 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-950 dark:border-zinc-100'
              : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100'
          }`}
        >
          <span className="w-2 h-2 rounded-xs bg-zinc-500 shrink-0" />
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
                  : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100'
              }`}
            >
              <span className={`w-2 h-2 rounded-xs shrink-0 ${isSelected ? 'bg-white' : meta.dot}`} />
              <span>{meta.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar tag (ex: Escola, Quinzena, Habilidades)..."
          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
        />
      </div>

      {/* Grouped Tactile Blocks */}
      <div
        className={`space-y-3.5 overflow-y-auto pr-0.5 ${
          compactMobile ? 'max-h-[48vh]' : 'max-h-[340px]'
        }`}
      >
        {sections.map((section) => (
          <div key={section.title} className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              <span>{section.title}</span>
              <span className="font-mono tabular-nums text-[10px]">{section.blocks.length}</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {section.blocks.map((block) => {
                const colors = getBlockColorClasses(block.category);
                const isSelected = activeBlock?.id === block.id;
                const count = getUsageCount(block);
                const isTableCol = block.kind === 'column';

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
                    className={`group flex items-center justify-between gap-1.5 px-2.5 ${
                      compactMobile ? 'min-h-[44px] py-2.5' : 'py-2'
                    } rounded-md border text-left text-xs font-semibold transition-transform duration-150 ${
                      compactMobile ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                    } active:scale-[0.98] select-none ${colors.chip} ${colors.chipBorder} ${
                      isSelected
                        ? `ring-2 ${colors.ring} ring-offset-1 dark:ring-offset-[#11141B]`
                        : 'hover:brightness-[0.98] dark:hover:brightness-110'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {compactMobile ? (
                        <Plus className="w-3.5 h-3.5 opacity-60 shrink-0" />
                      ) : (
                        <GripVertical className="w-3.5 h-3.5 opacity-45 group-hover:opacity-90 shrink-0" />
                      )}
                      <span className="truncate">{block.shortLabel}</span>
                    </span>

                    <span className="flex items-center gap-1 shrink-0">
                      {isTableCol && (
                        <span
                          className="text-[9px] font-mono uppercase opacity-65"
                          title="Repete linhas na tabela"
                        >
                          tab
                        </span>
                      )}
                      {count > 0 && (
                        <span className="font-mono tabular-nums text-[10px] font-bold opacity-85">
                          {count}×
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {sections.length === 0 && (
          <div className="py-6 text-center text-xs text-zinc-400">
            Nenhuma tag encontrada para &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>

      {/* Concise Hint */}
      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
        Solte ou toque em mais de um bloco no mesmo campo para combinar tags com separador ajustável.
      </div>
    </section>
  );
}
