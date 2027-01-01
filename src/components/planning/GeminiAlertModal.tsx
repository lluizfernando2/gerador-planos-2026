import React from 'react';
import { ExternalLink, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface GeminiAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GeminiAlertModal({ isOpen, onClose }: GeminiAlertModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gemini-modal-title"
        >
          <motion.div
            initial={{ scale: 0.97, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 8 }}
            className="bg-[var(--bg-card)] rounded-xl max-w-lg w-full overflow-hidden border border-[var(--border-subtle)] shadow-2xl text-[var(--ink-primary)]"
          >
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h2 id="gemini-modal-title" className="text-[20px] font-semibold tracking-[-0.02em]">
                Texto copiado para o Google Gemini
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-ghost w-11 px-0 shrink-0"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-[16px] text-[var(--ink-secondary)] leading-relaxed">
                As instruções com as habilidades e aulas desta semana já estão copiadas para gerar a atividade verificadora com gabarito.
              </p>

              <ol className="space-y-3 text-[16px] text-[var(--ink-primary)] list-decimal list-inside">
                <li>
                  <span className="font-semibold">Abra o Google Gemini</span>
                  <span className="block text-[14px] text-[var(--ink-secondary)] pl-5 mt-0.5">
                    Use o botão azul abaixo para abrir o assistente em uma nova aba.
                  </span>
                </li>
                <li>
                  <span className="font-semibold">Cole o texto (Ctrl + V) e envie</span>
                  <span className="block text-[14px] text-[var(--ink-secondary)] pl-5 mt-0.5">
                    Você receberá a atividade verificadora completa pronta para usar.
                  </span>
                </li>
              </ol>
            </div>

            <div className="bg-[var(--bg-inset)] px-6 py-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-secondary"
              >
                Fechar
              </button>
              <a
                href="https://gemini.google.com/app"
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="ui-btn ui-btn-primary"
              >
                <span>Abrir Google Gemini</span>
                <ExternalLink className="h-5 w-5" />
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
