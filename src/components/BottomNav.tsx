import React from 'react';
import type { TabId } from '../types/game';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const NAV_ITEMS: { id: TabId; label: string; icon: string }[] = [
  { id: 'daily', label: 'Diária', icon: '📋' },
  { id: 'status', label: 'Status', icon: '📊' },
  { id: 'equip', label: 'Equip.', icon: '🗡️' },
  { id: 'portals', label: 'Portais', icon: '🌀' },
  { id: 'castle', label: 'Castelo', icon: '🏰' },
  { id: 'shop', label: 'Loja', icon: '🪙' },
  { id: 'guild', label: 'Guilda', icon: '🛡️' },
  { id: 'account', label: 'Conta', icon: '👤' }
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--sys-border)] bg-[#040812]/96 pt-1 pb-[max(0.25rem,var(--safe-bottom))] pl-[var(--safe-left)] pr-[var(--safe-right)] backdrop-blur-md"
    >
      <div className="mx-auto grid max-w-5xl grid-cols-8 px-1 py-0.5">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 transition-colors ${
                active
                  ? 'bg-sky-500/12 font-bold text-[var(--sys-accent)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="text-[15px] leading-none" aria-hidden="true">
                {item.icon}
              </span>
              <span className="truncate text-[10px] tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
