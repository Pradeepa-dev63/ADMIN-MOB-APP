import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../config';

const SESSION_KEY = 'admin_session_v1';
const IDLE_TIMEOUT_MS = 10 * 60 * 1000;

export async function loadAdminSession() {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    await AsyncStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export async function saveAdminSession(session) {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export async function clearAdminSession() {
  await AsyncStorage.removeItem(SESSION_KEY);
}

export function isAdminExpired(session) {
  if (!session?.token) return true;

  if (session.expiresAt) {
    const expiry = typeof session.expiresAt === 'number'
      ? session.expiresAt
      : Date.parse(session.expiresAt);
    if (!Number.isFinite(expiry) || expiry <= Date.now()) return true;
  }

  const lastActivityAt = Number(session.lastActivityAt || 0);
  return !lastActivityAt || Date.now() - lastActivityAt >= IDLE_TIMEOUT_MS;
}

export async function touchAdminSession() {
  const session = await loadAdminSession();
  if (!session || isAdminExpired(session)) return false;

  await saveAdminSession({ ...session, lastActivityAt: Date.now() });
  return true;
}

export async function signInAdmin(email, password) {
  let response;
  try {
    response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-client': 'mobile' },
      body: JSON.stringify({ identifier: email, password }),
    });
  } catch {
    throw new Error('Cannot reach the server. Check that the backend is running and API_URL is correct.');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || 'Sign in failed. Check your credentials.');
  }

  // Only admin accounts may enter
  if (payload.user?.role !== 'admin' || !payload.token) {
    throw new Error('This account does not have admin access.');
  }

  // The server's login token lasts 7 days
  return {
    token: payload.token,
    user: payload.user,
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
}
