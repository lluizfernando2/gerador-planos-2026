import React from 'react';
import { Sliders, X } from 'lucide-react';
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
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-xl shadow-2xl border border-gray-200 max-w-md w-full p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
                  <Sliders className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 text-base">Configurar Margens da Folha A4</h3>
                  <p className="text-2xs text-gray-400">Padrão em centímetros (cm) para impressão e exportação</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-100 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Ajuste manualmente as 4 margens da página A4. Estas configurações serão mantidas e aplicadas na visualização em tela, na cópia travada para o Google Docs, nas exportações em Word (.doc), HTML e PDF.
            </p>

            {/* Margins Inputs Grid */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
              <div>
                <label className="block text-2xs font-extrabold uppercase tracking-wide text-slate-700 mb-1">
                  Superior (cm)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="5"
                  value={marginSettings.top}
                  onChange={(e) => onChangeMargins((prev) => ({ ...prev, top: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none shadow-2xs"
                />
              </div>
              <div>
                <label className="block text-2xs font-extrabold uppercase tracking-wide text-slate-700 mb-1">
                  Inferior (cm)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="5"
                  value={marginSettings.bottom}
                  onChange={(e) => onChangeMargins((prev) => ({ ...prev, bottom: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none shadow-2xs"
                />
              </div>
              <div>
                <label className="block text-2xs font-extrabold uppercase tracking-wide text-slate-700 mb-1">
                  Esquerda (cm)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="5"
                  value={marginSettings.left}
                  onChange={(e) => onChangeMargins((prev) => ({ ...prev, left: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none shadow-2xs"
                />
              </div>
              <div>
                <label className="block text-2xs font-extrabold uppercase tracking-wide text-slate-700 mb-1">
                  Direita (cm)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="5"
                  value={marginSettings.right}
                  onChange={(e) => onChangeMargins((prev) => ({ ...prev, right: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none shadow-2xs"
                />
              </div>
            </div>

            {/* Presets */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-gray-700">Modelos Pré-definidos:</label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onChangeMargins({ top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 })}
                  className={`px-3 py-1.5 text-xs rounded-lg font-bold transition cursor-pointer border ${
                    marginSettings.top === 1.27 && marginSettings.left === 1.27
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  Econômica (1.27 cm)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMargins({ top: 2.0, bottom: 2.0, left: 2.0, right: 2.0 })}
                  className={`px-3 py-1.5 text-xs rounded-lg font-bold transition cursor-pointer border ${
                    marginSettings.top === 2.0 && marginSettings.left === 2.0
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  Padrão (2.0 cm)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMargins({ top: 2.5, bottom: 2.5, left: 3.0, right: 3.0 })}
                  className={`px-3 py-1.5 text-xs rounded-lg font-bold transition cursor-pointer border ${
                    marginSettings.top === 2.5 && marginSettings.left === 3.0
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  Norma ABNT (2.5 / 3.0 cm)
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-extrabold transition shadow-md cursor-pointer"
              >
                Confirmar e Aplicar
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
