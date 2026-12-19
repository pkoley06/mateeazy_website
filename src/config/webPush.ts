import { getApps, initializeApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { userApi } from '../api/endpoints';
import { ENV } from './env';

const FLAG_KEY = 'mateeazy_web_push';

/** Browser push needs a Web Push key from the Firebase console; without one the option stays hidden. */
export function webPushConfigured(): boolean {
  return !!ENV.vapidKey && !!ENV.firebase.apiKey && !!ENV.firebase.appId;
}

export async function webPushSupported(): Promise<boolean> {
  if (!webPushConfigured()) return false;
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return false;
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

export function webPushWanted(): boolean {
  try {
    return localStorage.getItem(FLAG_KEY) === 'on';
  } catch {
    return false;
  }
}

function setWanted(on: boolean) {
  try {
    if (on) localStorage.setItem(FLAG_KEY, 'on');
    else localStorage.removeItem(FLAG_KEY);
  } catch {
    // ignore
  }
}

async function register(): Promise<ServiceWorkerRegistration> {
  const f = ENV.firebase;
  const qs = new URLSearchParams({
    apiKey: f.apiKey,
    projectId: f.projectId,
    messagingSenderId: f.messagingSenderId,
    appId: f.appId,
  });
  return navigator.serviceWorker.register(`/firebase-messaging-sw.js?${qs.toString()}`);
}

async function currentToken(): Promise<string> {
  const app = getApps().length ? getApps()[0] : initializeApp(ENV.firebase);
  const registration = await register();
  await navigator.serviceWorker.ready;
  return getToken(getMessaging(app), {
    vapidKey: ENV.vapidKey,
    serviceWorkerRegistration: registration,
  });
}

/** Ask permission, get this browser's token and give it to the server. */
export async function enableWebPush(): Promise<'enabled' | 'denied' | 'unsupported'> {
  if (!(await webPushSupported())) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  const token = await currentToken();
  if (!token) return 'unsupported';
  await userApi.registerWebPushToken(token);
  setWanted(true);
  return 'enabled';
}

/** Stop pushes to this browser and forget its token. */
export async function disableWebPush(): Promise<void> {
  setWanted(false);
  try {
    if (getApps().length) await deleteToken(getMessaging(getApps()[0]));
  } catch {
    // the server token below is what stops the pushes
  }
  await userApi.clearWebPushToken().catch(() => {});
}

/** On sign-in: tokens rotate, so re-send this browser's when it was switched on. */
export async function syncWebPush(): Promise<void> {
  if (!webPushWanted() || !(await webPushSupported())) return;
  if (Notification.permission !== 'granted') return;
  try {
    const token = await currentToken();
    if (token) await userApi.registerWebPushToken(token);
  } catch {
    // push is a nicety; never get in the way of signing in
  }
}

/** On sign-out: this browser must stop getting the previous person's alerts. */
export async function releaseWebPushOnSignOut(): Promise<void> {
  if (!webPushWanted()) return;
  await userApi.clearWebPushToken().catch(() => {});
}
