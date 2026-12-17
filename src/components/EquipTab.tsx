import React from 'react';
import { ALL_SHADOWS, BOSS_DROPS, CATALOG_ITEMS } from '../data/gameData';
import type { EquipSlot, GameState } from '../types/game';

interface EquipTabProps {
  state: GameState;
  onToggleEquip: (itemId: string) => void;
  onToggleShadow: (shadowId: string) => void;
}

const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: 'ARMA',
  armor: 'ARMADURA',
  accessory: 'ACESSÓRIO',
  title: 'TÍTULO'
};

export const EquipTab: React.FC<EquipTabProps> = ({ state, onToggleEquip, onToggleShadow }) => {
  const allGear = [...CATALOG_ITEMS, ...BOSS_DROPS];
  const ownedGear = allGear.filter((i) => state.inventory.includes(i.id));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="sys-window rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between border-b border-sky-400/20 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
            [ARSENAL DO CAÇADOR]
          </h2>
          <span className="text-xs font-bold text-slate-300">4 SLOTS</span>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2">
          {(['weapon', 'armor', 'accessory', 'title'] as EquipSlot[]).map((slot) => {
            const item = allGear.find((i) => i.id === state.equipped[slot]);
            return (
              <div
                key={slot}
                className={`rounded-lg border p-3 ${
                  item
                    ? 'border-purple-500/80 bg-purple-500/10 shadow-[0_0_12px_var(--sys-purple-glow)]'
                    : 'border-[var(--sys-border)] bg-[#040a18]/75'
                }`}
              >
                <div className="text-[10px] font-bold tracking-wider text-slate-400">
                  {SLOT_LABELS[slot]}
                </div>
                <div className="mt-1 truncate text-xs font-bold text-white">
                  {item ? item.name : 'Vazio'}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mb-2 text-xs font-semibold text-slate-300">
          Inventário (Loja & Drops de Chefes)
        </div>
        {ownedGear.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--sys-border)] p-4 text-center text-xs text-slate-400">
            Nenhum equipamento no inventário ainda. Visite a Loja ou vença Portais!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ownedGear.map((item) => {
              const isEquipped =
                item.type !== 'consumable' && state.equipped[item.type] === item.id;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-2 rounded-lg border p-3 ${
                    isEquipped
                      ? 'border-purple-500 bg-purple-500/10'
                      : 'border-[var(--sys-border)] bg-[#040a18]/75'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-white">{item.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleEquip(item.id)}
                    className={`min-h-[40px] w-full rounded-md border px-3 py-1.5 text-xs font-bold uppercase ${
                      isEquipped
                        ? 'border-purple-400 bg-purple-500/25 text-purple-100'
                        : 'border-[var(--sys-accent)] bg-sky-500/15 text-white'
                    }`}
                  >
                    {isEquipped ? 'Equipado' : 'Equipar'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="sys-window rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between border-b border-purple-400/25 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-purple-300">
            [EXÉRCITO DAS SOMBRAS]
          </h2>
          <span className="font-mono-num text-xs font-bold text-purple-200">
            {state.shadows.length} / {ALL_SHADOWS.length}
          </span>
        </div>
        <p className="mb-3 text-xs text-slate-400">
          Equipe até 3 sombras ativas. Elas recebem XP e sobem de nível ao concluir treinos,
          portais e andares do Castelo.
        </p>

        {state.shadows.length === 0 ? (
          <p className="rounded-lg border border-dashed border-purple-500/40 p-4 text-center text-xs text-slate-400">
            Vença Portais (especialmente Portais Vermelhos ou a partir do Nível 15) para extrair
            suas primeiras sombras.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {state.shadows.map((sh) => {
              const meta = ALL_SHADOWS.find((m) => m.id === sh.id);
              if (!meta) return null;
              const need = 80 + sh.lvl * 45;
              const bonusVal = meta.baseBonus + Math.floor(sh.lvl * 1.5);
              return (
                <div
                  key={sh.id}
                  className={`flex flex-col justify-between gap-2 rounded-lg border p-3 ${
                    sh.equipped
                      ? 'border-purple-500 bg-purple-500/15'
                      : 'border-[var(--sys-border)] bg-[#040a18]/75'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <strong className="text-sm text-white">
                        {meta.icon} {meta.name}
                      </strong>
                      <span className="font-mono-num text-xs font-bold text-purple-300">
                        Nv.{sh.lvl}
                      </span>
                    </div>
                    <div className="font-mono-num mt-1 text-xs text-[var(--sys-accent)]">
                      +{bonusVal} {meta.bonusStat} · XP {sh.xp}/{need}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleShadow(sh.id)}
                    className={`min-h-[40px] w-full rounded-md border px-3 py-1.5 text-xs font-bold uppercase ${
                      sh.equipped
                        ? 'border-purple-400 bg-purple-500/25 text-purple-100'
                        : 'border-[var(--sys-border)] bg-[#0f1c38] text-slate-200'
                    }`}
                  >
                    {sh.equipped ? 'Ativa no Treino' : 'Invocar'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
