import React from 'react';
import { RotateCcw, SlidersHorizontal, Sparkles, Star } from 'lucide-react';
import { DEFAULT_PLAN_DISPLAY_OPTIONS, PlanDisplayOptions } from '../../types';
import { getPriorityExamForSegment } from '../../features/curriculum/prioritySkills';

export interface PlanDisplayOptionsPanelProps {
  options: PlanDisplayOptions;
  onChange: (next: PlanDisplayOptions) => void;
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  variant?: 'panel' | 'compact-bar';
}

interface ToggleItemDef {
  key: keyof PlanDisplayOptions;
  label: string;
  shortLabel: string;
  description: string;
  highlightAccent?: boolean;
}

const COMPACT_PLAN_OPTIONS: PlanDisplayOptions = {
  highlightPrioritySkills: true,
  includeSkillCodes: false,
  useTopicMarkersAndNumbering: true,
  includeVerificationActivities: true,
  showBloomReference: false,
  showStrategiesLegend: false,
  showCalendarDates: false,
  showReferences: false,
  showProvaPaulistaFarol: true,
};

function getToggleItems(examName: string): ToggleItemDef[] {
  return [
    {
      key: 'highlightPrioritySkills',
      label: `Destaque ${examName}`,
      shortLabel: examName,
      description: `Marca as habilidades prioritárias da avaliação externa`,
      highlightAccent: true,
    },
    {
      key: 'showProvaPaulistaFarol',
      label: 'Farol da Prova Paulista',
      shortLabel: 'Farol Prova Paulista',
      description: 'Inclui o quadro oficial de questões e conteúdos da Prova Paulista quando existir',
    },
    {
      key: 'includeSkillCodes',
      label: 'Códigos das habilidades (EF / EM)',
      shortLabel: 'Códigos',
      description: 'Mostra códigos como EF06MA02 e EM13MAT103',
    },
    {
      key: 'useTopicMarkersAndNumbering',
      label: 'Marcadores e numeração nos tópicos',
      shortLabel: 'Marcadores',
      description: 'Separa cada tópico com marcador (•) e numeração (1., 2., 3.)',
    },
    {
      key: 'includeVerificationActivities',
      label: 'Atividades verificadoras',
      shortLabel: 'Verificadoras',
      description: 'Insere paradas de verificação no bimestre',
    },
    {
      key: 'showBloomReference',
      label: 'Quadro Taxonomia de Bloom',
      shortLabel: 'Bloom',
      description: 'Tabela de verbos cognitivos no plano',
    },
    {
      key: 'showStrategiesLegend',
      label: 'Quadro de Estratégias (A-R)',
      shortLabel: 'Estratégias',
      description: 'Legenda completa das metodologias',
    },
    {
      key: 'showCalendarDates',
      label: 'Datas e feriados no cabeçalho',
      shortLabel: 'Datas',
      description: 'Lista completa de datas do bimestre',
    },
    {
      key: 'showReferences',
      label: 'Referências no final',
      shortLabel: 'Referências',
      description: 'Bloco de referências bibliográficas',
    },
  ];
}

export function PlanDisplayOptionsPanel({
  options,
  onChange,
  selectedSegment,
  variant = 'panel',
}: PlanDisplayOptionsPanelProps) {
  const examName = getPriorityExamForSegment(selectedSegment);
  const items = getToggleItems(examName);
  const activeCount = items.filter((item) => options[item.key]).length;

  const toggleKey = (key: keyof PlanDisplayOptions) => {
    onChange({
      ...options,
      [key]: !options[key],
    });
  };

  if (variant === 'compact-bar') {
    return (
      <section
        aria-label="Personalizar exibição do plano"
        className="ui-panel px-4 py-3 mb-4 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ink-primary)]">
            <SlidersHorizontal className="h-4 w-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>Mostrar ou ocultar no plano:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onChange(COMPACT_PLAN_OPTIONS)}
              className="ui-btn ui-btn-secondary min-h-[44px] px-3.5 py-1.5 text-[14px] font-semibold"
            >
              Plano enxuto
            </button>
            <button
              type="button"
              onClick={() => onChange(DEFAULT_PLAN_DISPLAY_OPTIONS)}
              className="ui-btn ui-btn-ghost min-h-[44px] px-3.5 py-1.5 text-[14px] font-semibold"
            >
              Mostrar tudo
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {items.map((item) => {
            const checked = Boolean(options[item.key]);
            const isPriorityPill = Boolean(item.highlightAccent);
            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => toggleKey(item.key)}
                title={item.description}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  checked
                    ? isPriorityPill
                      ? 'bg-[#FEF3C7] border-[#D97706] text-[#78350F]'
                      : 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--ink-muted)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                {isPriorityPill ? (
                  <Star className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
                    }`}
                  />
                )}
                <span>{item.shortLabel}</span>
                <span className="text-[13px] font-normal opacity-80">
                  {checked ? 'Ligado' : 'Desl.'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section className="ui-panel p-5 sm:p-6 space-y-4">
      <div className="ui-panel-header border-b border-[var(--border-subtle)] pb-3.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="ui-panel-title flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>O que mostrar no plano</span>
          </h2>
          <p className="text-[14px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
            {activeCount} de {items.length} itens ativos
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(COMPACT_PLAN_OPTIONS)}
          className="ui-btn ui-btn-secondary min-h-[44px] px-3.5 text-[14px] font-semibold inline-flex items-center gap-1.5"
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Plano enxuto</span>
        </button>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_PLAN_DISPLAY_OPTIONS)}
          className="ui-btn ui-btn-ghost min-h-[44px] px-3.5 text-[14px] font-semibold inline-flex items-center gap-1.5"
        >
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Mostrar tudo</span>
        </button>
      </div>

      <div className="divide-y divide-[var(--border-subtle)]">
        {items.map((item) => {
          const checked = Boolean(options[item.key]);
          const isPriority = Boolean(item.highlightAccent);
          return (
            <button
              key={item.key}
              type="button"
              role="switch"
              aria-checked={checked}
              onClick={() => toggleKey(item.key)}
              className="w-full min-h-[52px] py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--bg-inset)] rounded-lg px-2 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {isPriority && (
                    <Star
                      className="h-4 w-4 text-[#B45309] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-[15px] font-semibold text-[var(--ink-primary)] leading-snug">
                    {item.label}
                  </span>
                </div>
                <p className="text-[14px] text-[var(--ink-muted)] leading-snug mt-0.5">
                  {item.description}
                </p>
              </div>

              <span
                aria-hidden="true"
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                  checked
                    ? isPriority
                      ? 'bg-[#D97706] border-[#B45309]'
                      : 'bg-[var(--accent)] border-[var(--accent)]'
                    : 'bg-[var(--bg-inset)] border-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    checked ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
