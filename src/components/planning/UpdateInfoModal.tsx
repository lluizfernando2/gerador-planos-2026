import React from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface UpdateInfoModalProps {
  isOpen: boolean;
  updateCount: number;
  lastUpdateFormatted: string;
  onSimulateUpdate: () => void;
  onClose: () => void;
}

export function UpdateInfoModal({
  isOpen,
  updateCount,
  lastUpdateFormatted,
  onSimulateUpdate,
  onClose,
}: UpdateInfoModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            className="bg-[var(--bg-card)] rounded-lg shadow-xl border border-[var(--border-subtle)] max-w-md w-full overflow-hidden text-[var(--ink-primary)]"
          >
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold tracking-tight">Versão do sistema</h3>
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-ghost w-8 px-0"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <dl className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-md divide-y divide-[var(--border-subtle)] text-xs">
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <dt className="text-[var(--ink-secondary)] font-medium">Versão atual</dt>
                  <dd className="font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                    #{updateCount}
                  </dd>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <dt className="text-[var(--ink-secondary)] font-medium">Última atualização</dt>
                  <dd className="font-medium text-[var(--ink-primary)] tabular-nums">
                    {lastUpdateFormatted}
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                Este registro acompanha localmente as atualizações de base curricular, correções e melhorias na geração de documentos.
              </p>
            </div>

            <div className="px-6 py-3.5 bg-[var(--bg-inset)] border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onSimulateUpdate}
                className="ui-btn ui-btn-secondary"
              >
                Registrar revisão (+1)
              </button>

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
