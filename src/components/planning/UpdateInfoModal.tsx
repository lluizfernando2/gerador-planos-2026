import React from 'react';
import { Sparkles, X } from 'lucide-react';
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
                <div className="p-2 bg-emerald-100 rounded-lg text-emerald-700">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 text-base">Status de Atualizações</h3>
                  <p className="text-2xs text-gray-400">Contador de compilações do aplicativo</p>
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

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-900 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Atualização Atual:</span>
                <span className="text-base font-extrabold text-emerald-800 bg-white px-2.5 py-0.5 rounded border border-emerald-200 shadow-2xs">
                  #{updateCount}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-emerald-200/60 text-xs">
                <span className="text-emerald-700 font-medium">Última Compilação:</span>
                <span className="font-bold text-emerald-900">{lastUpdateFormatted}</span>
              </div>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Este contador registra automaticamente cada nova melhoria, correção ou ajuste efetuado no código-fonte da aplicação.
            </p>

            <div className="flex flex-col gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={onSimulateUpdate}
                className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                Simular Nova Atualização (+1)
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 bg-gray-800 hover:bg-gray-900 text-white rounded-lg text-xs font-extrabold transition shadow-md cursor-pointer mt-1"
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
