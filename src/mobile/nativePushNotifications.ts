import { Capacitor } from '@capacitor/core';

type PushPayload = Record<string, unknown>;

let installed = false;
let token: string | null = null;

function dispatch(name: string, detail: PushPayload): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name, { detail }));
}

/**
 * Installs native push lifecycle listeners without persisting provider tokens
 * in WebView storage. The server registration endpoint is intentionally
 * fail-closed until the authenticated backend contract is enabled.
 */
export async function setupNativePushNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform() || installed) return;
  installed = true;
  const { PushNotifications } = await import('@capacitor/push-notifications');

  await PushNotifications.addListener('registration', (result) => {
    token = result.value;
    dispatch('bos-push-token-available', { tokenPresent: true });
  });
  await PushNotifications.addListener('registrationError', (error) => {
    token = null;
    dispatch('bos-push-registration-error', { code: 'PUSH_REGISTRATION_FAILED', message: String(error?.error || 'registration failed') });
  });
  await PushNotifications.addListener('pushNotificationReceived', (notification) => {
    dispatch('bos-push-received', { title: notification.title || '', data: notification.data || {} });
  });
  await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    dispatch('bos-push-action', { actionId: action.actionId, data: action.notification?.data || {} });
  });

  const permission = await PushNotifications.checkPermissions();
  if (permission.receive === 'prompt') await PushNotifications.requestPermissions();
  const after = await PushNotifications.checkPermissions();
  if (after.receive === 'granted') await PushNotifications.register();
  else dispatch('bos-push-registration-error', { code: 'PUSH_PERMISSION_DENIED' });
}

export function getNativePushTokenPresent(): boolean {
  return token !== null;
}

export function resetNativePushToken(): void {
  token = null;
}
