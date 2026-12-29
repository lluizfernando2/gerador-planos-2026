import React from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface UpdateInfoModalProps {
  isOpen: boolean;
  updateCount: number;
  lastUpdateFormatted: string;
  onClose: () => void;
}

export function UpdateInfoModal({
  isOpen,
  updateCount,
  lastUpdateFormatted,
  onClose,
}: UpdateInfoModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="update-modal-title"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            className="bg-[var(--bg-card)] rounded-xl shadow-2xl border border-[var(--border-subtle)] max-w-md w-full overflow-hidden text-[var(--ink-primary)]"
          >
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h2 id="update-modal-title" className="text-[20px] font-semibold tracking-[-0.02em]">
                Versão do sistema
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-ghost w-11 px-0"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <dl className="bg-[var(--bg-inset)] rounded-lg divide-y divide-[var(--border-subtle)] text-[16px]">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <dt className="text-[var(--ink-secondary)] font-medium">Versão atual</dt>
                  <dd className="font-semibold text-[var(--ink-primary)] tabular-nums">
                    #{updateCount}
                  </dd>
                </div>
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <dt className="text-[var(--ink-secondary)] font-medium">Última atualização</dt>
                  <dd className="font-semibold text-[var(--ink-primary)] tabular-nums">
                    {lastUpdateFormatted}
                  </dd>
                </div>
              </dl>

              <p className="text-[14px] text-[var(--ink-secondary)] leading-relaxed">
                Todas as matrizes curriculares (2026 e 2027), modelos Word/Excel e o editor de PDF funcionam diretamente no seu navegador, sem enviar seus documentos para servidores externos.
              </p>
            </div>

            <div className="px-6 py-4 bg-[var(--bg-inset)] border-t border-[var(--border-subtle)] flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-primary"
              >
                Fechar
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
