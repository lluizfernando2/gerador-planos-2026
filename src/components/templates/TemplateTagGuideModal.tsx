import React, { useMemo, useState } from 'react';
import { Check, Copy, Search, X } from 'lucide-react';
import { TEMPLATE_TAG_CATALOG } from '../../features/templates';
import type { TagGuideEntry } from '../../features/templates';

export interface TemplateTagGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type CategoryFilter = 'all' | TagGuideEntry['category'];

const CATEGORY_OPTIONS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Todas as categorias' },
  { id: 'identificacao', label: 'Identificação (escola, docente, disciplina)' },
  { id: 'semestral', label: 'Semestral' },
  { id: 'bimestral', label: 'Bimestral' },
  { id: 'mensal', label: 'Mensal' },
  { id: 'quinzenal', label: 'Quinzenal' },
  { id: 'semanas', label: 'Semanal' },
  { id: 'aulas', label: 'Por aula' },
  { id: 'resumo', label: 'Resumos do bimestre' },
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tag-guide-title"
    >
      <div className="w-full max-w-4xl max-h-[88vh] bg-[var(--bg-card)] rounded-xl border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden text-[var(--ink-primary)]">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 id="tag-guide-title" className="text-[20px] font-semibold tracking-[-0.02em]">
              Guia de marcadores para Word e Excel
            </h2>
            <p className="text-[14px] text-[var(--ink-secondary)]">
              Copie um marcador para colar diretamente no seu arquivo original, ou clique nas células da folha para preencher sem digitar códigos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-ghost w-11 px-0 shrink-0"
            aria-label="Fechar guia de marcadores"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 border-b border-[var(--border-subtle)] grid grid-cols-1 md:grid-cols-2 gap-3 bg-[var(--bg-inset)]">
          <div>
            <label htmlFor="tag-guide-category" className="ui-label">
              Categoria
            </label>
            <select
              id="tag-guide-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as CategoryFilter)}
              className="ui-input"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tag-guide-search" className="ui-label">
              Pesquisar marcador
            </label>
            <div className="relative">
              <Search className="w-5 h-5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="tag-guide-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ex: escola, habilidade, semana..."
                className="ui-input pl-10"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto atelier-scroll px-6 py-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[var(--border-subtle)] text-[14px] font-semibold text-[var(--ink-secondary)]">
                  <th className="py-3 pr-3">Marcador</th>
                  <th className="py-3 px-3">Descrição</th>
                  <th className="py-3 px-3 hidden sm:table-cell">Exemplo</th>
                  <th className="py-3 pl-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[14px]">
                {filteredEntries.map((entry) => {
                  const isCopied = copiedTag === entry.tag;
                  return (
                    <tr key={entry.tag} className="hover:bg-[var(--bg-inset)]/40 transition-colors">
                      <td className="py-3 pr-3 font-mono font-semibold text-[var(--accent)] whitespace-nowrap">
                        {entry.tag}
                      </td>
                      <td className="py-3 px-3 text-[var(--ink-secondary)]">
                        <span className="font-semibold text-[var(--ink-primary)]">{entry.label}: </span>
                        {entry.description}
                      </td>
                      <td className="py-3 px-3 text-[var(--ink-muted)] hidden sm:table-cell max-w-[200px] truncate">
                        {entry.example}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopyTag(entry.tag)}
                          className={`ui-btn ${isCopied ? 'ui-btn-success' : 'ui-btn-secondary'}`}
                        >
                          {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          <span>{isCopied ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[var(--ink-muted)] text-[16px]">
                      Nenhum marcador encontrado para &ldquo;{search}&rdquo;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[var(--border-subtle)] flex items-center justify-end bg-[var(--bg-inset)]">
          <button type="button" onClick={onClose} className="ui-btn ui-btn-primary">
            Fechar guia
          </button>
        </div>
      </div>
    </div>
  );
}
