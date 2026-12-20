import React, { useMemo, useState } from 'react';
import { Check, Copy, Search, X } from 'lucide-react';
import { TEMPLATE_TAG_CATALOG } from '../../features/templates';
import type { TagGuideEntry } from '../../features/templates';

export interface TemplateTagGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type CategoryFilter = 'all' | TagGuideEntry['category'];

const CATEGORY_TABS: { id: CategoryFilter; label: string; dot?: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'identificacao', label: 'Identificação', dot: 'bg-zinc-500' },
  { id: 'semestral', label: 'Semestral', dot: 'bg-violet-600' },
  { id: 'bimestral', label: 'Bimestral', dot: 'bg-blue-600' },
  { id: 'mensal', label: 'Mensal', dot: 'bg-teal-600' },
  { id: 'quinzenal', label: 'Quinzenal', dot: 'bg-amber-600' },
  { id: 'semanas', label: 'Semanal', dot: 'bg-emerald-600' },
  { id: 'aulas', label: 'Por Aula', dot: 'bg-rose-600' },
  { id: 'resumo', label: 'Resumos', dot: 'bg-blue-500' },
];

export function TemplateTagGuideModal({ isOpen, onClose }: TemplateTagGuideModalProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEMPLATE_TAG_CATALOG.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.tag.toLowerCase().includes(q) ||
        entry.label.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  if (!isOpen) return null;

  const handleCopyTag = (tag: string) => {
    const markCopied = () => {
      setCopiedTag(tag);
      window.setTimeout(() => setCopiedTag((prev) => (prev === tag ? null : prev)), 1800);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(tag).then(markCopied).catch(markCopied);
    } else {
      markCopied();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tag-guide-title"
    >
      <div className="w-full max-w-4xl max-h-[86vh] bg-white dark:bg-[#11141B] rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div>
            <h2
              id="tag-guide-title"
              className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50 tracking-tight"
            >
              Guia de Marcadores para Templates (.docx e .xlsx)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Você pode arrastar blocos visualmente sobre qualquer parte do documento ou inserir os marcadores diretamente no arquivo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            aria-label="Fechar guia de tags"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-col gap-3 bg-zinc-50/70 dark:bg-zinc-900/60">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  category === tab.id
                    ? 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-950 dark:border-zinc-100'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                {tab.dot && <span className={`w-2 h-2 rounded-xs shrink-0 ${tab.dot}`} />}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar marcador (ex: quinzena, semestre, habilidade)..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>
        </div>

        {/* Table of Tags */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  <th className="py-2.5 px-3">Marcador</th>
                  <th className="py-2.5 px-3">Descrição</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Exemplo</th>
                  <th className="py-2.5 px-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                {filteredEntries.map((entry) => {
                  const isCopied = copiedTag === entry.tag;
                  return (
                    <tr
                      key={entry.tag}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                        {entry.tag}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-700 dark:text-zinc-300">
                        <span className="font-semibold text-zinc-950 dark:text-zinc-100">{entry.label}: </span>
                        {entry.description}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-500 dark:text-zinc-400 hidden sm:table-cell max-w-[180px] truncate">
                        {entry.example}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopyTag(entry.tag)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            isCopied
                              ? 'bg-emerald-700 text-white'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                          }`}
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{isCopied ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-zinc-400 dark:text-zinc-500 text-xs">
                      Nenhum marcador encontrado para &ldquo;{search}&rdquo;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
            <p className="font-semibold text-zinc-900 dark:text-zinc-100">
              Tabelas repetíveis por periodicidade (Word e Excel)
            </p>
            <p>
              Use <code className="font-mono text-blue-700 dark:text-blue-400">{'{{#semestres}}'}</code>,{' '}
              <code className="font-mono text-blue-700 dark:text-blue-400">{'{{#meses}}'}</code>,{' '}
              <code className="font-mono text-blue-700 dark:text-blue-400">{'{{#quinzenas}}'}</code>,{' '}
              <code className="font-mono text-blue-700 dark:text-blue-400">{'{{#semanas}}'}</code> ou{' '}
              <code className="font-mono text-blue-700 dark:text-blue-400">{'{{#aulas}}'}</code> na linha modelo, ou
              simplesmente arraste os blocos coloridos diretamente para a tabela.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end bg-zinc-50/60 dark:bg-zinc-900/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
          >
            Fechar guia
          </button>
        </div>
      </div>
    </div>
  );
}
