import React from 'react';
import { Check, ExternalLink, Info, Sparkles } from 'lucide-react';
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
        >
          <motion.div
            initial={{ scale: 0.95, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 20 }}
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden border border-emerald-200 shadow-2xl relative"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-6 text-white relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 text-emerald-500/20 opacity-40">
                <Sparkles className="h-40 w-40" />
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                  <Check className="h-6 w-6 text-yellow-300" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-white">📋 Prompt Copiado com Sucesso!</h3>
                  <p className="text-xs text-emerald-100 font-medium">As instruções já estão na sua Área de Trabalho (Clipboard)</p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-6">
              <div className="bg-emerald-50/50 rounded-xl p-4 border border-emerald-100 text-xs text-emerald-950 font-semibold flex items-start gap-2.5">
                <Info className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  A Inteligência Artificial do Gemini usará essas instruções estruturadas para gerar avaliações, atividades e autoavaliações de alta precisão baseadas no seu plano de 2026.
                </span>
              </div>

              <div className="space-y-4">
                <h4 className="font-extrabold text-xs uppercase tracking-wider text-gray-400">
                  Como usar agora (Passo a Passo)
                </h4>

                <div className="space-y-3">
                  <div className="flex gap-3">
                    <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-emerald-700 shrink-0">1</div>
                    <div>
                      <p className="text-xs font-bold text-gray-800">Clique no botão verde abaixo</p>
                      <p className="text-2xs text-gray-400">Você será redirecionado em segurança para o site oficial do Gemini.</p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-emerald-700 shrink-0">2</div>
                    <div>
                      <p className="text-xs font-bold text-gray-800">Cole as instruções (Ctrl + V)</p>
                      <p className="text-2xs text-gray-400">Clique com o botão direito e escolha "Colar", ou segure na tela do celular e toque em "Colar".</p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-emerald-700 shrink-0">3</div>
                    <div>
                      <p className="text-xs font-bold text-gray-800">Envie a mensagem no chat</p>
                      <p className="text-2xs text-gray-400">O Gemini gerará sua atividade verificadora e o gabarito formatado em segundos!</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="bg-gray-50 px-6 py-4 border-t border-gray-100 flex flex-col sm:flex-row justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition cursor-pointer"
              >
                Fechar
              </button>
              <a
                href="https://gemini.google.com/app"
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="px-5 py-2.5 text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition shadow-md hover:shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Ir para o Gemini Agora</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
