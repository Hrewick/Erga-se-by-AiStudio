import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const ANDROID_CHANNEL_ID = 'ergase-workout-alerts';
const DAILY_REMINDER_ID = 1001;
const REST_TIMER_ID = 1002;
const TEST_ALERT_ID = 1003;

let channelReady = false;

export function isNativeNotificationApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function getNextBrasiliaAlarmDate(alarmTime: string, nowMs: number = Date.now()): Date {
  const [rawH, rawM] = (alarmTime || '07:00').split(':').map((v) => Number(v));
  const hourBr = Number.isFinite(rawH) ? Math.max(0, Math.min(23, rawH)) : 7;
  const minBr = Number.isFinite(rawM) ? Math.max(0, Math.min(59, rawM)) : 0;

  // Brasília official timezone is UTC-3 year-round (America/Sao_Paulo)
  const brOffsetMs = 3 * 60 * 60 * 1000;
  const nowBr = new Date(nowMs - brOffsetMs);
  const year = nowBr.getUTCFullYear();
  const month = nowBr.getUTCMonth();
  const day = nowBr.getUTCDate();

  let targetUtcMs = Date.UTC(year, month, day, hourBr + 3, minBr, 0, 0);
  if (targetUtcMs <= nowMs + 5000) {
    targetUtcMs += 24 * 60 * 60 * 1000;
  }
  return new Date(targetUtcMs);
}

async function ensureAndroidChannel(): Promise<void> {
  if (!isNativeNotificationApp() || channelReady) return;
  try {
    await LocalNotifications.createChannel({
      id: ANDROID_CHANNEL_ID,
      name: 'Alertas de Treino e Descanso',
      description: 'Lembretes diários de Brasília e fim de descanso entre séries',
      importance: 5,
      visibility: 1,
      lights: true,
      vibration: true
    });
    channelReady = true;
  } catch {
    // Ignore channel errors on older Android versions (< 8)
  }
}

export async function hasNotificationPermission(): Promise<boolean> {
  if (isNativeNotificationApp()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      return status.display === 'granted';
    } catch {
      return false;
    }
  }
  return typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted';
}

export async function requestWorkoutNotificationPermission(): Promise<{
  granted: boolean;
  message: string;
}> {
  if (isNativeNotificationApp()) {
    try {
      let status = await LocalNotifications.checkPermissions();
      if (status.display !== 'granted') {
        status = await LocalNotifications.requestPermissions();
      }
      if (status.display !== 'granted') {
        return {
          granted: false,
          message: 'Permissão de notificação negada no Android. Ative nas configurações do app.'
        };
      }
      await ensureAndroidChannel();
      return {
        granted: true,
        message: 'Alertas nativos do Android ativados!'
      };
    } catch {
      return {
        granted: false,
        message: 'Não foi possível solicitar permissão de notificação no Android.'
      };
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      granted: false,
      message: 'Este navegador não suporta notificações.'
    };
  }

  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    return {
      granted: true,
      message: 'Alertas ativados!'
    };
  }
  return {
    granted: false,
    message: 'Permissão de notificação negada.'
  };
}

export async function scheduleDailyBrasiliaReminder(
  alarmTime: string,
  options?: { notifyNow?: boolean }
): Promise<boolean> {
  const granted = await hasNotificationPermission();
  if (!granted) return false;

  const safeTime = /^\d{2}:\d{2}$/.test(alarmTime) ? alarmTime : '07:00';
  const nextBrasiliaDate = getNextBrasiliaAlarmDate(safeTime);

  if (isNativeNotificationApp()) {
    try {
      await ensureAndroidChannel();
      await LocalNotifications.cancel({
        notifications: [{ id: DAILY_REMINDER_ID }, ...(options?.notifyNow ? [{ id: TEST_ALERT_ID }] : [])]
      });

      const localHour = nextBrasiliaDate.getHours();
      const localMinute = nextBrasiliaDate.getMinutes();

      const notifications: Parameters<typeof LocalNotifications.schedule>[0]['notifications'] = [
        {
          id: DAILY_REMINDER_ID,
          title: '⚔️ ERGA-SE: Missão Diária',
          body: `Hora do seu treino diário (${safeTime} Brasília). Evite a Zona de Penalidade!`,
          channelId: ANDROID_CHANNEL_ID,
          schedule: {
            on: { hour: localHour, minute: localMinute },
            allowWhileIdle: true
          }
        }
      ];

      if (options?.notifyNow) {
        notifications.push({
          id: TEST_ALERT_ID,
          title: '🔔 ERGA-SE: Alerta Ativado',
          body: `Lembrete diário configurado para ${safeTime} (horário oficial de Brasília).`,
          channelId: ANDROID_CHANNEL_ID,
          schedule: {
            at: new Date(Date.now() + 800),
            allowWhileIdle: true
          }
        });
      }

      await LocalNotifications.schedule({ notifications });
      return true;
    } catch {
      return false;
    }
  }

  if (options?.notifyNow && typeof window !== 'undefined' && 'Notification' in window) {
    try {
      new Notification('ERGA-SE: Workout', {
        body: `Sistema ativo! Lembrete configurado para ${safeTime} (Brasília).`
      });
      return true;
    } catch {
      return false;
    }
  }

  return true;
}

export async function scheduleRestCompletedNotification(
  seconds: number,
  label: string
): Promise<void> {
  if (!isNativeNotificationApp() || seconds <= 0) return;
  try {
    let granted = await hasNotificationPermission();
    if (!granted) {
      const req = await requestWorkoutNotificationPermission();
      granted = req.granted;
    }
    if (!granted) return;

    await ensureAndroidChannel();
    await LocalNotifications.cancel({ notifications: [{ id: REST_TIMER_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_TIMER_ID,
          title: '⏱️ Descanso Finalizado!',
          body: `${label}: hora da próxima série, Caçador!`,
          channelId: ANDROID_CHANNEL_ID,
          schedule: {
            at: new Date(Date.now() + seconds * 1000),
            allowWhileIdle: true
          }
        }
      ]
    });
  } catch {
    // Ignore native scheduling errors
  }
}

export async function cancelRestCompletedNotification(): Promise<void> {
  if (!isNativeNotificationApp()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_TIMER_ID }] });
  } catch {
    // Ignore cancellation errors
  }
}

export async function fireRestCompletedWebNotification(label: string): Promise<void> {
  if (isNativeNotificationApp()) return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted' || !document.hidden) return;
  try {
    new Notification('⏱️ Descanso Finalizado!', {
      body: `${label}: hora da próxima série, Caçador!`
    });
  } catch {
    // Ignore web notification error
  }
}
