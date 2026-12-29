import React, { useState, useEffect } from 'react';
import { X, ChevronRight, ChevronLeft, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { MainTabId } from './AppLayout';

export interface GuidedTourProps {
  isOpen?: boolean;
  onClose?: () => void;
  onNavigateToTab?: (tab: MainTabId) => void;
}

export const TOUR_STEPS = [
  {
    id: 'step-plan',
    title: 'Gerar o plano de ensino em A4',
    description:
      'Escolha o ano letivo (2026 ou 2027), o nível de ensino, a disciplina e o bimestre. Em seguida clique no botão azul "Gerar plano".',
    details: [
      'A folha A4 aparece na tela pronta para conferência com o brasão oficial da SEDUC-SP.',
      'Você pode baixar em Word (.docx), baixar em PDF (.pdf) ou enviar direto para a impressora.',
    ],
    actionTab: 'plan-generator' as MainTabId,
  },
  {
    id: 'step-template',
    title: 'Preencher o modelo Word ou Excel da escola',
    description:
      'Se a sua escola usa uma folha ou planilha própria, abra a aba "Word e Excel" e envie o arquivo .docx ou .xlsx.',
    details: [
      'O sistema reconhece os campos e preenche automaticamente com as aulas do currículo.',
      'Ao terminar, devolve o seu próprio arquivo preenchido mantendo toda a formatação original.',
    ],
    actionTab: 'template-filler' as MainTabId,
  },
  {
    id: 'step-pdf',
    title: 'Criar e editar arquivos PDF',
    description:
      'Na aba "Editor de PDF", crie documentos novos com o conteúdo do plano ou abra um PDF do computador para preencher e alterar textos.',
    details: [
      'Preencha formulários em PDF automaticamente ou clique na página para escrever e corrigir trechos.',
      'Tudo é processado localmente no seu navegador, com total privacidade.',
    ],
    actionTab: 'pdf-editor' as MainTabId,
  },
];

export default function GuidedTour({
  isOpen = false,
  onClose,
  onNavigateToTab,
}: GuidedTourProps) {
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);

  const handleClose = () => {
    setCurrentStepIndex(0);
    onClose?.();
  };

  const currentStep = TOUR_STEPS[currentStepIndex];

  const handleNext = () => {
    if (currentStepIndex < TOUR_STEPS.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    } else {
      handleClose();
      onNavigateToTab?.('plan-generator');
    }
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
      else if (e.key === 'ArrowRight') handleNext();
      else if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentStepIndex]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="guided-tour-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18 }}
            className="bg-[var(--bg-card)] rounded-xl shadow-2xl border border-[var(--border-subtle)] max-w-xl w-full overflow-hidden text-[var(--ink-primary)]"
          >
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h2 id="guided-tour-title" className="text-[20px] font-semibold tracking-[-0.02em]">
                {currentStep.title}
              </h2>
              <button
                type="button"
                onClick={handleClose}
                className="ui-btn ui-btn-ghost w-11 px-0"
                aria-label="Fechar guia"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-[16px] text-[var(--ink-secondary)] leading-relaxed">
                {currentStep.description}
              </p>

              <ul className="space-y-3">
                {currentStep.details.map((detail, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-[16px] text-[var(--ink-primary)] leading-relaxed"
                  >
                    <CheckCircle2 className="h-5 w-5 text-[var(--success)] shrink-0 mt-1" />
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2 flex items-center justify-between border-t border-[var(--border-subtle)]">
                <span className="text-[14px] text-[var(--ink-muted)] tabular-nums">
                  Etapa {currentStepIndex + 1} de {TOUR_STEPS.length}
                </span>
                {onNavigateToTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateToTab(currentStep.actionTab);
                      handleClose();
                    }}
                    className="text-[16px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Ir para esta aba
                  </button>
                )}
              </div>
            </div>

            <div className="bg-[var(--bg-inset)] px-6 py-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleClose}
                className="ui-btn ui-btn-ghost"
              >
                Fechar
              </button>

              <div className="flex items-center gap-2">
                {currentStepIndex > 0 && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="ui-btn ui-btn-secondary"
                  >
                    <ChevronLeft className="h-5 w-5" />
                    <span>Anterior</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className="ui-btn ui-btn-primary"
                >
                  <span>{currentStepIndex < TOUR_STEPS.length - 1 ? 'Próximo' : 'Concluir'}</span>
                  {currentStepIndex < TOUR_STEPS.length - 1 && <ChevronRight className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
