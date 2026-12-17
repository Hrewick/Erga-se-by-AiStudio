import React, { useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AccountTab } from './components/AccountTab';
import { BottomNav } from './components/BottomNav';
import { CastleTab } from './components/CastleTab';
import { DailyTab } from './components/DailyTab';
import { EquipTab } from './components/EquipTab';
import { GuildTab } from './components/GuildTab';
import {
  ApkGuideModal,
  AuthGateModal,
  ChallengeModal,
  PortalModal,
  ProfileModal,
  ResetModal
} from './components/Modals';
import { PortalsTab } from './components/PortalsTab';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ShopTab } from './components/ShopTab';
import { StatusTab } from './components/StatusTab';
import { TopBar } from './components/TopBar';
import {
  ALL_SHADOWS,
  BOSS_DROPS,
  CATALOG_ITEMS,
  CHALLENGE_TYPES,
  createFreshResetState,
  ONE_HOUR_MS
} from './data/gameData';
import {
  auth,
  isNativeAndroidApk,
  signInWithGooglePopup,
  signOutFirebase
} from './firebase';
import type {
  BossContribution,
  ConsumableId,
  EquipmentConfig,
  GameState,
  GuildChallenge,
  PortalTemplate,
  StatKey,
  TabId
} from './types/game';
import {
  isBgmPlaying,
  pauseAllAudioForBackground,
  playSystemSfx,
  startSystemBgm,
  stopSystemBgm,
  subscribeBgmState
} from './utils/audio';
import {
  cancelRestCompletedNotification,
  fireRestCompletedWebNotification,
  hasNotificationPermission,
  requestWorkoutNotificationPermission,
  scheduleDailyBrasiliaReminder,
  scheduleRestCompletedNotification
} from './utils/notifications';
import {
  attackBossAsMainPlayer,
  ensureBossWeekAndDaySync,
  getContributionRewardBreakdown,
  getMainPlayerId
} from './utils/bossEngine';
import { completeBossTrialForNextStrike } from './utils/bossTrialEngine';
import {
  formatCountdownHHMMSS,
  getBrasiliaClockString,
  getBrasiliaDateString,
  getBrasiliaWeekKey,
  getSecondsUntilBrasiliaMidnight
} from './utils/brasiliaTime';
import {
  attackOnlineRaidBoss,
  buildCloudSyncSignature,
  claimOnlineRaidReward,
  completeOnlineChallenge,
  createOnlineChallenge,
  ensureOnlineRaidExists,
  fetchLiveFriends,
  findHunterOnline,
  getFriendCodeForUid,
  getRaidId,
  loadCloudUserSave,
  mergeRaidIntoWeeklyBossState,
  normalizeRoomCode,
  subscribeOnlineChallenges,
  subscribeOnlineRaid,
  syncHunterProfileAndSave,
  type OnlineChallengeDoc,
  type OnlineRaidSnapshot
} from './utils/cloudSync';
import { sanitizePositiveInt, sanitizeText } from './utils/sanitize';
import {
  downloadBackupFile,
  loadGameState,
  parseImportedJsonState,
  saveGameState
} from './utils/storage';
import {
  getCombatPower,
  getEffectiveStats,
  getRankObj,
  getXpNeeded
} from './utils/workoutEngine';

const TAB_ORDER: TabId[] = ['daily', 'status', 'equip', 'portals', 'castle', 'shop', 'guild', 'account'];

