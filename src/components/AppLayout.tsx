import React from 'react';
import { BookOpen, FileUp, History, HeartHandshake } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import type { AcademicYear } from '../types';

export interface AppLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: any) => void;
  favoritesCount?: number;
  onShowTour?: () => void;
  saveStatus?: 'saved' | 'saving' | 'error' | 'idle';
  currentPlanningTitle?: string;
  selectedBimester?: string;
  weeksCount?: number;
  academicYear?: AcademicYear;
  onShowUpdateModal?: () => void;
  onShowPixModal?: () => void;
}

const NAV_ITEMS = [
  { id: 'plan-generator', label: 'Plano de ensino', icon: BookOpen },
  { id: 'template-filler', label: 'Meu template', icon: FileUp },
] as const;

export default function AppLayout({
  children,
  activeTab,
  setActiveTab,
  selectedBimester,
  weeksCount,
  academicYear = '2027',
  onShowUpdateModal,
  onShowPixModal,
}: AppLayoutProps) {
  const handleNavClick = (id: string) => {
    setActiveTab(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      className="min-h-screen bg-[var(--bg-ground)] text-[var(--ink-primary)] flex flex-col"
      translate="no"
      lang="pt-BR"
    >
      <header className="sticky top-0 z-40 bg-[var(--bg-card)] border-b border-[var(--border-subtle)]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 gap-4">
            <div className="flex items-center gap-8 min-w-0 h-full">
              <button
                type="button"
                onClick={() => handleNavClick('plan-generator')}
                className="flex items-baseline gap-2 text-left cursor-pointer shrink-0 rounded-sm"
              >
                <span className="font-semibold text-[15px] tracking-tight text-[var(--ink-primary)] whitespace-nowrap">
                  Currículo Priorizado
                </span>
                <span className="text-[13px] font-medium text-[var(--ink-muted)] tabular-nums">{academicYear}</span>
              </button>

              <nav aria-label="Navegação principal" className="hidden md:flex items-stretch h-full gap-6">
                {NAV_ITEMS.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative inline-flex items-center text-[13px] whitespace-nowrap cursor-pointer transition-colors ${
                        isActive
                          ? 'text-[var(--ink-primary)] font-semibold'
                          : 'text-[var(--ink-secondary)] font-medium hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {item.label}
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 right-0 -bottom-px h-[2px] rounded-full ${
                          isActive ? 'bg-[var(--accent-solid)]' : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {selectedBimester && weeksCount !== undefined && (
                <span className="hidden xl:inline mr-3 text-xs text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                  {selectedBimester} · {weeksCount} semanas
                </span>
              )}

              {onShowUpdateModal && (
                <button
                  type="button"
                  onClick={onShowUpdateModal}
                  className="ui-btn ui-btn-ghost px-2.5"
                  title="Histórico de versões"
                >
                  <History className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline font-medium">Versão</span>
                </button>
              )}

              {onShowPixModal && (
                <button
                  type="button"
                  onClick={onShowPixModal}
                  className="ui-btn ui-btn-ghost px-2.5"
                  title="Apoiar o projeto"
                >
                  <HeartHandshake className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline font-medium">Apoiar</span>
                </button>
              )}

              <span className="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-12">
        {children}
      </main>

      {/* Navegação inferior (mobile) */}
      <nav
        aria-label="Navegação mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-card)] border-t border-[var(--border-subtle)] pb-safe"
      >
        <div className="grid grid-cols-2 h-14">
          {NAV_ITEMS.map((item) => {
            const IconComp = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] cursor-pointer transition-colors ${
                  isActive ? 'text-[var(--accent)] font-semibold' : 'text-[var(--ink-muted)] font-medium'
                }`}
              >
                <IconComp className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.2 : 1.8} />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
