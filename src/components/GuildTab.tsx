import React, { useEffect, useState } from 'react';
import { WEEKLY_BOSS_TEMPLATES } from '../data/gameData';
import { isNativeAndroidApk } from '../firebase';
import type { GameState, GuildFriend } from '../types/game';
import {
  calculateHunterBossDamage,
  getContributionRewardBreakdown,
  getDailyBossAttackLimit,
  getMainPlayerId,
  getTotalBossDamage,
  getUniqueContributorsCount
} from '../utils/bossEngine';
import { formatBrasiliaReadableDate } from '../utils/brasiliaTime';
import { playSystemSfx } from '../utils/audio';
import {
  buildBossTrialOptions,
  isBossTrialUnlockedForCurrentStrike
} from '../utils/bossTrialEngine';
import {
  getFriendCodeForUid,
  normalizeRoomCode,
  type OnlineChallengeDoc
} from '../utils/cloudSync';
import { getActiveAvatarSrc, getCombatPower, getRankObj } from '../utils/workoutEngine';

interface GuildTabProps {
  state: GameState;
  nowMs: number;
  isOnline: boolean;
  firebaseUid: string | null;
  onlineChallenges: OnlineChallengeDoc[];
  raidLoading: boolean;
  onOpenAuthModal: () => void;
  onChangeRaidRoom: (roomCode: string) => void;
  onSelectBossTrialOption: (optionIdx: number) => void;
  onCompleteBossTrial: (optionTitle: string) => void;
  onAttackBoss: () => void;
  onClaimBossReward: () => void;
  onAddFriend: (query: string) => void;
  onRefreshFriends: () => void;
  onCopyInvite: () => void;
  onCopyFriendCode: (code: string) => void;
  onOpenChallengeModal: (uid: string, name: string) => void;
  onCompleteChallenge: (challengeId: string, isOnlineChallenge: boolean) => void;
}

