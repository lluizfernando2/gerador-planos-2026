import React from 'react';
import {
  BookOpen,
  FileUp,
  History,
  HeartHandshake,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import type { AcademicYear } from '../types';

export interface AppLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: any) => void;
  favoritesCount: number;
  onShowTour: () => void;
  saveStatus?: 'saved' | 'saving' | 'error' | 'idle';
  currentPlanningTitle?: string;
  selectedBimester?: string;
  weeksCount?: number;
  academicYear?: AcademicYear;
  onShowUpdateModal?: () => void;
  onShowPixModal?: () => void;
}

export default function AppLayout({
  children,
  activeTab,
  setActiveTab,
  academicYear = '2027',
  onShowUpdateModal,
  onShowPixModal,
}: AppLayoutProps) {
  const navItems = [
    { id: 'plan-generator', label: 'Plano de Ensino', icon: BookOpen },
    { id: 'template-filler', label: 'Meu Template', icon: FileUp },
  ];

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      className="min-h-screen bg-[#F7F7F5] dark:bg-[#0C0E12] text-zinc-900 dark:text-zinc-100 flex flex-col transition-colors duration-200 selection:bg-blue-100 selection:text-blue-950 dark:selection:bg-blue-900/50 dark:selection:text-blue-100"
      translate="no"
      lang="pt-BR"
    >
      {/* SWISS EDITORIAL TOP BAR — 3-ZONE CONTRACT */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#11141B]/95 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-[52px] md:h-16 gap-4">
            {/* ZONE 1: SINGLE-LINE WORDMARK */}
            <button
              type="button"
              onClick={() => handleNavClick('plan-generator')}
              className="flex items-center gap-2.5 text-left cursor-pointer shrink-0 whitespace-nowrap group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 dark:focus-visible:ring-blue-400 rounded-md"
            >
              <span className="w-7 h-7 rounded-md bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <span className="font-display font-bold tracking-tight text-[15px] text-zinc-950 dark:text-zinc-50 whitespace-nowrap">
                Currículo Priorizado
              </span>
              <span className="hidden sm:inline font-mono text-[11px] font-medium text-zinc-400 dark:text-zinc-500 pl-2 border-l border-zinc-200 dark:border-zinc-800 tabular-nums">
                {academicYear}
              </span>
            </button>

            {/* ZONE 2: PRIMARY DESKTOP NAVIGATION (TEXT + CRISP UNDERLINE) */}
            <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-1 h-full">
              {navItems.map((item) => {
                const IconComp = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative h-full inline-flex items-center gap-2 px-4 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-zinc-950 dark:text-white'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <IconComp
                      className={`w-4 h-4 ${
                        isActive ? 'text-blue-700 dark:text-blue-400' : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    />
                    <span>{item.label}</span>
                    {isActive && (
                      <span className="absolute inset-x-3 bottom-0 h-[2px] bg-blue-700 dark:bg-blue-400" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* ZONE 3: QUIET RIGHT UTILITIES */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {onShowUpdateModal && (
                <button
                  type="button"
                  onClick={onShowUpdateModal}
                  className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Histórico de atualizações"
                >
                  <History className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Atualizações</span>
                </button>
              )}

              {onShowPixModal && (
                <button
                  type="button"
                  onClick={onShowPixModal}
                  className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Apoiar o projeto"
                >
                  <HeartHandshake className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Apoiar</span>
                </button>
              )}

              <div className="pl-1 ml-0.5 border-l border-zinc-200 dark:border-zinc-800">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 md:pb-10">
        {children}
      </main>

      {/* MOBILE FIXED BOTTOM TAB BAR (<=15% sticky cap, >=44px touch targets) */}
      <nav
        aria-label="Navegação mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#11141B]/95 backdrop-blur-sm border-t border-zinc-200 dark:border-zinc-800 pb-safe"
      >
        <div className="grid grid-cols-2 h-14">
          {navItems.map((item) => {
            const IconComp = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'text-blue-700 dark:text-blue-400'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 inset-x-8 h-[2px] bg-blue-700 dark:bg-blue-400" />
                )}
                <IconComp className="w-4 h-4" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
