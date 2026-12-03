import { LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView, Profile } from '../types/denken';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  profile: Profile | null;
  onSignOut: () => void;
}

export function Navbar({ currentView, onNavigate, profile, onSignOut }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'library', label: 'Biblioteca' },
    { id: 'review', label: 'Revisão' },
    { id: 'groups', label: 'Grupos' },
    { id: 'ranking', label: 'Ranking' },
    { id: 'admin', label: 'Admin' },
  ];

  const handleNav = (id: AppView) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#DCD4C6] bg-[#FFFCF6]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('library')}
          className="font-display shrink-0 whitespace-nowrap text-xl font-bold tracking-tight text-[#2A241E] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#74695D]"
        >
          Denken<span className="text-[#74695D]">+</span>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Navegação principal"
          className="hidden items-center gap-7 md:flex"
        >
          {navItems.map((item) => {
            const active =
              currentView === item.id ||
              (item.id === 'library' && currentView === 'subject');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#74695D] ${
                  active ? 'text-[#2A241E] font-semibold' : 'text-[#74695D] hover:text-[#2A241E]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-3.5 h-0.5 bg-[#74695D]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Account Action */}
        <div className="flex shrink-0 items-center gap-3">
          {profile ? (
            <div className="hidden items-center gap-4 sm:flex">
              <div className="text-right leading-tight">
                <p className="max-w-[140px] truncate text-sm font-medium text-[#2A241E]">
                  {profile.full_name}
                </p>
                <p className="font-mono text-xs font-semibold text-[#74695D] tabular-nums">
                  {profile.xp} XP
                </p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] px-4 py-2 text-xs font-semibold text-[#2A241E] transition-colors hover:bg-[#DCD4C6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#74695D]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#74695D]" />
                Sair
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('library')}
              className="shrink-0 whitespace-nowrap rounded-lg bg-[#74695D] px-4 py-2 text-xs font-semibold text-[#FFFCF6] transition-colors hover:bg-[#5E544A]"
            >
              Entrar
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DCD4C6] bg-[#F3EEE4] text-[#2A241E] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#DCD4C6] bg-[#F3EEE4] px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active =
                currentView === item.id ||
                (item.id === 'library' && currentView === 'subject');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                    active
                      ? 'bg-[#74695D] text-[#FFFCF6]'
                      : 'text-[#2A241E] hover:bg-[#DCD4C6]/60'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
            {profile && (
              <div className="mt-2 flex items-center justify-between border-t border-[#DCD4C6] pt-3">
                <div>
                  <p className="text-sm font-medium text-[#2A241E]">{profile.full_name}</p>
                  <p className="font-mono text-xs text-[#74695D] tabular-nums">
                    {profile.xp} XP · {profile.role === 'admin' ? 'Admin' : 'Estudante'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#BDB3A3] bg-[#FFFCF6] px-3 py-2 text-xs font-semibold text-[#2A241E]"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#74695D]" />
                  Sair
                </button>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
