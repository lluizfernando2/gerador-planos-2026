import React, { useMemo, useState } from 'react';
import { Check, Copy, Search, X } from 'lucide-react';
import { TEMPLATE_TAG_CATALOG } from '../../features/templates';
import type { TagGuideEntry } from '../../features/templates';

export interface TemplateTagGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type CategoryFilter = 'all' | TagGuideEntry['category'];

const CATEGORY_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'identificacao', label: 'Identificação' },
  { id: 'semestral', label: 'Semestral' },
  { id: 'bimestral', label: 'Bimestral' },
  { id: 'mensal', label: 'Mensal' },
  { id: 'quinzenal', label: 'Quinzenal' },
  { id: 'semanas', label: 'Semanal' },
  { id: 'aulas', label: 'Por Aula' },
  { id: 'resumo', label: 'Resumos' },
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tag-guide-title"
    >
      <div className="w-full max-w-4xl max-h-[86vh] bg-[var(--bg-card)] rounded-lg border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
          <div>
            <h2
              id="tag-guide-title"
              className="text-base font-semibold text-[var(--ink-primary)] tracking-tight"
            >
              Guia de marcadores de template
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Arraste os blocos na área de edição, clique em qualquer célula para digitar marcadores ou insira-os diretamente no seu arquivo original.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer shrink-0"
            aria-label="Fechar guia de tags"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-6 py-3 border-b border-[var(--border-subtle)] flex flex-col gap-3 bg-[var(--bg-inset)]/60">
          <div className="flex items-center gap-1 overflow-x-auto atelier-scroll pb-0.5">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  category === tab.id
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-card)] border-[var(--ink-primary)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar marcador (ex: quinzena, semestre, habilidade)..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20 focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Table of Tags */}
        <div className="flex-1 overflow-y-auto atelier-scroll px-6 py-4">
          <div className="border border-[var(--border-subtle)] rounded-md overflow-hidden bg-[var(--bg-elevated)]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--ink-secondary)]">
                  <th className="py-2.5 px-3">Marcador</th>
                  <th className="py-2.5 px-3">Descrição</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Exemplo</th>
                  <th className="py-2.5 px-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filteredEntries.map((entry) => {
                  const isCopied = copiedTag === entry.tag;
                  return (
                    <tr
                      key={entry.tag}
                      className="hover:bg-[var(--bg-inset)]/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-[var(--accent)] whitespace-nowrap">
                        {entry.tag}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--ink-secondary)]">
                        <span className="font-semibold text-[var(--ink-primary)]">{entry.label}: </span>
                        {entry.description}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--ink-muted)] hidden sm:table-cell max-w-[180px] truncate">
                        {entry.example}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopyTag(entry.tag)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                            isCopied
                              ? 'bg-[var(--success-solid)] text-white border-[var(--success)]'
                              : 'bg-[var(--bg-card)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--bg-inset)]'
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
                    <td colSpan={4} className="py-8 text-center text-[var(--ink-muted)] text-xs">
                      Nenhum marcador encontrado para &ldquo;{search}&rdquo;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)] space-y-1">
            <p className="font-semibold text-[var(--ink-primary)]">
              Tabelas repetíveis nas 6 cadências (Word e Excel)
            </p>
            <p>
              Use <code className="font-mono text-[var(--accent)]">{'{{#semestres}}'}</code>,{' '}
              <code className="font-mono text-[var(--accent)]">{'{{#bimestres}}'}</code>,{' '}
              <code className="font-mono text-[var(--accent)]">{'{{#meses}}'}</code>,{' '}
              <code className="font-mono text-[var(--accent)]">{'{{#quinzenas}}'}</code>,{' '}
              <code className="font-mono text-[var(--accent)]">{'{{#semanas}}'}</code> ou{' '}
              <code className="font-mono text-[var(--accent)]">{'{{#aulas}}'}</code> na linha modelo, ou
              clique em qualquer linha da tabela no Inspetor e escolha <strong>Usar como linha modelo repetível</strong>.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[var(--border-subtle)] flex items-center justify-end bg-[var(--bg-inset)]/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-[var(--ink-primary)] text-[var(--bg-card)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
          >
            Fechar catálogo
          </button>
        </div>
      </div>
    </div>
  );
}
