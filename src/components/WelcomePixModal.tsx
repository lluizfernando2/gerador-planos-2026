import React, { useState, useEffect } from 'react';
import { X, Copy, Check, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { pixService } from '../features/pix/pixService';

export interface WelcomePixModalProps {
  isOpen: boolean;
  onClose: () => void;
  downloadCompleted?: boolean;
}

export const PIX_KEY = '3a23adc5-4506-4bf9-bfe6-ad119394853d';

export const WelcomePixModal: React.FC<WelcomePixModalProps> = ({
  isOpen,
  onClose,
  downloadCompleted = false,
}) => {
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);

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
        dark: '#0F172A',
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
    } catch {
      // ignore clipboard restriction
    }
    setCopiedKey(true);
    window.setTimeout(() => setCopiedKey(false), 2500);
  };

  const handleCopyPayload = () => {
    try {
      navigator.clipboard.writeText(pixPayload);
    } catch {
      // ignore clipboard restriction
    }
    setCopiedPayload(true);
    window.setTimeout(() => setCopiedPayload(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
    >
      <div className="relative w-full max-w-lg bg-[var(--bg-card)] rounded-xl shadow-2xl border border-[var(--border-subtle)] overflow-hidden max-h-[92vh] flex flex-col text-[var(--ink-primary)]">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <h2 id="welcome-modal-title" className="text-[20px] font-semibold tracking-[-0.02em]">
            Apoie o projeto
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-ghost w-11 px-0"
            aria-label="Fechar janela"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 overflow-y-auto atelier-scroll space-y-5">
          {downloadCompleted && (
            <div className="rounded-lg bg-[var(--success-soft)] border border-[var(--success-border)] px-4 py-3 text-[15px] font-medium text-[var(--success-strong)] leading-snug flex items-start gap-2.5">
              <Check className="w-5 h-5 shrink-0 mt-0.5 text-[var(--success)]" aria-hidden="true" />
              <span>
                Download iniciado! Se esta ferramenta ajudou no seu planejamento, considere apoiar o projeto via Pix.
              </span>
            </div>
          )}

          <p className="text-[16px] text-[var(--ink-secondary)] leading-relaxed">
            Esta ferramenta é gratuita e mantida de forma independente para poupar horas do planejamento docente na rede estadual. Se ela ajudou na sua rotina, qualquer contribuição pelo Pix é muito bem-vinda.
          </p>

          <div className="bg-[var(--bg-inset)] rounded-lg p-5 flex flex-col items-center gap-3">
            <div className="paper-scope bg-white p-3 rounded-lg">
              {qrCodeDataUrl ? (
                <img
                  src={qrCodeDataUrl}
                  alt="QR Code Pix"
                  className="w-44 h-44 object-contain"
                />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center bg-slate-100 text-slate-400">
                  <QrCode className="w-10 h-10" />
                </div>
              )}
            </div>
            <span className="text-[14px] text-[var(--ink-muted)] text-center">
              Escaneie o QR Code no aplicativo do seu banco
            </span>
          </div>

          <div className="space-y-3">
            <label htmlFor="pix-key-field" className="ui-label">
              Chave Pix aleatória
            </label>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                id="pix-key-field"
                type="text"
                readOnly
                value={PIX_KEY}
                className="ui-input tabular-nums select-all"
              />
              <button
                type="button"
                onClick={handleCopyKey}
                className="ui-btn ui-btn-primary shrink-0"
              >
                {copiedKey ? (
                  <>
                    <Check className="w-5 h-5" />
                    <span>Copiada</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-5 h-5" />
                    <span>Copiar chave</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyPayload}
              className="ui-btn ui-btn-secondary w-full"
            >
              {copiedPayload ? (
                <>
                  <Check className="w-5 h-5 text-[var(--success)]" />
                  <span>Código Pix copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-5 h-5 text-[var(--ink-secondary)]" />
                  <span>Copiar código Pix (Copia e Cola)</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="px-6 py-4 bg-[var(--bg-inset)] border-t border-[var(--border-subtle)] flex items-center justify-between shrink-0 gap-3">
          <span className="text-[14px] text-[var(--ink-muted)]">Obrigado pelo apoio.</span>
          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-primary"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
