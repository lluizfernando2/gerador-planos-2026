import React, { useState, useEffect } from 'react';
import { X, Copy, Check, QrCode } from 'lucide-react';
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
    txtId: 'COXINHASUCO',
  });

  useEffect(() => {
    let isMounted = true;
    QRCode.toDataURL(pixPayload, {
      width: 240,
      margin: 1.5,
      color: {
        dark: '#1A1A18',
        light: '#FFFFFF',
      },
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
    >
      <div className="relative w-full max-w-md bg-[var(--bg-card)] rounded-lg shadow-xl border border-[var(--border-subtle)] overflow-hidden max-h-[92vh] flex flex-col text-[var(--ink-primary)]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <h2 id="welcome-modal-title" className="text-base font-semibold tracking-tight">
            Apoie o projeto
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="ui-btn ui-btn-ghost w-8 px-0"
            aria-label="Fechar janela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto atelier-scroll space-y-4">
          <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
            Esta ferramenta é gratuita e mantida de forma independente para poupar horas do planejamento docente na rede estadual. Se ela ajudou na sua rotina — e você achar que vale uma coxinha e um suco — qualquer contribuição pelo Pix é muito bem-vinda.
          </p>

          {/* QR Code */}
          <div className="bg-[var(--bg-inset)] rounded-md p-4 border border-[var(--border-subtle)] flex flex-col items-center">
            <div className="paper-scope bg-white p-2.5 rounded-md border border-[var(--border-subtle)] mb-2.5">
              {qrCodeDataUrl ? (
                <img
                  src={qrCodeDataUrl}
                  alt="QR Code Pix"
                  className="w-44 h-44 object-contain"
                />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center bg-zinc-100 text-zinc-400">
                  <QrCode className="w-10 h-10 animate-pulse" />
                </div>
              )}
            </div>
            <span className="text-[11px] text-[var(--ink-muted)] text-center">
              Escaneie o QR Code no aplicativo do seu banco
            </span>
          </div>

          {/* Chave Pix */}
          <div className="space-y-2">
            <label className="ui-label mb-1">Chave Pix aleatória</label>

            <div className="flex items-center gap-2 bg-[var(--bg-elevated)] p-2 rounded-md border border-[var(--border-strong)]">
              <code className="text-xs font-mono text-[var(--ink-primary)] truncate flex-1 select-all">
                {PIX_KEY}
              </code>
              <button
                type="button"
                onClick={handleCopyKey}
                className="ui-btn ui-btn-primary shrink-0"
              >
                {copiedKey ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copiada</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyPayload}
              className="ui-btn ui-btn-secondary w-full h-9"
            >
              {copiedPayload ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                  <span>Código Pix copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
                  <span>Copiar código Pix (Copia e Cola)</span>
                </>
              )}
            </button>
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="rounded border-[var(--border-strong)] cursor-pointer"
            />
            <span>Não exibir automaticamente nas próximas visitas</span>
          </label>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[var(--bg-inset)] border-t border-[var(--border-subtle)] flex items-center justify-between shrink-0 gap-3">
          <span className="text-xs text-[var(--ink-muted)]">Obrigado pelo apoio.</span>
          <button
            type="button"
            onClick={handleClose}
            className="ui-btn ui-btn-primary"
          >
            Continuar
          </button>
        </div>
      </div>
    </div>
  );
};