export function App() {
  const [state, setState] = useState<GameState>(() => {
    const loaded = loadGameState(Date.now());
    return ensureBossWeekAndDaySync(loaded.state, Date.now());
  });
  const [activeTab, setActiveTab] = useState<TabId>('daily');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toastMsg, setToastMsg] = useState<string>('');
  const [portalDiffMult, setPortalDiffMult] = useState<number>(1);
  const [bgmActive, setBgmActive] = useState<boolean>(false);

  // Rest timer state
  const [restSecondsLeft, setRestSecondsLeft] = useState<number | null>(null);
  const [restLabel, setRestLabel] = useState<string>('Fórmula AGI/VIT');

  // Modals & Online Firebase state
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [apkModalOpen, setApkModalOpen] = useState<boolean>(false);
  const [challengeTarget, setChallengeTarget] = useState<{ uid: string; name: string } | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');
  const [syncingCloud, setSyncingCloud] = useState<boolean>(false);
  const [raidLoading, setRaidLoading] = useState<boolean>(false);
  const [onlineChallenges, setOnlineChallenges] = useState<OnlineChallengeDoc[]>([]);

  const toastTimerRef = useRef<number | null>(null);
  const mutedRef = useRef<boolean>(state.muted);
  mutedRef.current = state.muted;
  const restLabelRef = useRef<string>(restLabel);
  restLabelRef.current = restLabel;
  const stateRef = useRef<GameState>(state);
  stateRef.current = state;
  const lastSyncedSigRef = useRef<string>('');
  const raidSnapshotRef = useRef<OnlineRaidSnapshot | null>(null);
  const raidContribsRef = useRef<{ contribs: BossContribution[]; claimedBy: string[] }>({
    contribs: [],
    claimedBy: []
  });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 3400);
  };

  // Sync penalty body class and localStorage on every state update
  useEffect(() => {
    document.body.classList.toggle('penalty-mode', state.penaltyMode);
    saveGameState(state);
    if (state.muted && isBgmPlaying()) {
      stopSystemBgm();
      setBgmActive(false);
    }
  }, [state]);

  // Pause Web Audio & AudioContext when app goes to background or screen locks, and sync daily reminder if allowed
  useEffect(() => {
    const unsubBgm = subscribeBgmState(setBgmActive);

    const handleVisibilityChange = () => {
      if (document.hidden) {
        pauseAllAudioForBackground();
      }
    };
    const handlePageHide = () => {
      pauseAllAudioForBackground();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    let activeStateHandle: { remove: () => Promise<void> } | null = null;
    let pauseHandle: { remove: () => Promise<void> } | null = null;
    if (isNativeAndroidApk()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          pauseAllAudioForBackground();
        }
      })
        .then((handle) => {
          activeStateHandle = handle;
        })
        .catch(() => {});
      CapacitorApp.addListener('pause', () => {
        pauseAllAudioForBackground();
      })
        .then((handle) => {
          pauseHandle = handle;
        })
        .catch(() => {});

      hasNotificationPermission()
        .then((granted) => {
          if (granted) {
            scheduleDailyBrasiliaReminder(stateRef.current.alarmTime).catch(() => {});
          }
        })
        .catch(() => {});
    }

    return () => {
      unsubBgm();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      if (activeStateHandle) activeStateHandle.remove().catch(() => {});
      if (pauseHandle) pauseHandle.remove().catch(() => {});
    };
  }, []);

  // Firebase Auth listener + Cloud Save Hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setOnlineChallenges([]);
        if (!stateRef.current.authDismissed) {
          setAuthModalOpen(true);
        }
        return;
      }

      try {
        const { mergedState, hadCloudSave } = await loadCloudUserSave(user, stateRef.current);
        const liveFriends = await fetchLiveFriends(mergedState.friends).catch(() => []);
        const existingNpcs = mergedState.guildFriends.filter((f) => f.uid.startsWith('npc_') || !f.isOnline);
        const liveIds = new Set(liveFriends.map((f) => f.uid));
        const finalState: GameState = {
          ...mergedState,
          guildFriends: [...liveFriends, ...existingNpcs.filter((n) => !liveIds.has(n.uid))]
        };

        lastSyncedSigRef.current = hadCloudSave ? buildCloudSyncSignature(finalState) : '';
        setState(finalState);

        if (!hadCloudSave) {
          await syncHunterProfileAndSave(finalState, user);
          lastSyncedSigRef.current = buildCloudSyncSignature(finalState);
        }
      } catch (err) {
        console.error('Firebase load error:', err);
      }
    });

    return () => unsub();
  }, []);

  // Debounced auto-save to Firestore whenever user state changes meaningfully
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const sig = buildCloudSyncSignature(state);
    if (sig === lastSyncedSigRef.current) return;

    const timer = window.setTimeout(async () => {
      setSyncingCloud(true);
      try {
        await syncHunterProfileAndSave(stateRef.current, firebaseUser);
        lastSyncedSigRef.current = buildCloudSyncSignature(stateRef.current);
        setState((prev) => ({ ...prev, lastCloudSync: new Date().toISOString() }));
      } catch (err) {
        console.error('Cloud sync error:', err);
      } finally {
        setSyncingCloud(false);
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [authReady, firebaseUser?.uid, state]);

  // Live Weekly Cooperative Raid subscription
  const activeRoomCode = normalizeRoomCode(state.activeRaidRoom);
  const currentWeekKey = getBrasiliaWeekKey(nowMs);
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let cancelled = false;
    let unsub: (() => void) | null = null;
    const raidId = getRaidId(currentWeekKey, activeRoomCode);

    setRaidLoading(true);
    ensureOnlineRaidExists(activeRoomCode, firebaseUser.uid, Date.now())
      .then(() => {
        if (cancelled) return;
        unsub = subscribeOnlineRaid(
          raidId,
          (raidSnap) => {
            raidSnapshotRef.current = raidSnap;
            setRaidLoading(false);
            setState((prev) => ({
              ...prev,
              weeklyBoss: mergeRaidIntoWeeklyBossState(
                prev.weeklyBoss,
                raidSnap,
                raidContribsRef.current.contribs,
                raidContribsRef.current.claimedBy
              )
            }));
          },
          (contribs, claimedBy) => {
            raidContribsRef.current = { contribs, claimedBy };
            setState((prev) => ({
              ...prev,
              weeklyBoss: mergeRaidIntoWeeklyBossState(
                prev.weeklyBoss,
                raidSnapshotRef.current,
                contribs,
                claimedBy
              )
            }));
          },
          (err) => {
            console.error('Raid snapshot error:', err);
            setRaidLoading(false);
          }
        );
      })
      .catch((err) => {
        console.error('Raid init error:', err);
        setRaidLoading(false);
      });

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [authReady, firebaseUser?.uid, activeRoomCode, currentWeekKey]);

  // Live Guild Challenges subscription
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setOnlineChallenges([]);
      return;
    }
    const unsub = subscribeOnlineChallenges(
      firebaseUser.uid,
      (list) => setOnlineChallenges(list),
      (err) => console.error('Challenges listener error:', err)
    );
    return () => unsub();
  }, [authReady, firebaseUser?.uid]);

  // 1-second Brasília (UTC-3) clock, midnight rollover, weekly Boss rotation, and active timers
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      setState((prev) => {
        const currentBrDate = getBrasiliaDateString(now);
        let next = ensureBossWeekAndDaySync(prev, now);
        let changed = next !== prev;

        // Midnight Brasília rollover check
        if (next.lastDailyDateBr !== currentBrDate) {
          changed = true;
          if (!next.dailyCompleted && !next.penaltyMode) {
            if ((next.consumables.potion || 0) > 0) {
              next = {
                ...next,
                consumables: {
                  ...next.consumables,
                  potion: next.consumables.potion - 1
                },
                potions: next.consumables.potion - 1,
                lastDailyDateBr: currentBrDate,
                dailyStartTs: now,
                dailyChecks: [false, false, false, false],
                dailyCompleted: false,
                workoutVersion: next.workoutVersion + 1
              };
            } else {
              playSystemSfx('penalty', mutedRef.current);
              next = {
                ...next,
                penaltyMode: true,
                streak: 0,
                lastDailyDateBr: currentBrDate,
                dailyStartTs: now,
                dailyChecks: [false, false, false, false],
                dailyCompleted: false,
                workoutVersion: next.workoutVersion + 1
              };
            }
          } else {
            next = {
              ...next,
              lastDailyDateBr: currentBrDate,
              dailyStartTs: now,
              dailyCompleted: false,
              dailyChecks: [false, false, false, false],
              workoutVersion: next.workoutVersion + 1
            };
          }
        }

        // Active Portal 1h deadline check
        if (next.activePortalSession && now >= next.activePortalSession.deadlineTs) {
          changed = true;
          const isRed = next.activePortalSession.isRed;
          playSystemSfx('rest', mutedRef.current);
          next = {
            ...next,
            portalRotation: isRed ? next.portalRotation : next.portalRotation + 1,
            redPortalRotation: isRed ? next.redPortalRotation + 1 : next.redPortalRotation,
            activePortalSession: null
          };
        }

        return changed ? next : prev;
      });

      // Rest countdown tick
      setRestSecondsLeft((prevSec) => {
        if (prevSec === null) return null;
        if (prevSec <= 1) {
          playSystemSfx('rest', mutedRef.current);
          cancelRestCompletedNotification().catch(() => {});
          fireRestCompletedWebNotification(restLabelRef.current).catch(() => {});
          showToast('⏱️ Descanso finalizado! Próxima série.');
          return null;
        }
        return prevSec - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  // Touch swipe navigation across the 8 tabs
  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      if (authModalOpen || profileModalOpen || resetModalOpen || apkModalOpen || challengeTarget) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking || !e.changedTouches.length) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.45) {
        setActiveTab((curr) => {
          const idx = TAB_ORDER.indexOf(curr);
          if (dx < 0 && idx < TAB_ORDER.length - 1) return TAB_ORDER[idx + 1];
          if (dx > 0 && idx > 0) return TAB_ORDER[idx - 1];
          return curr;
        });
      }
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchend', onTouchEnd);
    };
  }, [authModalOpen, profileModalOpen, resetModalOpen, apkModalOpen, challengeTarget]);

  /**
   * Applies XP & Gold and awards +2 status points on every level-up.
   */
  const applyRewards = (
    draft: GameState,
    rawXp: number,
    rawGold: number,
    options?: { exactDaily?: boolean; honorGain?: number }
  ): { next: GameState; xpGain: number; goldGain: number; leveledUp: boolean } => {
    const eff = getEffectiveStats(draft);
    const goldMult = options?.exactDaily ? 1 : 1 + (eff.INT - 10) * 0.025;
    const xpGain = Math.round(rawXp);
    const goldGain = Math.round(rawGold * goldMult);

    let nextXp = draft.xp + xpGain;
    let nextGold = draft.gold + goldGain;
    let nextLevel = draft.level;
    let nextPoints = draft.points;
    let nextKeyCastle = draft.keyCastle;
    let leveledUp = false;

    const nextShadows = draft.shadows.map((sh) => {
      if (!sh.equipped) return sh;
      let sxp = sh.xp + Math.round(xpGain * 0.6);
      let slvl = sh.lvl;
      const need = 80 + slvl * 45;
      if (sxp >= need) {
        sxp -= need;
        slvl += 1;
      }
      return { ...sh, xp: sxp, lvl: slvl };
    });

    const rank = getRankObj(nextLevel);
    while (nextXp >= getXpNeeded(nextLevel)) {
      if (nextLevel >= rank.maxLvl && rank.id !== 'S') {
        nextXp = getXpNeeded(nextLevel);
        break;
      }
      nextXp -= getXpNeeded(nextLevel);
      nextLevel += 1;
      nextPoints += 2; // Leveling up grants +2 status points
      leveledUp = true;
      if (nextLevel >= 21 && !nextKeyCastle) {
        nextKeyCastle = true;
      }
    }

    return {
      next: {
        ...draft,
        xp: nextXp,
        gold: nextGold,
        level: nextLevel,
        points: nextPoints,
        keyCastle: nextKeyCastle,
        guildHonor: draft.guildHonor + (options?.honorGain || 0),
        shadows: nextShadows
      },
      xpGain,
      goldGain,
      leveledUp
    };
  };

  const grantDailyBossBonusAttack = (draft: GameState, now: number): { next: GameState; granted: boolean } => {
    const synced = ensureBossWeekAndDaySync(draft, now);
    if (synced.dailyBossTracker.bonusAttacksEarned >= 2) {
      return { next: synced, granted: false };
    }
    return {
      next: {
        ...synced,
        dailyBossTracker: {
          ...synced.dailyBossTracker,
          bonusAttacksEarned: synced.dailyBossTracker.bonusAttacksEarned + 1
        }
      },
      granted: true
    };
  };

  // --- Daily Handlers ---
  const handleToggleDailyCheck = (idx: number) => {
    if (state.dailyCompleted) return;
    playSystemSfx('click', state.muted);
    setState((prev) => {
      const checks = [...prev.dailyChecks];
      checks[idx] = !checks[idx];
      return { ...prev, dailyChecks: checks };
    });
  };

  const handleClaimDaily = () => {
    if (state.penaltyMode) {
      showToast('Saia da Zona de Penalidade primeiro!');
      return;
    }
    if (state.dailyCompleted) {
      showToast('Missão diária já concluída hoje (Brasília)!');
      return;
    }
    if (!state.dailyChecks.every(Boolean)) {
      showToast('Marque todos os 4 exercícios antes de concluir.');
      return;
    }

    const now = Date.now();
    const withStreak: GameState = {
      ...state,
      dailyCompleted: true,
      streak: state.streak + 1,
      promoProgress: state.promoProgress + 1,
      workoutVersion: state.workoutVersion + 1
    };

    const rewarded = applyRewards(withStreak, 250, 120, { exactDaily: true });
    const bonusRes = grantDailyBossBonusAttack(rewarded.next, now);

    setState(bonusRes.next);
    playSystemSfx(rewarded.leveledUp ? 'levelup' : 'boss_clear', state.muted);
    showToast(
      `Missão Concluída! +250 XP · +120 Ouro${
        rewarded.leveledUp ? ' · Subiu de Nível (+2 pts)!' : ''
      }${bonusRes.granted ? ' · +1 Ataque Bônus no Boss!' : ''}`
    );
  };

  const handleTriggerPenalty = () => {
    if ((state.consumables.potion || 0) > 0) {
      setState((prev) => ({
        ...prev,
        consumables: { ...prev.consumables, potion: prev.consumables.potion - 1 },
        potions: prev.consumables.potion - 1
      }));
      showToast('🧪 Poção de Recuperação usada! Penalidade evitada.');
      return;
    }
    playSystemSfx('penalty', state.muted);
    setState((prev) => ({ ...prev, penaltyMode: true, streak: 0 }));
    showToast('🚨 Zona de Penalidade ativada!');
  };

  const handleCompletePenalty = () => {
    const now = Date.now();
    playSystemSfx('levelup', state.muted);
    setState((prev) => ({
      ...prev,
      penaltyMode: false,
      dailyStartTs: now,
      lastDailyDateBr: getBrasiliaDateString(now),
      dailyCompleted: false,
      dailyChecks: [false, false, false, false]
    }));
    showToast('Você sobreviveu à Zona de Penalidade!');
  };

  // --- Status & Equipment Handlers ---
  const handleAddStat = (key: StatKey) => {
    if (state.points <= 0) return;
    playSystemSfx('click', state.muted);
    setState((prev) => ({
      ...prev,
      points: prev.points - 1,
      stats: { ...prev.stats, [key]: prev.stats[key] + 1 },
      workoutVersion: prev.workoutVersion + 1
    }));
    showToast(`+1 ${key} aplicado! Treino adaptativo recalculado.`);
  };

  const handleCompletePromotion = () => {
    const rank = getRankObj(state.level);
    if (state.promoProgress < rank.promoGoal || rank.id === 'S') return;
    playSystemSfx('levelup', state.muted);
    setState((prev) => {
      let nextClass = prev.hunterClass;
      if (rank.id === 'C') nextClass = 'Necromante';
      if (rank.id === 'A') nextClass = 'Monarca das Sombras';
      return {
        ...prev,
        promoProgress: 0,
        level: prev.level + 1,
        points: prev.points + 2,
        hunterClass: nextClass
      };
    });
    showToast('🎉 Promoção concluída! Novo Rank desbloqueado.');
  };

  const handleToggleEquipment = (key: keyof EquipmentConfig) => {
    playSystemSfx('click', state.muted);
    setState((prev) => {
      const nextEq = { ...prev.equipment, [key]: !prev.equipment[key] };
      return {
        ...prev,
        equipment: nextEq,
        hasDumbbells: nextEq.dumbbells,
        workoutVersion: prev.workoutVersion + 1
      };
    });
  };

  const handleUpdateDumbbellKg = (kg: number) => {
    const safeKg = sanitizePositiveInt(kg, 10, 2, 200);
    setState((prev) => ({ ...prev, dumbbellKg: safeKg }));
  };

  const handleEnableNotifications = async () => {
    const perm = await requestWorkoutNotificationPermission();
    if (!perm.granted) {
      showToast(perm.message);
      return;
    }
    const scheduled = await scheduleDailyBrasiliaReminder(state.alarmTime, { notifyNow: true });
    if (scheduled) {
      showToast(`🔔 Alertas ativados para ${state.alarmTime} (Brasília)!`);
    } else {
      showToast('Permissão concedida, mas não foi possível agendar o alerta.');
    }
  };

  // --- Equip & Shadows ---
  const handleToggleEquip = (itemId: string) => {
    const item = [...CATALOG_ITEMS, ...BOSS_DROPS].find((i) => i.id === itemId);
    if (!item || item.type === 'consumable') return;
    playSystemSfx('click', state.muted);
    const slot = item.type;
    setState((prev) => ({
      ...prev,
      equipped: {
        ...prev.equipped,
        [slot]: prev.equipped[slot] === itemId ? null : itemId
      }
    }));
  };

  const handleToggleShadow = (shadowId: string) => {
    const target = state.shadows.find((s) => s.id === shadowId);
    if (!target) return;
    if (!target.equipped && state.shadows.filter((s) => s.equipped).length >= 3) {
      showToast('Máximo de 3 sombras ativas simultaneamente.');
      return;
    }
    playSystemSfx('click', state.muted);
    setState((prev) => ({
      ...prev,
      shadows: prev.shadows.map((s) => (s.id === shadowId ? { ...s, equipped: !s.equipped } : s))
    }));
  };

  // --- Portals ---
  const handleEnterPortal = (
    portalObj: PortalTemplate & { isRed: boolean; name: string },
    diffMult: number
  ) => {
    if (state.penaltyMode) {
      showToast('Bloqueado na Zona de Penalidade!');
      return;
    }
    const now = Date.now();
    if (now < (state.nextPortalUnlockTs || 0)) {
      const remMin = Math.ceil((state.nextPortalUnlockTs - now) / 60000);
      showToast(`⏳ Aguarde o intervalo (${remMin} min restantes) para entrar em outro portal.`);
      return;
    }
    if (
      state.activePortalSession &&
      now < state.activePortalSession.deadlineTs &&
      state.activePortalSession.name !== portalObj.name
    ) {
      showToast(`Conclua ou abandone "${state.activePortalSession.name}" primeiro.`);
      return;
    }

    const eff = getEffectiveStats(state);
    const mult = diffMult * (portalObj.isRed ? 1.85 : 1);
    const xp = Math.round((60 + state.level * 11) * mult);
    const gold = Math.round((35 + state.level * 4.5) * mult * (1 + (eff.INT - 10) * 0.025));
    const attrPool: StatKey[] = ['FOR', 'AGI', 'VIT', 'SEN', 'INT'];
    const statKey = portalObj.isRed
      ? attrPool[state.redPortalRotation % attrPool.length]
      : attrPool[(state.level + state.portalRotation) % attrPool.length];
    const statGain = portalObj.isRed ? 2 : diffMult >= 1.5 ? 1 : 0;

    setState((prev) => ({
      ...prev,
      activePortalSession: {
        name: portalObj.name,
        boss: portalObj.boss,
        desc: portalObj.desc,
        isRed: portalObj.isRed,
        diffMult,
        tasks: portalObj.tasks,
        checks: portalObj.tasks.map(() => false),
        rewards: { xp, gold, statKey, statGain },
        startedAt: now,
        deadlineTs: now + ONE_HOUR_MS
      }
    }));
  };

  const handleTogglePortalTask = (idx: number) => {
    playSystemSfx('click', state.muted);
    setState((prev) => {
      if (!prev.activePortalSession) return prev;
      const checks = [...prev.activePortalSession.checks];
      checks[idx] = !checks[idx];
      return { ...prev, activePortalSession: { ...prev.activePortalSession, checks } };
    });
  };

  const handleCompletePortal = () => {
    const sess = state.activePortalSession;
    if (!sess) return;
    const now = Date.now();
    if (now > sess.deadlineTs) {
      showToast('Prazo de 1 hora encerrado.');
      setState((prev) => ({ ...prev, activePortalSession: null }));
      return;
    }
    if (!sess.checks.every(Boolean)) {
      showToast('Marque todos os objetivos da masmorra.');
      return;
    }

    let nextState: GameState = {
      ...state,
      promoProgress: state.promoProgress + 1,
      portalRotation: sess.isRed ? state.portalRotation : state.portalRotation + 1,
      redPortalRotation: sess.isRed ? state.redPortalRotation + 1 : state.redPortalRotation,
      nextPortalUnlockTs: now + ONE_HOUR_MS,
      activePortalSession: null
    };

    if (sess.rewards.statGain > 0) {
      nextState = {
        ...nextState,
        stats: {
          ...nextState.stats,
          [sess.rewards.statKey]: nextState.stats[sess.rewards.statKey] + sess.rewards.statGain
        }
      };
    }

    if (Math.random() < (sess.isRed ? 0.42 : 0.22) * sess.diffMult) {
      const drop = BOSS_DROPS[Math.floor(Math.random() * BOSS_DROPS.length)];
      if (!nextState.inventory.includes(drop.id)) {
        nextState = { ...nextState, inventory: [...nextState.inventory, drop.id] };
        showToast(`🎁 DROP DO CHEFE: ${drop.name}!`);
      }
    }

    if (nextState.level >= 15 || nextState.hunterClass !== 'Nenhuma' || sess.isRed) {
      const lockedShadows = ALL_SHADOWS.filter(
        (m) => !nextState.shadows.some((owned) => owned.id === m.id)
      );
      if (lockedShadows.length > 0 && Math.random() < (sess.isRed ? 0.45 : 0.25) * sess.diffMult) {
        const newSh = lockedShadows[0];
        nextState = {
          ...nextState,
          shadows: [
            ...nextState.shadows,
            {
              id: newSh.id,
              lvl: 1,
              xp: 0,
              equipped: nextState.shadows.filter((s) => s.equipped).length < 3
            }
          ]
        };
        showToast(`🟣 ERGA-SE! Sombra extraída: ${newSh.name}!`);
      }
    }

    const rew = applyRewards(nextState, sess.rewards.xp, sess.rewards.gold);
    const bonusRes = grantDailyBossBonusAttack(rew.next, now);

    setState(bonusRes.next);
    playSystemSfx(rew.leveledUp ? 'levelup' : 'boss_clear', state.muted);
    showToast(
      `Dungeon concluída! +${rew.xpGain} XP · +${rew.goldGain} Ouro${
        bonusRes.granted ? ' · +1 Ataque Bônus no Boss!' : ''
      }`
    );
  };

  // --- Castle ---
  const handleAdvanceCastleFloor = () => {
    if (!state.keyCastle) return;
    const floor = state.castleFloor;
    let nextState: GameState = {
      ...state,
      castleFloor: floor < 100 ? floor + 1 : floor,
      keyGate: floor === 1 ? true : state.keyGate,
      keyCartenon: floor >= 75 ? true : state.keyCartenon
    };
    const rew = applyRewards(nextState, 90 + floor * 14, 45 + floor * 5);
    setState(rew.next);
    playSystemSfx(rew.leveledUp ? 'levelup' : 'boss_clear', state.muted);
    if (floor === 1 && !state.keyGate) {
      showToast('🔥 Cérbero derrotado! Chave da Porta do Castelo obtida!');
    } else if (floor === 75 && !state.keyCartenon) {
      showToast('🗝️ Chave Misteriosa (Templo de Cartenon) obtida no Andar 75!');
    } else {
      showToast(`Andar ${floor} conquistado! +${rew.xpGain} XP · +${rew.goldGain} Ouro`);
    }
  };

  // --- Shop ---
  const handleBuyItem = (itemId: string) => {
    if (state.penaltyMode) {
      showToast('Loja bloqueada na Zona de Penalidade!');
      return;
    }
    const item = CATALOG_ITEMS.find((i) => i.id === itemId);
    if (!item || state.gold < item.price) {
      showToast('Ouro insuficiente!');
      return;
    }
    if (item.type !== 'consumable' && state.inventory.includes(item.id)) {
      showToast('Você já possui este item!');
      return;
    }
    playSystemSfx('click', state.muted);
    setState((prev) => {
      if (item.type === 'consumable') {
        const key = item.id as ConsumableId;
        const nextQty = (prev.consumables[key] || 0) + 1;
        return {
          ...prev,
          gold: prev.gold - item.price,
          consumables: { ...prev.consumables, [key]: nextQty },
          potions: key === 'potion' ? nextQty : prev.potions
        };
      }
      return {
        ...prev,
        gold: prev.gold - item.price,
        inventory: [...prev.inventory, item.id]
      };
    });
    showToast(`Adquirido: ${item.name}`);
  };

  const handleUseConsumable = (itemId: ConsumableId) => {
    if ((state.consumables[itemId] || 0) <= 0) return;
    playSystemSfx('levelup', state.muted);
    setState((prev) => {
      const nextQty = prev.consumables[itemId] - 1;
      let draft: GameState = {
        ...prev,
        consumables: { ...prev.consumables, [itemId]: nextQty },
        potions: itemId === 'potion' ? nextQty : prev.potions
      };
      if (itemId === 'purified_water') {
        draft = applyRewards(draft, 35, 15).next;
      } else if (itemId === 'mana_stone') {
        draft = applyRewards({ ...draft, points: draft.points + 1 }, 50, 0).next;
      } else if (itemId === 'crystal_shard') {
        draft = {
          ...draft,
          stats: {
            ...draft.stats,
            FOR: draft.stats.FOR + 1,
            AGI: draft.stats.AGI + 1
          }
        };
      }
      return draft;
    });
    showToast('Consumível aplicado!');
  };

  // --- Guild & Cooperative Weekly Boss ---
  const handleSelectBossTrialOption = (optionIdx: number) => {
    playSystemSfx('click', state.muted);
    const todayBr = getBrasiliaDateString(Date.now());
    setState((prev) => ({
      ...prev,
      bossTrial: {
        dateBr: todayBr,
        unlockedAttacksToday:
          prev.bossTrial?.dateBr === todayBr ? prev.bossTrial.unlockedAttacksToday : 0,
        selectedOptionIdx: Math.max(0, Math.min(2, optionIdx)),
        lastCompletedTitle:
          prev.bossTrial?.dateBr === todayBr ? prev.bossTrial.lastCompletedTitle : ''
      }
    }));
  };

  const handleCompleteBossTrial = (optionTitle: string) => {
    const res = completeBossTrialForNextStrike(state, optionTitle, Date.now());
    setState(res.nextState);
    playSystemSfx('levelup', state.muted);
    showToast(`🔓 Prova concluída (${optionTitle})! Ataque #${res.unlockedSlot} liberado.`);
  };

  const handleAttackBoss = async () => {
    if (firebaseUser) {
      try {
        const outcome = await attackOnlineRaidBoss(activeRoomCode, state, firebaseUser, Date.now());
        setState(outcome.nextState);
        if (outcome.ok) {
          playSystemSfx(outcome.bossDefeatedNow ? 'boss_clear' : 'boss_hit', state.muted);
        }
        showToast(outcome.message);
      } catch (err) {
        console.error(err);
        showToast('Erro ao sincronizar ataque online com o Firebase.');
      }
      return;
    }

    const outcome = attackBossAsMainPlayer(state, Date.now());
    setState(outcome.nextState);
    if (outcome.ok) {
      playSystemSfx(outcome.bossDefeatedNow ? 'boss_clear' : 'boss_hit', state.muted);
    }
    showToast(outcome.message);
  };

  const handleClaimBossReward = async () => {
    const myId = firebaseUser?.uid || getMainPlayerId(state);
    const breakdown = getContributionRewardBreakdown(state.weeklyBoss, myId);
    if (!breakdown.canClaim) {
      showToast(
        breakdown.alreadyClaimed
          ? 'Você já resgatou sua recompensa deste Boss semanal.'
          : 'Recompensa indisponível.'
      );
      return;
    }

    if (firebaseUser) {
      try {
        const raidId = getRaidId(currentWeekKey, activeRoomCode);
        await claimOnlineRaidReward(raidId, firebaseUser.uid);
      } catch (err) {
        console.error(err);
        showToast('Erro ao resgatar recompensa no servidor.');
        return;
      }
    }

    const withClaim: GameState = {
      ...state,
      weeklyBoss: {
        ...state.weeklyBoss,
        claimedBy: [...state.weeklyBoss.claimedBy, myId]
      }
    };
    const rew = applyRewards(withClaim, breakdown.xp, breakdown.gold, {
      exactDaily: true,
      honorGain: breakdown.honor
    });
    setState(rew.next);
    playSystemSfx('levelup', state.muted);
    showToast(
      `🏆 Recompensa resgatada (${breakdown.sharePct}% dano): +${rew.xpGain} XP · +${rew.goldGain} Ouro · +${breakdown.honor} Honra!`
    );
  };

  const handleAddFriend = async (rawQuery: string) => {
    const q = sanitizeText(rawQuery, { maxLength: 500 });
    if (!q) {
      showToast('Digite um Código de Amigo, e-mail Google, nome ou convite.');
      return;
    }

    if (firebaseUser) {
      try {
        const onlineFriend = await findHunterOnline(q);
        if (onlineFriend) {
          if (onlineFriend.uid === firebaseUser.uid) {
            showToast('Você não pode adicionar a si mesmo!');
            return;
          }
          setState((prev) => ({
            ...prev,
            friends: Array.from(new Set([...prev.friends, onlineFriend.uid])),
            guildFriends: [
              onlineFriend,
              ...prev.guildFriends.filter((f) => f.uid !== onlineFriend.uid)
            ]
          }));
          showToast(`🌐 Caçador ${onlineFriend.name} (${onlineFriend.rank}) adicionado online!`);
          return;
        }
      } catch (err) {
        console.error('Online friend search error:', err);
      }
    }

    try {
      const decoded = JSON.parse(decodeURIComponent(escape(atob(q))));
      if (decoded && decoded.name) {
        const cleanName = sanitizeText(decoded.name, { maxLength: 40, allowEmpty: false, fallback: 'Aliado' });
        const uid = sanitizeText(decoded.uid, { maxLength: 64, allowEmpty: false, fallback: `friend_${Date.now()}` });
        setState((prev) => ({
          ...prev,
          guildFriends: [
            ...prev.guildFriends.filter((f) => f.uid !== uid),
            {
              uid,
              name: cleanName,
              email: sanitizeText(decoded.email, { maxLength: 80, fallback: 'Convite' }),
              rank: sanitizeText(decoded.rank, { maxLength: 20, fallback: 'Rank E' }),
              level: sanitizePositiveInt(decoded.level, 1, 1, 200),
              hunterClass: sanitizeText(decoded.hunterClass, { maxLength: 32, fallback: 'Nenhuma' }),
              power: sanitizePositiveInt(decoded.power, 0, 0, 999999),
              streak: sanitizePositiveInt(decoded.streak, 0, 0, 99999),
              shadowsCount: sanitizePositiveInt(decoded.shadowsCount, 0, 0, 16),
              photo: ''
            }
          ]
        }));
        showToast(`Caçador ${cleanName} adicionado à Guilda!`);
        return;
      }
    } catch {
      // Not a base64 invite payload; create local friend card
    }

    if (firebaseUser) {
      showToast('Caçador não encontrado no Firebase. Confira o Código de 8 letras ou o e-mail (ele precisa ter entrado com Google).');
      return;
    }

    const cleanName = sanitizeText(q.includes('@') ? q.split('@')[0] : q, {
      maxLength: 32,
      allowEmpty: false,
      fallback: 'Aliado'
    });
    const uid = `friend_${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    setState((prev) => ({
      ...prev,
      guildFriends: [
        ...prev.guildFriends.filter((f) => f.uid !== uid),
        {
          uid,
          name: cleanName,
          email: q.includes('@') ? q : `${cleanName.toLowerCase()}@gmail.com`,
          rank: 'Rank E',
          level: 1,
          hunterClass: 'Nenhuma',
          power: 0,
          streak: 0,
          shadowsCount: 0,
          photo: ''
        }
      ]
    }));
    showToast(`${cleanName} adicionado à Guilda (Offline)!`);
  };

  const handleRefreshFriends = async () => {
    if (!firebaseUser) return;
    try {
      const uids = Array.from(
        new Set([
          ...state.friends,
          ...state.guildFriends.filter((f) => f.isOnline).map((f) => f.uid)
        ])
      );
      if (uids.length === 0) {
        showToast('Adicione um amigo online primeiro para atualizar os status.');
        return;
      }
      const fresh = await fetchLiveFriends(uids);
      const freshIds = new Set(fresh.map((f) => f.uid));
      setState((prev) => ({
        ...prev,
        guildFriends: [
          ...fresh,
          ...prev.guildFriends.filter((f) => !freshIds.has(f.uid))
        ]
      }));
      showToast(`🔄 ${fresh.length} amigo(s) atualizados da nuvem!`);
    } catch (err) {
      console.error(err);
      showToast('Erro ao atualizar amigos online.');
    }
  };

  const handleCopyFriendCode = (code: string) => {
    if (!code) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    showToast(`📋 Código de Amigo copiado: ${code}`);
  };

  const handleCopyInvite = () => {
    const rank = getRankObj(state.level);
    const uid = firebaseUser?.uid || getMainPlayerId(state);
    const payload = btoa(
      unescape(
        encodeURIComponent(
          JSON.stringify({
            uid,
            friendCode: firebaseUser ? getFriendCodeForUid(firebaseUser.uid) : undefined,
            name: state.name,
            email: state.googleUser?.email || '',
            rank: rank.name,
            level: state.level,
            hunterClass: state.hunterClass,
            power: getCombatPower(state),
            streak: state.streak,
            shadowsCount: state.shadows.length
          })
        )
      )
    );
    if (navigator.clipboard) {
      navigator.clipboard.writeText(payload).catch(() => {});
    }
    showToast('📋 Código de convite da Guilda copiado!');
  };

  const handleConfirmChallenge = async (typeKey: 'pushups' | 'squats' | 'power') => {
    if (!challengeTarget) return;
    const meta = CHALLENGE_TYPES[typeKey];
    const targetFriend = state.guildFriends.find((f) => f.uid === challengeTarget.uid);
    const isRealOnlineTarget =
      Boolean(firebaseUser) &&
      !challengeTarget.uid.startsWith('npc_') &&
      !challengeTarget.uid.startsWith('friend_') &&
      Boolean(targetFriend?.isOnline);

    if (isRealOnlineTarget && firebaseUser) {
      try {
        await createOnlineChallenge(
          firebaseUser.uid,
          state.name,
          challengeTarget.uid,
          challengeTarget.name,
          typeKey
        );
        setChallengeTarget(null);
        showToast(`🌐 Desafio ao vivo enviado para ${challengeTarget.name}!`);
      } catch (err) {
        console.error(err);
        showToast('Não foi possível enviar desafio online. Verifique se o amigo entrou no app.');
      }
      return;
    }

    const newCh: GuildChallenge = {
      id: `ch_${Date.now()}`,
      fromUid: firebaseUser?.uid || getMainPlayerId(state),
      fromName: state.name,
      toUid: challengeTarget.uid,
      toName: challengeTarget.name,
      typeKey,
      title: meta.title,
      xp: meta.xp,
      gold: meta.gold,
      honor: meta.honor,
      status: 'active',
      createdAt: Date.now()
    };
    setState((prev) => ({ ...prev, localChallenges: [newCh, ...prev.localChallenges] }));
    setChallengeTarget(null);
    showToast(`⚔️ Desafio local criado contra ${newCh.toName}!`);
  };

  const handleCompleteChallenge = async (chId: string, isOnlineChallenge: boolean) => {
    if (isOnlineChallenge && firebaseUser) {
      const ch = onlineChallenges.find((c) => c.id === chId);
      if (!ch || ch.status === 'completed') return;
      try {
        await completeOnlineChallenge(chId, firebaseUser.uid);
        const rew = applyRewards(state, ch.xp, ch.gold, { honorGain: ch.honor });
        setState(rew.next);
        playSystemSfx('levelup', state.muted);
        showToast(`🏆 Duelo ao vivo vencido! +${rew.xpGain} XP · +${rew.goldGain} Ouro · +${ch.honor} Honra`);
      } catch (err) {
        console.error(err);
        showToast('Erro ao concluir duelo online.');
      }
      return;
    }

    const ch = state.localChallenges.find((c) => c.id === chId);
    if (!ch || ch.status === 'completed') return;
    const updated: GameState = {
      ...state,
      localChallenges: state.localChallenges.map((c) =>
        c.id === chId ? { ...c, status: 'completed', completedAt: Date.now() } : c
      )
    };
    const rew = applyRewards(updated, ch.xp, ch.gold, { honorGain: ch.honor });
    setState(rew.next);
    playSystemSfx('levelup', state.muted);
    showToast(`🏆 Desafio vencido! +${rew.xpGain} XP · +${rew.goldGain} Ouro · +${ch.honor} Honra`);
  };

  // --- Audio & Account ---
  const handleGoogleSignIn = async () => {
    if (isNativeAndroidApk()) {
      setAuthError('');
      setAuthModalOpen(true);
      return;
    }
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithGooglePopup();
      setAuthModalOpen(false);
      showToast('🌐 Conectado com Google! Sincronizando Guilda...');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha no login Google.';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Login cancelado. Clique novamente para entrar com Google.');
      } else {
        setAuthError('Não foi possível abrir o login Google. Verifique se pop-ups estão permitidos.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleManualCloudSync = async () => {
    if (!firebaseUser) return;
    setSyncingCloud(true);
    try {
      await syncHunterProfileAndSave(state, firebaseUser);
      lastSyncedSigRef.current = buildCloudSyncSignature(state);
      setState((prev) => ({ ...prev, lastCloudSync: new Date().toISOString() }));
      showToast('☁️ Progresso e Card da Guilda sincronizados na nuvem!');
    } catch (err) {
      console.error(err);
      showToast('Erro ao sincronizar na nuvem.');
    } finally {
      setSyncingCloud(false);
    }
  };
  const handleToggleAudioHeader = () => {
    if (state.muted) {
      const started = startSystemBgm(false);
      setBgmActive(started);
      setState((prev) => ({ ...prev, muted: false }));
      showToast('🔊 Áudio ativado!');
    } else if (!bgmActive) {
      const started = startSystemBgm(false);
      setBgmActive(started);
      showToast('🎵 Música ambiente do Sistema ativada!');
    } else {
      stopSystemBgm();
      setBgmActive(false);
      setState((prev) => ({ ...prev, muted: true }));
      showToast('🔇 Áudio silenciado (salvo no estado).');
    }
  };

  const handleToggleMuteOnly = () => {
    setState((prev) => {
      const nextMuted = !prev.muted;
      if (nextMuted) {
        stopSystemBgm();
        setBgmActive(false);
      }
      return { ...prev, muted: nextMuted };
    });
  };

  const handleSaveName = (rawName: string) => {
    const clean = sanitizeText(rawName, { maxLength: 32, allowEmpty: false, fallback: '' });
    if (!clean) {
      showToast('Digite um nome válido.');
      return;
    }
    setState((prev) => ({ ...prev, name: clean }));
    showToast('Nome atualizado!');
  };

  const handleUploadAvatar = (file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const scale = Math.max(size / img.width, size / img.height);
        const sw = size / scale;
        const sh = size / scale;
        const sx = Math.max(0, (img.width - sw) / 2);
        const sy = Math.max(0, (img.height - sh) / 2);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        setState((prev) => ({ ...prev, avatar: dataUrl, avatarPreset: '' }));
        showToast('Foto de perfil salva!');
      };
      if (typeof ev.target?.result === 'string') {
        img.src = ev.target.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportJson = () => {
    const filename = downloadBackupFile(state, Date.now());
    showToast(`⬇️ Backup exportado: ${filename}`);
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = typeof ev.target?.result === 'string' ? ev.target.result : '';
      const imported = parseImportedJsonState(text, Date.now());
      if (!imported) {
        showToast('Arquivo .JSON inválido ou corrompido.');
        return;
      }
      const synced = ensureBossWeekAndDaySync(imported, Date.now());
      if (firebaseUser) {
        setState({
          ...synced,
          googleUser: {
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || synced.name,
            email: firebaseUser.email || synced.googleUser?.email || '',
            photoURL: firebaseUser.photoURL || synced.googleUser?.photoURL || ''
          },
          weeklyBoss: raidSnapshotRef.current
            ? mergeRaidIntoWeeklyBossState(
                synced.weeklyBoss,
                raidSnapshotRef.current,
                raidContribsRef.current.contribs,
                raidContribsRef.current.claimedBy
              )
            : synced.weeklyBoss
        });
      } else {
        setState(synced);
      }
      showToast('♻️ Progresso restaurado com segurança!');
    };
    reader.readAsText(file);
  };

  const handleShareProgress = () => {
    const rank = getRankObj(state.level);
    const text = `⚔️ ERGA-SE: Workout\nCaçador: ${state.name}\n${rank.name} | Nível ${state.level} | Classe: ${state.hunterClass}\nPoder Total: ${getCombatPower(state)} | Sombras: ${state.shadows.length}/${ALL_SHADOWS.length}`;
    if (navigator.share) {
      navigator.share({ title: 'ERGA-SE: Workout', text }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
      showToast('Resumo copiado para compartilhar!');
    }
  };

  const handleExecuteReset = () => {
    const keepUser = firebaseUser
      ? {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || state.name,
          email: firebaseUser.email || '',
          photoURL: firebaseUser.photoURL || ''
        }
      : state.googleUser;
    const fresh = createFreshResetState(keepUser, Date.now());
    setState(
      firebaseUser && raidSnapshotRef.current
        ? {
            ...fresh,
            weeklyBoss: mergeRaidIntoWeeklyBossState(
              fresh.weeklyBoss,
              raidSnapshotRef.current,
              raidContribsRef.current.contribs,
              raidContribsRef.current.claimedBy
            )
          }
        : fresh
    );
    setResetModalOpen(false);
    showToast('Progresso reiniciado para o Nível 1.');
  };

  const brasiliaDateStr = getBrasiliaDateString(nowMs);
  const brasiliaClockStr = getBrasiliaClockString(nowMs);
  const midnightCountdown = formatCountdownHHMMSS(getSecondsUntilBrasiliaMidnight(nowMs));

  return (
    <div className="min-h-dvh pb-[calc(5.25rem+var(--safe-bottom))]">
      <TopBar
        state={state}
        brasiliaClock={brasiliaClockStr}
        bgmPlaying={bgmActive}
        onOpenProfile={() => setProfileModalOpen(true)}
        onToggleAudio={handleToggleAudioHeader}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[calc(4.5rem+var(--safe-top))] left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-full border border-[var(--sys-accent)] bg-[#0b1936]/95 px-4 py-2 text-center text-xs font-bold text-white shadow-[0_0_18px_var(--sys-accent-glow)]"
        >
          {toastMsg}
        </div>
      )}

      <main className="mx-auto max-w-5xl pt-4 pb-4 pl-[max(0.875rem,var(--safe-left))] pr-[max(0.875rem,var(--safe-right))] sm:pl-[max(1.25rem,var(--safe-left))] sm:pr-[max(1.25rem,var(--safe-right))]">
        <div className="mb-3 flex justify-end empty:hidden">
          <PWAInstallButton variant="compact" />
        </div>
        {activeTab === 'daily' && (
          <DailyTab
            state={state}
            brasiliaDateStr={brasiliaDateStr}
            midnightCountdown={midnightCountdown}
            restSecondsLeft={restSecondsLeft}
            restLabel={restLabel}
            onStartRest={(sec, lbl) => {
              setRestLabel(lbl);
              setRestSecondsLeft(sec);
              scheduleRestCompletedNotification(sec, lbl).catch(() => {});
            }}
            onCancelRest={() => {
              setRestSecondsLeft(null);
              cancelRestCompletedNotification().catch(() => {});
              showToast('⏹️ Cronômetro de descanso cancelado.');
            }}
            onToggleCheck={handleToggleDailyCheck}
            onRotateVariation={() => {
              if (state.dailyCompleted || state.dailyChecks.some(Boolean)) return;
              playSystemSfx('click', state.muted);
              setState((prev) => ({ ...prev, workoutVersion: prev.workoutVersion + 1 }));
              showToast('↻ Ciclo muscular alternado para variar o estímulo de hoje.');
            }}
            onClaimDaily={handleClaimDaily}
            onTriggerPenalty={handleTriggerPenalty}
            onCompletePenalty={handleCompletePenalty}
          />
        )}

        {activeTab === 'status' && (
          <StatusTab
            state={state}
            onAddStat={handleAddStat}
            onCompletePromotion={handleCompletePromotion}
            onToggleEquipment={handleToggleEquipment}
            onUpdateDumbbellKg={handleUpdateDumbbellKg}
            onUpdateAlarmTime={(time) => {
              setState((prev) => ({ ...prev, alarmTime: time }));
              hasNotificationPermission()
                .then((granted) => {
                  if (granted) {
                    scheduleDailyBrasiliaReminder(time).catch(() => {});
                  }
                })
                .catch(() => {});
            }}
            onEnableNotifications={handleEnableNotifications}
          />
        )}

        {activeTab === 'equip' && (
          <EquipTab
            state={state}
            onToggleEquip={handleToggleEquip}
            onToggleShadow={handleToggleShadow}
          />
        )}

        {activeTab === 'portals' && (
          <PortalsTab
            state={state}
            diffMult={portalDiffMult}
            nowMs={nowMs}
            onChangeDiff={setPortalDiffMult}
            onEnterPortal={handleEnterPortal}
          />
        )}

        {activeTab === 'castle' && (
          <CastleTab state={state} onAdvanceFloor={handleAdvanceCastleFloor} />
        )}

        {activeTab === 'shop' && (
          <ShopTab
            state={state}
            onBuyItem={handleBuyItem}
            onUseConsumable={handleUseConsumable}
          />
        )}

        {activeTab === 'guild' && (
          <GuildTab
            state={state}
            nowMs={nowMs}
            isOnline={Boolean(firebaseUser)}
            firebaseUid={firebaseUser?.uid || null}
            onlineChallenges={onlineChallenges}
            raidLoading={raidLoading}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onChangeRaidRoom={(roomCode) => {
              const norm = normalizeRoomCode(roomCode);
              setState((prev) => ({ ...prev, activeRaidRoom: norm }));
              showToast(`🌐 Conectado à Sala Co-op: ${norm}`);
            }}
            onSelectBossTrialOption={handleSelectBossTrialOption}
            onCompleteBossTrial={handleCompleteBossTrial}
            onAttackBoss={handleAttackBoss}
            onClaimBossReward={handleClaimBossReward}
            onAddFriend={handleAddFriend}
            onRefreshFriends={handleRefreshFriends}
            onCopyInvite={handleCopyInvite}
            onCopyFriendCode={handleCopyFriendCode}
            onOpenChallengeModal={(uid, name) => setChallengeTarget({ uid, name })}
            onCompleteChallenge={handleCompleteChallenge}
          />
        )}

        {activeTab === 'account' && (
          <AccountTab
            state={state}
            isOnline={Boolean(firebaseUser)}
            firebaseUid={firebaseUser?.uid || null}
            syncingCloud={syncingCloud}
            onSaveName={handleSaveName}
            onOpenProfile={() => setProfileModalOpen(true)}
            onShareProgress={handleShareProgress}
            onToggleMute={handleToggleMuteOnly}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onSyncNow={handleManualCloudSync}
            onCopyFriendCode={handleCopyFriendCode}
            onDisconnectGoogle={async () => {
              await signOutFirebase().catch(() => {});
              setState((prev) => ({ ...prev, googleUser: null }));
              showToast('Desconectado do Google. Dados locais mantidos.');
            }}
            onOpenApkGuide={() => setApkModalOpen(true)}
            onOpenResetConfirm={() => setResetModalOpen(true)}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
      />

      <AuthGateModal
        open={authModalOpen}
        authBusy={authBusy}
        authError={authError}
        onGoogleLogin={handleGoogleSignIn}
        onContinueOffline={() => {
          setState((prev) => ({ ...prev, authDismissed: true }));
          setAuthModalOpen(false);
        }}
        onClose={() => setAuthModalOpen(false)}
      />

      <ProfileModal
        open={profileModalOpen}
        state={state}
        onClose={() => setProfileModalOpen(false)}
        onUploadAvatar={handleUploadAvatar}
        onSelectPreset={(presetId) =>
          setState((prev) => ({ ...prev, avatar: '', avatarPreset: presetId }))
        }
        onClearAvatar={() => setState((prev) => ({ ...prev, avatar: '', avatarPreset: '' }))}
      />

      <ChallengeModal
        target={challengeTarget}
        onClose={() => setChallengeTarget(null)}
        onConfirm={handleConfirmChallenge}
      />

      <ResetModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onConfirmReset={handleExecuteReset}
      />

      <PortalModal
        session={state.activePortalSession}
        nowMs={nowMs}
        onToggleTask={handleTogglePortalTask}
        onAbandon={() => setState((prev) => ({ ...prev, activePortalSession: null }))}
        onComplete={handleCompletePortal}
      />

      <ApkGuideModal open={apkModalOpen} onClose={() => setApkModalOpen(false)} />

      <OfflineIndicator />
    </div>
  );
}

export default App;
