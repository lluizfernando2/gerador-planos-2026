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

const PRESETS = [
  {
    id: 'economica',
    label: 'Econômica (1,27 cm)',
    values: { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 },
  },
  {
    id: 'padrao',
    label: 'Padrão (2,0 cm)',
    values: { top: 2.0, bottom: 2.0, left: 2.0, right: 2.0 },
  },
  {
    id: 'abnt',
    label: 'ABNT (2,5 / 3,0 cm)',
    values: { top: 2.5, bottom: 2.5, left: 3.0, right: 3.0 },
  },
] as const;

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
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="margins-modal-title"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            className="bg-[var(--bg-card)] rounded-xl shadow-2xl border border-[var(--border-subtle)] max-w-lg w-full overflow-hidden text-[var(--ink-primary)]"
          >
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <h2 id="margins-modal-title" className="text-[20px] font-semibold tracking-[-0.02em]">
                Margens da folha A4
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

            <div className="p-6 space-y-5">
              <p className="text-[16px] text-[var(--ink-secondary)] leading-relaxed">
                Defina as quatro margens em centímetros. Os valores são aplicados na visualização, no Word, no PDF e na impressão.
              </p>

              <div className="grid grid-cols-2 gap-4 bg-[var(--bg-inset)] p-4 rounded-lg">
                {(
                  [
                    { key: 'top', label: 'Superior (cm)' },
                    { key: 'bottom', label: 'Inferior (cm)' },
                    { key: 'left', label: 'Esquerda (cm)' },
                    { key: 'right', label: 'Direita (cm)' },
                  ] as const
                ).map(({ key, label }) => {
                  const inputId = `margin-input-${key}`;
                  return (
                    <div key={key}>
                      <label htmlFor={inputId} className="ui-label">
                        {label}
                      </label>
                      <input
                        id={inputId}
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
                  );
                })}
              </div>

              <div className="space-y-2">
                <span className="ui-label">Predefinições rápidas</span>
                <div role="group" aria-label="Predefinições de margem" className="ui-seg flex-col sm:flex-row">
                  {PRESETS.map((preset) => {
                    const isSelected =
                      marginSettings.top === preset.values.top &&
                      marginSettings.left === preset.values.left;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onChangeMargins({ ...preset.values })}
                        className="tabular-nums"
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[var(--bg-inset)] border-t border-[var(--border-subtle)] flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="ui-btn ui-btn-primary"
              >
                Aplicar e fechar
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
