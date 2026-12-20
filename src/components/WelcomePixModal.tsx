import React, { useState, useEffect } from 'react';
import { X, Copy, Check, Heart, Sparkles, QrCode, ArrowRight } from 'lucide-react';
import QRCode from 'qrcode';
import { pixService } from '../features/pix/pixService';

export interface WelcomePixModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PIX_KEY = '3a23adc5-4506-4bf9-bfe6-ad119394853d';

export const WelcomePixModal: React.FC<WelcomePixModalProps> = ({ isOpen, onClose }) => {
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  const pixPayload = pixService.generatePayload({
    key: PIX_KEY,
    name: 'APOIO PROFESSOR',
    city: 'SAO PAULO',
    txtId: 'COXINHASUCO'
  });

  useEffect(() => {
    let isMounted = true;
    QRCode.toDataURL(pixPayload, {
      width: 260,
      margin: 1.5,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    })
      .then((url) => {
        if (isMounted) setQrCodeDataUrl(url);
      })
      .catch((err) => {
        console.error('Erro ao gerar QR Code Pix:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [pixPayload]);

  if (!isOpen) return null;

  const handleCopyKey = () => {
    try {
      navigator.clipboard.writeText(PIX_KEY);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2500);
    } catch {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2500);
    }
  };

  const handleCopyPayload = () => {
    try {
      navigator.clipboard.writeText(pixPayload);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 2500);
    } catch {
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 2500);
    }
  };

  const handleClose = () => {
    if (dontShowAgain) {
      try {
        localStorage.setItem('welcome_pix_dismissed', 'true');
      } catch (e) {
        console.error(e);
      }
    }
    onClose();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
    >
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
        
        {/* Header with warm festive gradient */}
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 p-5 sm:p-6 text-white relative shrink-0">
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/20 transition cursor-pointer"
            aria-label="Fechar pop-up"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-2xl shadow-inner shrink-0">
              🥟🥤
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold tracking-wide uppercase text-amber-100 mb-1">
                <Sparkles className="w-3 h-3 text-amber-200" />
                Boas-Vindas ao Currículo Priorizado
              </div>
              <h2 id="welcome-modal-title" className="text-xl sm:text-2xl font-black tracking-tight leading-tight">
                Olá, Professor(a)!
              </h2>
            </div>
          </div>

          <p className="mt-3 text-sm font-medium text-amber-50/95 leading-relaxed bg-black/10 rounded-xl p-3 border border-white/10">
            &ldquo;Caso você acha que eu mereça uma coxinha e um suco&rdquo;
          </p>
        </div>

        {/* Content body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          
          <div className="text-center text-xs text-slate-600 dark:text-slate-300">
            Esse aplicativo foi desenvolvido e mantido com carinho para facilitar o seu planejamento pedagógico e otimizar suas aulas. Se o material te ajudou no dia a dia, qualquer apoio é muito bem-vindo! ❤️
          </div>

          {/* QR Code Card */}
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/80 flex flex-col items-center">
            <div className="bg-white p-3 rounded-2xl shadow-md border border-slate-200/80 mb-3 relative">
              {qrCodeDataUrl ? (
                <img
                  src={qrCodeDataUrl}
                  alt="QR Code Pix"
                  className="w-48 h-48 sm:w-52 sm:h-52 object-contain rounded-lg"
                />
              ) : (
                <div className="w-48 h-48 sm:w-52 sm:h-52 flex items-center justify-center bg-slate-100 rounded-lg text-slate-400">
                  <QrCode className="w-12 h-12 animate-pulse" />
                </div>
              )}
              <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-[10px] font-extrabold uppercase px-3 py-0.5 rounded-full shadow-xs flex items-center gap-1 shrink-0 whitespace-nowrap">
                <Check className="w-3 h-3" /> Pix Oficial
              </div>
            </div>

            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-2">
              Aponte a câmera do aplicativo do seu banco para escanear
            </span>
          </div>

          {/* Pix Key Display & Copy Action */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Chave Pix (Aleatória / Copiar e Colar):
            </label>
            
            <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <code className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 truncate flex-1 select-all">
                {PIX_KEY}
              </code>
              <button
                type="button"
                onClick={handleCopyKey}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer active:scale-95"
              >
                {copiedKey ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-white" />
                    <span>Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Chave</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyPayload}
              className="w-full py-2 px-3 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 rounded-xl text-xs font-bold border border-amber-200 dark:border-amber-800/60 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedPayload ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Código Copia e Cola Copiado com Sucesso!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Copiar Código Pix Completo (Copia e Cola)</span>
                </>
              )}
            </button>
          </div>

          {/* Checkbox: Don't show again */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="dontShowAgain"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer"
            />
            <label htmlFor="dontShowAgain" className="text-xs text-slate-500 dark:text-slate-400 cursor-pointer select-none">
              Não exibir esta mensagem automaticamente ao abrir
            </label>
          </div>

        </div>

        {/* Footer actions */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 gap-3">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
            <span>Gratidão pelo apoio!</span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="px-5 py-2.5 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-md cursor-pointer active:scale-95"
          >
            <span>Acessar Plataforma</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>
    </div>
  );
};
