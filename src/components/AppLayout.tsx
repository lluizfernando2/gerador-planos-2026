import React from 'react';
import { BookOpen, Files, FileSpreadsheet, HeartHandshake, History } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import type { AcademicYear } from '../types';

export type MainTabId = 'plan-generator' | 'specific-documents' | 'custom-template';

export interface AppLayoutProps {
  children: React.ReactNode;
  activeTab: MainTabId;
  setActiveTab: (tab: MainTabId) => void;
  selectedBimester?: string;
  weeksCount?: number;
  academicYear?: AcademicYear;
  onShowUpdateModal?: () => void;
  onShowPixModal?: () => void;
}

const NAV_ITEMS: ReadonlyArray<{
  id: MainTabId;
  label: string;
  mobileLabel: string;
  icon: typeof BookOpen;
  activeText: string;
  activeBar: string;
  activeBg: string;
}> = [
  {
    id: 'plan-generator',
    label: 'Plano de ensino',
    mobileLabel: 'Plano A4',
    icon: BookOpen,
    activeText: 'text-[var(--accent)]',
    activeBar: 'bg-[var(--accent-solid)]',
    activeBg: 'bg-[var(--accent-soft)]',
  },
  {
    id: 'specific-documents',
    label: 'Documentos específicos',
    mobileLabel: 'Docs SEDUC',
    icon: Files,
    activeText: 'text-[var(--warn-strong)]',
    activeBar: 'bg-[var(--warn-border)]',
    activeBg: 'bg-[var(--warn-soft)]',
  },
  {
    id: 'custom-template',
    label: 'Editar Template personalizado',
    mobileLabel: 'Templates',
    icon: FileSpreadsheet,
    activeText: 'text-[var(--success)]',
    activeBar: 'bg-[var(--success-solid)]',
    activeBg: 'bg-[var(--success-soft)]',
  },
];

export default function AppLayout({
  children,
  activeTab,
  setActiveTab,
  academicYear = '2027',
  onShowUpdateModal,
  onShowPixModal,
}: AppLayoutProps) {
  const handleNavClick = (id: MainTabId) => {
    setActiveTab(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      className="min-h-screen bg-[var(--bg-ground)] text-[var(--ink-primary)] flex flex-col"
      translate="no"
      lang="pt-BR"
    >
      <header className="sticky top-0 z-40 bg-[var(--bg-card)] border-b border-[var(--border-subtle)] shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-[68px] gap-2 sm:gap-3">
            <div className="flex items-center gap-3 lg:gap-6 min-w-0 flex-1 h-full">
              <button
                type="button"
                onClick={() => handleNavClick('plan-generator')}
                className="flex items-baseline gap-1.5 sm:gap-2 text-left cursor-pointer min-w-0 max-w-full rounded-md px-1 py-1 focus-visible:outline-offset-2 shrink-0"
              >
                <span className="font-bold text-[17px] sm:text-[20px] xl:text-[22px] tracking-[-0.03em] text-[var(--ink-primary)] truncate">
                  Currículo Priorizado
                </span>
                <span className="text-[14px] sm:text-[15px] font-semibold text-[var(--accent)] tabular-nums shrink-0">
                  {academicYear}
                </span>
              </button>

              <nav
                aria-label="Navegação principal"
                className="hidden md:flex items-center gap-1 lg:gap-2 h-full shrink-0"
              >
                {NAV_ITEMS.map((item) => {
                  const IconComp = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative inline-flex items-center gap-1.5 lg:gap-2 min-h-[44px] px-2.5 lg:px-3.5 rounded-lg text-[14px] lg:text-[15px] whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-offset-2 ${
                        isActive
                          ? `${item.activeBg} ${item.activeText} font-semibold`
                          : 'text-[var(--ink-secondary)] font-medium hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <IconComp className="w-4 h-4 lg:w-5 lg:h-5 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                      <span
                        aria-hidden="true"
                        className={`absolute left-2.5 right-2.5 bottom-0 h-[3px] rounded-full transition-colors ${
                          isActive ? item.activeBar : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {onShowUpdateModal && (
                <button
                  type="button"
                  onClick={onShowUpdateModal}
                  className="ui-btn ui-btn-ghost w-11 px-0 sm:w-auto sm:px-3"
                  title="Versão do sistema"
                  aria-label="Versão do sistema"
                >
                  <History className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline font-medium">Versão</span>
                </button>
              )}

              {onShowPixModal && (
                <button
                  type="button"
                  onClick={onShowPixModal}
                  className="ui-btn ui-btn-ghost w-11 px-0 sm:w-auto sm:px-3"
                  title="Apoiar o projeto"
                  aria-label="Apoiar o projeto"
                >
                  <HeartHandshake className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline font-medium">Apoiar</span>
                </button>
              )}

              <span className="hidden sm:block w-px h-6 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-28 md:pb-12">
        {children}
      </main>

      {/* Navegação inferior acessível no mobile (3 abas grandes >= 56px) */}
      <nav
        aria-label="Navegação mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-card)] border-t border-[var(--border-subtle)] shadow-[0_-2px_8px_rgba(15,23,42,0.08)] pb-safe"
      >
        <div className="grid grid-cols-3 h-[68px]">
          {NAV_ITEMS.map((item) => {
            const IconComp = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[56px] px-1 text-[13px] cursor-pointer transition-colors ${
                  isActive
                    ? `${item.activeBg} ${item.activeText} font-semibold`
                    : 'text-[var(--ink-secondary)] font-medium'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-0 left-2 right-2 h-[3px] rounded-b-full ${
                    isActive ? item.activeBar : 'bg-transparent'
                  }`}
                />
                <IconComp className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.9} aria-hidden="true" />
                <span className="whitespace-nowrap truncate max-w-full">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
