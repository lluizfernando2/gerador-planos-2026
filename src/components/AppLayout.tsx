import React from 'react';
import { BookOpen, FileSpreadsheet, FileText, HeartHandshake, History } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import type { AcademicYear } from '../types';

export type MainTabId = 'plan-generator' | 'template-filler' | 'pdf-editor';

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
    id: 'template-filler',
    label: 'Word e Excel',
    mobileLabel: 'Word / Excel',
    icon: FileSpreadsheet,
    activeText: 'text-[var(--success)]',
    activeBar: 'bg-[var(--success-solid)]',
    activeBg: 'bg-[var(--success-soft)]',
  },
  {
    id: 'pdf-editor',
    label: 'Editor de PDF',
    mobileLabel: 'PDF',
    icon: FileText,
    activeText: 'text-[var(--pdf)]',
    activeBar: 'bg-[var(--pdf-solid)]',
    activeBg: 'bg-[var(--pdf-soft)]',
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
          <div className="flex items-center justify-between h-[68px] gap-2 sm:gap-4">
            <div className="flex items-center gap-4 lg:gap-8 min-w-0 flex-1 h-full">
              <button
                type="button"
                onClick={() => handleNavClick('plan-generator')}
                className="flex items-baseline gap-1.5 sm:gap-2.5 text-left cursor-pointer min-w-0 max-w-full rounded-md px-1 py-1 focus-visible:outline-offset-2"
              >
                <span className="font-bold text-[17px] sm:text-[22px] tracking-[-0.03em] text-[var(--ink-primary)] truncate">
                  Currículo Priorizado
                </span>
                <span className="text-[14px] sm:text-[16px] font-semibold text-[var(--accent)] tabular-nums shrink-0">
                  {academicYear}
                </span>
              </button>

              <nav
                aria-label="Navegação principal"
                className="hidden md:flex items-center gap-2 h-full shrink-0"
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
                      className={`relative inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg text-[16px] whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-offset-2 ${
                        isActive
                          ? `${item.activeBg} ${item.activeText} font-semibold`
                          : 'text-[var(--ink-secondary)] font-medium hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <IconComp className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                      <span
                        aria-hidden="true"
                        className={`absolute left-3 right-3 bottom-0 h-[3px] rounded-full transition-colors ${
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

      {/* Navegação inferior acessível no mobile (3 abas grandes >= 48px) */}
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
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[56px] text-[14px] cursor-pointer transition-colors ${
                  isActive
                    ? `${item.activeBg} ${item.activeText} font-semibold`
                    : 'text-[var(--ink-secondary)] font-medium'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-0 left-3 right-3 h-[3px] rounded-b-full ${
                    isActive ? item.activeBar : 'bg-transparent'
                  }`}
                />
                <IconComp className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.9} aria-hidden="true" />
                <span className="whitespace-nowrap">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
