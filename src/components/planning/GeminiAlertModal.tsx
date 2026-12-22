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
          className="fixed inset-0 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto"
        >
          <motion.div
            initial={{ scale: 0.97, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 8 }}
            className="bg-[var(--bg-card)] rounded-lg max-w-md w-full overflow-hidden border border-[var(--border-subtle)] shadow-xl text-[var(--ink-primary)]"
          >
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold tracking-tight">
                Prompt copiado para a área de transferência
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-ghost w-8 px-0 shrink-0"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                As instruções com as habilidades e aulas desta semana já estão copiadas para gerar a atividade verificadora e o gabarito alinhados ao Currículo Paulista.
              </p>

              <ol className="space-y-3 text-[13px] text-[var(--ink-primary)] list-decimal list-inside">
                <li>
                  <span className="font-medium">Abra o Google Gemini</span>
                  <span className="block text-xs text-[var(--ink-secondary)] pl-5 mt-0.5">
                    Use o botão abaixo para abrir o assistente em uma nova guia.
                  </span>
                </li>
                <li>
                  <span className="font-medium">Cole o texto com Ctrl+V e envie</span>
                  <span className="block text-xs text-[var(--ink-secondary)] pl-5 mt-0.5">
                    Você receberá a atividade verificadora completa com gabarito.
                  </span>
                </li>
              </ol>
            </div>

            <div className="bg-[var(--bg-inset)] px-6 py-3.5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-ghost"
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
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
