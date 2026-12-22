import React from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MarginSettings } from '../../types';

export interface MarginSettingsModalProps {
  isOpen: boolean;
  marginSettings: MarginSettings;
  onChangeMargins: React.Dispatch<React.SetStateAction<MarginSettings>>;
  onClose: () => void;
}

export function MarginSettingsModal({
  isOpen,
  marginSettings,
  onChangeMargins,
  onClose,
}: MarginSettingsModalProps) {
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
              <h3 className="text-base font-semibold tracking-tight">Margens da folha A4</h3>
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-ghost w-8 px-0"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                Defina as quatro margens em centímetros. Os valores são aplicados na visualização, na cópia para Google Docs e nas exportações em DOCX, HTML e PDF.
              </p>

              <div className="grid grid-cols-2 gap-3.5 bg-[var(--bg-inset)] p-4 rounded-md border border-[var(--border-subtle)]">
                {(
                  [
                    { key: 'top', label: 'Superior (cm)' },
                    { key: 'bottom', label: 'Inferior (cm)' },
                    { key: 'left', label: 'Esquerda (cm)' },
                    { key: 'right', label: 'Direita (cm)' },
                  ] as const
                ).map(({ key, label }) => (
                  <div key={key}>
                    <label className="ui-label">{label}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="5"
                      value={marginSettings[key]}
                      onChange={(e) =>
                        onChangeMargins((prev) => ({
                          ...prev,
                          [key]: parseFloat(e.target.value) || 0,
                        }))
                      }
                      className="ui-input font-medium tabular-nums"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <span className="ui-label mb-1">Predefinições</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeMargins({ top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 })}
                    className={`ui-btn ${
                      marginSettings.top === 1.27 && marginSettings.left === 1.27
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'ui-btn-secondary'
                    }`}
                  >
                    Econômica (1,27 cm)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMargins({ top: 2.0, bottom: 2.0, left: 2.0, right: 2.0 })}
                    className={`ui-btn ${
                      marginSettings.top === 2.0 && marginSettings.left === 2.0
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'ui-btn-secondary'
                    }`}
                  >
                    Padrão (2,0 cm)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMargins({ top: 2.5, bottom: 2.5, left: 3.0, right: 3.0 })}
                    className={`ui-btn ${
                      marginSettings.top === 2.5 && marginSettings.left === 3.0
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'ui-btn-secondary'
                    }`}
                  >
                    ABNT (2,5 / 3,0 cm)
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-[var(--bg-inset)] border-t border-[var(--border-subtle)] flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-primary"
              >
                Concluir
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