export const GuildTab: React.FC<GuildTabProps> = ({
  state,
  nowMs,
  isOnline,
  firebaseUid,
  onlineChallenges,
  raidLoading,
  onOpenAuthModal,
  onChangeRaidRoom,
  onSelectBossTrialOption,
  onCompleteBossTrial,
  onAttackBoss,
  onClaimBossReward,
  onAddFriend,
  onRefreshFriends,
  onCopyInvite,
  onCopyFriendCode,
  onOpenChallengeModal,
  onCompleteChallenge
}) => {
  const [friendSearch, setFriendSearch] = useState('');
  const [roomInput, setRoomInput] = useState(normalizeRoomCode(state.activeRaidRoom));
  const [trialConfirmed, setTrialConfirmed] = useState(false);
  const [trialTimerLeft, setTrialTimerLeft] = useState<number | null>(null);

  useEffect(() => {
    setRoomInput(normalizeRoomCode(state.activeRaidRoom));
  }, [state.activeRaidRoom]);

  useEffect(() => {
    if (trialTimerLeft === null) return;
    const timer = window.setInterval(() => {
      setTrialTimerLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          playSystemSfx('rest', state.muted);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [trialTimerLeft !== null, state.muted]);

  const activeRoom = normalizeRoomCode(state.activeRaidRoom);
  const myFriendCode = firebaseUid ? getFriendCodeForUid(firebaseUid) : '';
  const boss = state.weeklyBoss;
  const bossTpl =
    WEEKLY_BOSS_TEMPLATES.find((t) => t.id === boss.templateId) || WEEKLY_BOSS_TEMPLATES[0];
  const hpPct = Math.max(0, Math.min(100, Math.round((boss.hp / boss.maxHp) * 100)));
  const uniqueContributors = getUniqueContributorsCount(boss);
  const totalDamage = getTotalBossDamage(boss);
  const dailyLimit = getDailyBossAttackLimit(state, nowMs);
  const trialSet = buildBossTrialOptions(state, nowMs);
  const trialUnlocked = isBossTrialUnlockedForCurrentStrike(state, nowMs);
  const selectedOptionIdx = Math.min(
    trialSet.options.length - 1,
    Math.max(0, state.bossTrial?.selectedOptionIdx ?? 0)
  );
  const selectedOption = trialSet.options[selectedOptionIdx];
  const myId = firebaseUid || getMainPlayerId(state);
  const myShare = getContributionRewardBreakdown(boss, myId);
  const projectedDmg = calculateHunterBossDamage(state);

  useEffect(() => {
    setTrialConfirmed(false);
    setTrialTimerLeft(null);
  }, [dailyLimit.used, dailyLimit.dateBr, boss.weekKey, boss.bossIndex]);

  const rank = getRankObj(state.level);
  const myRosterEntry: GuildFriend & { isMe: boolean } = {
    uid: myId,
    name: state.name,
    email: state.googleUser?.email || 'Local',
    photo: getActiveAvatarSrc(state),
    rank: rank.name,
    level: state.level,
    hunterClass: state.hunterClass,
    power: getCombatPower(state),
    streak: state.streak,
    shadowsCount: state.shadows.length,
    friendCode: myFriendCode || undefined,
    isOnline,
    isMe: true
  };

  const roster = [
    myRosterEntry,
    ...state.guildFriends
      .filter((f) => f.uid !== myId)
      .map((f) => ({ ...f, isMe: false }))
  ].sort((a, b) => b.power - a.power || b.level - a.level);

  const combinedChallenges = [
    ...onlineChallenges.map((c) => ({ ...c, isOnlineDoc: true })),
    ...state.localChallenges.map((c) => ({
      ...c,
      participants: [c.fromUid, c.toUid],
      winnerUid: c.status === 'completed' ? myId : '',
      rewardedUids: c.status === 'completed' ? [myId] : [],
      isOnlineDoc: false
    }))
  ];
  const activeChallengesCount = combinedChallenges.filter((c) => c.status !== 'completed').length;

  return (
    <div className="space-y-4">
      {/* BANNER CONEXÃO ONLINE */}
      <div
        className={`sys-window rounded-xl p-3.5 ${
          isOnline ? 'border-emerald-500/60' : 'border-yellow-500/60'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div
              className={`text-xs font-bold uppercase tracking-wider ${
                isOnline ? 'text-emerald-300' : 'text-yellow-300'
              }`}
            >
              {isOnline
                ? '🟢 GUILDA CONECTADA EM TEMPO REAL (FIREBASE)'
                : isNativeAndroidApk()
                ? '📱 MODO OFFLINE (.APK) · USE O CHROME PARA GUILDA ONLINE'
                : '⚪ MODO OFFLINE · CONECTE SUA CONTA GOOGLE'}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-300">
              {isOnline
                ? `Logado como ${state.googleUser?.email || state.name}. Ataques ao Boss e duelos sincronizam ao vivo com amigos.`
                : isNativeAndroidApk()
                ? 'No .APK, seus ataques e treinos ficam salvos localmente (.JSON). Abra no Chrome para login Google e co-op ao vivo.'
                : 'Entre com Google para adicionar amigos reais, enviar duelos online e enfrentar o Boss juntos ao vivo.'}
            </p>
          </div>
          {isOnline ? (
            <button
              type="button"
              onClick={() => onCopyFriendCode(myFriendCode)}
              className="min-h-[38px] shrink-0 rounded-lg border border-yellow-400/60 bg-yellow-400/15 px-3 py-1.5 text-xs font-bold text-yellow-200"
            >
              📋 Código: {myFriendCode}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="min-h-[40px] shrink-0 rounded-lg border border-emerald-400 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-bold uppercase text-emerald-100"
            >
              {isNativeAndroidApk() ? '🌐 Web / Chrome' : 'Entrar com Google'}
            </button>
          )}
        </div>
      </div>

      {/* BOSS SEMANAL COOPERATIVO */}
      <div className="sys-window rounded-xl border-red-500/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-red-400/25 pb-2.5">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-red-300">
              [BOSS SEMANAL COOPERATIVO]
            </h2>
            <p className="font-mono-num mt-0.5 text-[11px] text-slate-400">
              Semana {boss.weekKey} (Brasília) · {boss.rankLabel} ·{' '}
              {isOnline ? `Sala Online: ${activeRoom}` : 'Local Offline'}
            </p>
          </div>
          <span
            className={`text-xs font-bold ${
              boss.defeated
                ? 'text-emerald-300'
                : boss.awaitingAllyFinisher
                ? 'text-yellow-300'
                : 'text-red-300'
            }`}
          >
            {raidLoading
              ? 'SINCRONIZANDO...'
              : boss.defeated
              ? 'DERROTADO'
              : boss.awaitingAllyFinisher
              ? 'TRAVADO EM 1 HP'
              : 'EM COMBATE'}
          </span>
        </div>

        {/* Sala Co-op Online */}
        {isOnline && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-sky-500/35 bg-[#040a18]/85 p-2.5">
            <span className="text-[11px] font-bold text-sky-300">Sala Co-op:</span>
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
              placeholder="Ex: AHJIN ou DUO123"
              className="font-mono-num min-h-[36px] min-w-[120px] flex-1 rounded-md border border-[var(--sys-border)] bg-[#081124] px-2.5 py-1 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => onChangeRaidRoom(roomInput)}
              className="min-h-[36px] rounded-md border border-[var(--sys-accent)] bg-sky-500/20 px-3 py-1 text-xs font-bold text-white"
            >
              Entrar na Sala
            </button>
          </div>
        )}

        <div className="rounded-xl border border-red-500/35 bg-[#12060a]/80 p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="font-display text-base font-bold text-white">{boss.name}</div>
              <div className="text-xs text-red-200/80">{boss.title}</div>
            </div>
            <div className="font-mono-num text-right text-xs">
              <div className="font-bold text-white">
                HP {boss.hp} / {boss.maxHp}
              </div>
              <div className="text-slate-400">{uniqueContributors}/2 contribuintes mínimos</div>
            </div>
          </div>

          <p className="mt-2 text-xs text-slate-300">{bossTpl.lore}</p>

          <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full border border-red-500/40 bg-[#040914]">
            <div
              className={`h-full transition-all duration-300 ${
                boss.defeated
                  ? 'bg-emerald-500'
                  : boss.awaitingAllyFinisher
                  ? 'bg-yellow-400'
                  : 'bg-gradient-to-r from-red-700 to-rose-400'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          {boss.awaitingAllyFinisher && !boss.defeated && (
            <div className="mt-3 rounded-lg border border-yellow-400/70 bg-yellow-400/12 p-2.5 text-xs text-yellow-200">
              🔒 <strong>Cooperação Obrigatória:</strong> O Boss não pode ser derrotado sozinho! O
              HP foi travado em <strong>1</strong> porque há menos de 2 contribuintes distintos.
              {isOnline
                ? ` Peça para seu amigo entrar na Sala "${activeRoom}" e atacar o Boss para dar o golpe final!`
                : ' Conecte sua conta Google acima para atacar o Boss ao vivo com um amigo na Guilda.'}
            </div>
          )}

          <div className="font-mono-num mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--sys-border)] bg-[#040914]/80 px-3 py-2 text-xs">
            <span className="text-slate-300">
              Ataques Brasília ({formatBrasiliaReadableDate(dailyLimit.dateBr)}):{' '}
              <strong className="text-white">
                {dailyLimit.used}/{dailyLimit.limit}
              </strong>{' '}
              <span className="text-slate-400">(2 base + {dailyLimit.bonusEarned} bônus, máx 4)</span>
            </span>
            <span className="font-bold text-[var(--sys-accent)]">Seu dano est.: ~{projectedDmg}</span>
          </div>

          {/* CONDIÇÃO RIGOROSA POR ATAQUE (TREINO EXTRA DO BOSS) */}
          {!boss.defeated && dailyLimit.remaining > 0 && (
            <div className="mt-3">
              {trialUnlocked ? (
                <div className="rounded-xl border border-emerald-500/70 bg-emerald-500/12 p-3 text-xs">
                  <div className="font-bold uppercase tracking-wider text-emerald-300">
                    ✅ PROVA DE ATAQUE #{dailyLimit.used + 1} CONCLUÍDA — GOLPE LIBERADO
                  </div>
                  <p className="mt-1 text-slate-200">
                    Exercício cumprido:{' '}
                    <strong>{state.bossTrial.lastCompletedTitle || selectedOption.title}</strong>.
                    Execute seu ataque abaixo; o próximo ataque exigirá um novo exercício rigoroso.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-amber-500/60 bg-[#070d1d]/90 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 pb-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        🔒 CONDIÇÃO DE ATAQUE #{trialSet.attackSlot}
                        {trialSet.isBonusSlot ? ' (BÔNUS DESBLOQUEADO)' : ''}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-300">
                        Treino extra além da Diária e Portais · 1 exercício rigoroso = 1 ataque
                      </div>
                    </div>
                    <span className="font-mono-num rounded-md border border-red-400/50 bg-red-500/15 px-2 py-1 text-[11px] font-bold text-red-200">
                      Boss Rank {trialSet.bossRankTier} · Rigor +{trialSet.rigorPercent}%
                    </span>
                  </div>

                  <p className="text-[11px] leading-relaxed text-slate-300">
                    Escolha <strong>1 único exercício</strong> abaixo (adaptado ao seu Nível{' '}
                    {state.level} / {rank.name} e à dificuldade do Boss). Ambos os amigos precisam
                    concluir sua prova individual para derrotar o Boss.
                  </p>

                  <div className="space-y-2">
                    {trialSet.options.map((opt, idx) => {
                      const active = idx === selectedOptionIdx;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onSelectBossTrialOption(idx);
                            setTrialConfirmed(false);
                            setTrialTimerLeft(null);
                          }}
                          className={`w-full rounded-xl border p-2.5 text-left transition ${
                            active
                              ? 'border-[var(--sys-accent)] bg-sky-500/15 shadow-[0_0_12px_rgba(56,189,248,0.22)]'
                              : 'border-[var(--sys-border)] bg-[#040914]/80 hover:border-sky-500/50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                              {active ? '● ' : '○ '}
                              {opt.categoryLabel}
                            </span>
                            <span className="font-mono-num rounded border border-sky-400/40 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                              {opt.equipmentTag}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-bold text-white">{opt.title}</div>
                          <div className="font-mono-num mt-0.5 text-xs font-semibold text-amber-200">
                            {opt.prescription}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">{opt.rigorRule}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Cronômetro opcional da prova */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--sys-border)] bg-[#040914]/80 px-3 py-2">
                    <span className="font-mono-num text-xs text-slate-300">
                      ⏱️ Cronômetro da Prova:{' '}
                      <strong className="text-white">
                        {trialTimerLeft !== null
                          ? `${trialTimerLeft}s restantes`
                          : `${selectedOption.timerSeconds}s sugeridos`}
                      </strong>
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTrialTimerLeft(selectedOption.timerSeconds)}
                        className="rounded-md border border-[var(--sys-accent)] bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-100"
                      >
                        {trialTimerLeft !== null ? 'Reiniciar' : 'Iniciar Timer'}
                      </button>
                      {trialTimerLeft !== null && (
                        <button
                          type="button"
                          onClick={() => setTrialTimerLeft(null)}
                          className="rounded-md border border-red-500/60 bg-red-500/15 px-2.5 py-1 text-[11px] font-bold text-red-200"
                        >
                          Parar
                        </button>
                      )}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-400/35 bg-amber-400/8 p-2.5 text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={trialConfirmed}
                      onChange={(e) => setTrialConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400"
                    />
                    <span>
                      Confirmo que executei integralmente o exercício extra{' '}
                      <strong className="text-white">“{selectedOption.title}”</strong> (
                      {selectedOption.prescription}) com forma rigorosa.
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={!trialConfirmed || state.penaltyMode}
                    onClick={() => {
                      onCompleteBossTrial(selectedOption.title);
                      setTrialConfirmed(false);
                      setTrialTimerLeft(null);
                    }}
                    className="min-h-[44px] w-full rounded-lg border border-emerald-400 bg-emerald-500/20 px-3 py-2 text-xs font-bold uppercase text-emerald-100 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    🔓 Concluir Exercício & Liberar Ataque #{trialSet.attackSlot}
                  </button>
                </div>
              )}
            </div>
          )}

          {!boss.defeated && dailyLimit.remaining <= 0 && (
            <div className="mt-3 rounded-lg border border-slate-600/60 bg-[#040914]/80 p-2.5 text-xs text-slate-300">
              🔒 Ataques de hoje esgotados ({dailyLimit.used}/{dailyLimit.limit}). Conclua a{' '}
              <strong>Missão Diária</strong> ou um <strong>Portal</strong> para desbloquear uma nova
              chance bônus com um exercício inédito deste ranking (máx. 4/dia).
            </div>
          )}

          <div className="mt-3">
            <button
              type="button"
              disabled={
                boss.defeated || dailyLimit.remaining <= 0 || state.penaltyMode || !trialUnlocked
              }
              onClick={onAttackBoss}
              className="min-h-[46px] w-full rounded-lg border border-red-500 bg-red-600/25 px-3 py-2 text-xs font-bold uppercase text-red-100 transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {boss.defeated
                ? '🏆 Boss Semanal Derrotado'
                : dailyLimit.remaining <= 0
                ? '🔒 Sem Ataques Restantes Hoje'
                : !trialUnlocked
                ? `🔒 Conclua a Condição #${trialSet.attackSlot} Acima para Atacar`
                : isOnline
                ? '⚔️ Executar Ataque Online Liberado (1x)'
                : '⚔️ Executar Ataque Liberado (1x)'}
            </button>
          </div>

          {/* Contribuições & Recompensa Proporcional */}
          <div className="mt-3 space-y-2 border-t border-red-400/20 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-slate-300">
                Contribuições Registradas
              </span>
              <span className="font-mono-num text-slate-400">Dano total: {totalDamage}</span>
            </div>

            {boss.contributions.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhum ataque registrado nesta semana ainda.
              </p>
            ) : (
              <div className="space-y-1.5">
                {boss.contributions.map((c) => {
                  const pct = totalDamage > 0 ? Math.round((c.damage / totalDamage) * 100) : 0;
                  return (
                    <div
                      key={c.playerId}
                      className="flex items-center justify-between rounded-lg border border-[var(--sys-border)] bg-[#040914]/70 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-white">{c.playerName}</span>{' '}
                        <span className="text-emerald-300">
                          · {isOnline ? 'Online' : 'Caçador'}
                        </span>
                      </div>
                      <div className="font-mono-num shrink-0 text-right">
                        <strong className="text-white">{c.damage}</strong>{' '}
                        <span className="text-slate-400">({pct}% · {c.attacks}x)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-yellow-400/35 bg-yellow-400/8 p-2.5 text-xs">
              <div>
                <div className="font-bold text-yellow-200">
                  Sua parte proporcional ({myShare.sharePct}% do dano)
                </div>
                <div className="font-mono-num text-slate-300">
                  +{myShare.xp} XP · +{myShare.gold} Ouro · +{myShare.honor} Honra
                </div>
              </div>
              <button
                type="button"
                disabled={!myShare.canClaim}
                onClick={onClaimBossReward}
                className="min-h-[40px] rounded-lg border border-yellow-400 bg-yellow-400/20 px-3.5 py-2 text-xs font-bold uppercase text-yellow-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {myShare.alreadyClaimed
                  ? '✅ Recompensa Resgatada'
                  : boss.defeated
                  ? '🎁 Resgatar Recompensa'
                  : 'Derrote o Boss'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* RANKING DA GUILDA */}
      <div className="sys-window rounded-xl border-purple-500/60 p-4">
        <div className="mb-3 flex items-center justify-between border-b border-purple-400/25 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-purple-300">
            [GUILDA AHJIN — CAÇADORES]
          </h2>
          <span className="font-mono-num text-xs font-bold text-yellow-300">
            HONRA: {state.guildHonor}
          </span>
        </div>

        <div className="mb-2.5 flex gap-2">
          <input
            type="text"
            value={friendSearch}
            onChange={(e) => setFriendSearch(e.target.value)}
            placeholder={
              isOnline
                ? 'Buscar amigo por Código (8 letras), e-mail Google ou convite...'
                : 'Colar código de convite, nome ou e-mail...'
            }
            className="min-h-[44px] flex-1 rounded-lg border border-[var(--sys-border)] bg-[#040914] px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={() => {
              onAddFriend(friendSearch);
              setFriendSearch('');
            }}
            className="min-h-[44px] shrink-0 rounded-lg border border-purple-500 bg-purple-600/25 px-3.5 py-2 text-xs font-bold uppercase text-purple-100"
          >
            + Adicionar
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-400">
            {isOnline
              ? `Seu Código: ${myFriendCode} · Amigos online atualizam ao vivo`
              : 'Entre com Google para adicionar amigos e atualizar status ao vivo'}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {isOnline && (
              <button
                type="button"
                onClick={onRefreshFriends}
                className="min-h-[38px] rounded-lg border border-emerald-500/60 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200"
              >
                🔄 Atualizar
              </button>
            )}
            <button
              type="button"
              onClick={onCopyInvite}
              className="min-h-[38px] rounded-lg border border-yellow-400/60 bg-yellow-400/15 px-3 py-1.5 text-xs font-bold text-yellow-200"
            >
              📋 Convite
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {roster.map((m, idx) => (
            <div
              key={m.uid}
              className={`flex items-center justify-between gap-2.5 rounded-xl border p-2.5 ${
                m.isMe
                  ? 'border-[var(--sys-accent)] bg-sky-500/10'
                  : 'border-[var(--sys-border)] bg-[#040a18]/75'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <strong className="font-mono-num w-6 text-xs text-yellow-300">#{idx + 1}</strong>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--sys-accent)] bg-[#040914] text-lg">
                  {m.photo ? (
                    <img
                      src={m.photo}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span aria-hidden="true">⚔️</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 truncate text-sm font-bold text-white">
                    <span className="truncate">{m.name}</span>
                    {m.isOnline && (
                      <span className="text-[10px] font-bold text-emerald-300">● ONLINE</span>
                    )}
                  </div>
                  <div className="font-mono-num text-xs text-[var(--sys-accent)]">
                    {m.rank} · Nv.{m.level} · Poder {m.power}
                  </div>
                  <div className="font-mono-num text-[11px] text-slate-400">
                    🔥 {m.streak}d · 🟣 {m.shadowsCount} sombras
                    {m.friendCode ? ` · Cód: ${m.friendCode}` : ''}
                  </div>
                </div>
              </div>

              {m.isMe ? (
                <span className="shrink-0 text-xs font-bold text-[var(--sys-accent)]">VOCÊ</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenChallengeModal(m.uid, m.name)}
                  className="min-h-[40px] shrink-0 rounded-lg border border-purple-500 bg-purple-600/20 px-3 py-1.5 text-xs font-bold text-purple-100"
                >
                  ⚔️ Desafiar
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* DESAFIOS DA GUILDA */}
      <div className="sys-window rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between border-b border-sky-400/20 pb-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--sys-accent)]">
            [DESAFIOS DA GUILDA]
          </h2>
          <span className="font-mono-num text-xs font-bold text-slate-300">
            {activeChallengesCount} ATIVOS
          </span>
        </div>

        {combinedChallenges.length === 0 ? (
          <p className="text-xs text-slate-400">
            Nenhum desafio ativo. Desafie um amigo acima para duelar em tempo real e ganhar Honra da
            Guilda.
          </p>
        ) : (
          <div className="space-y-2">
            {combinedChallenges.slice(0, 10).map((c) => {
              const done = c.status === 'completed';
              const wonByMe = done && c.winnerUid === myId;
              return (
                <div
                  key={c.id}
                  className={`flex items-center justify-between gap-2.5 rounded-xl border p-3 ${
                    done
                      ? 'border-emerald-500/60 bg-emerald-500/10'
                      : 'border-[var(--sys-border)] bg-[#040a18]/75'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-white">
                      <span>
                        {c.fromName} ⚔️ {c.toName}
                      </span>
                      <span className={c.isOnlineDoc ? 'text-emerald-300' : 'text-slate-400'}>
                        {c.isOnlineDoc ? '· 🌐 Ao Vivo' : '· Local'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-300">{c.title}</div>
                    <div className="font-mono-num mt-1 text-[11px] font-semibold text-[var(--sys-accent)]">
                      +{c.xp} XP · +{c.gold} Ouro · +{c.honor} Honra
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={done}
                    onClick={() => onCompleteChallenge(c.id, c.isOnlineDoc)}
                    className={`min-h-[40px] shrink-0 rounded-lg border px-3 py-1.5 text-xs font-bold uppercase ${
                      done
                        ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                        : 'border-purple-500 bg-purple-600/20 text-purple-100'
                    }`}
                  >
                    {done ? (wonByMe ? 'Vencido' : 'Finalizado') : 'Concluir'}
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
