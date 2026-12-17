import React from 'react';
import { CATALOG_ITEMS } from '../data/gameData';
import type { ConsumableId, GameState } from '../types/game';

interface ShopTabProps {
  state: GameState;
  onBuyItem: (itemId: string) => void;
  onUseConsumable: (itemId: ConsumableId) => void;
}

export const ShopTab: React.FC<ShopTabProps> = ({ state, onBuyItem, onUseConsumable }) => {
  const renderSection = (title: string, items: typeof CATALOG_ITEMS) => (
    <div className="mt-4 first:mt-0">
      <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-yellow-300">
        {title}
      </h3>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {items.map((item) => {
          const isConsumable = item.type === 'consumable';
          const owned = !isConsumable && state.inventory.includes(item.id);
          const qty = isConsumable ? state.consumables[item.id as ConsumableId] || 0 : 0;

          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--sys-border)] bg-[#040a18]/75 p-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">
                  {item.name} {isConsumable ? `(x${qty})` : ''}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">{item.desc}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={owned || state.penaltyMode}
                  onClick={() => onBuyItem(item.id)}
                  className="font-mono-num min-h-[40px] rounded-lg border border-yellow-400/60 bg-yellow-400/15 px-3 py-1.5 text-xs font-bold text-yellow-300 disabled:opacity-45"
                >
                  {owned ? 'Obtido' : `🪙 ${item.price}`}
                </button>
                {isConsumable && qty > 0 && (
                  <button
                    type="button"
                    onClick={() => onUseConsumable(item.id as ConsumableId)}
                    className="min-h-[40px] rounded-lg border border-emerald-500/70 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-bold text-emerald-200"
                  >
                    Usar
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="sys-window rounded-xl p-4">
      <div className="mb-3 flex items-center justify-between border-b border-sky-400/20 pb-2">
        <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
          [LOJA DO SISTEMA]
        </h2>
        <span className="font-mono-num text-xs font-bold text-yellow-300">🪙 {state.gold}</span>
      </div>

      {state.penaltyMode && (
        <p className="mb-3 rounded-lg border border-red-500/60 bg-red-500/15 p-2.5 text-xs text-red-200">
          ⚠️ Loja bloqueada durante a Zona de Penalidade.
        </p>
      )}

      {renderSection(
        '🧪 Consumíveis (Manhwa)',
        CATALOG_ITEMS.filter((i) => i.category === 'consumable')
      )}
      {renderSection(
        '⚔️ Equipamentos (Armas, Armaduras e Acessórios)',
        CATALOG_ITEMS.filter((i) => i.category === 'equipment')
      )}
      {renderSection(
        '🏅 Títulos (Manhwa)',
        CATALOG_ITEMS.filter((i) => i.category === 'title')
      )}
    </div>
  );
};
