import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import AdminHomeScreen from './screens/AdminHomeScreen';
import AdminLandingScreen from './screens/AdminLandingScreen';
import AdminSignInScreen from './screens/AdminSignInScreen';
import SuccessScreen from './screens/SuccessScreen';

import {
  clearAdminSession,
  isAdminExpired,
  loadAdminSession,
  saveAdminSession,
  touchAdminSession,
} from './services/adminSession';

const COLORS = {
  background: '#F4F8F2',
  green: '#1F8F3A',
};

export default function AdminApp() {
  const [screen, setScreen] = useState('loading');
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState('');

  const logout = useCallback(async (message = '') => {
    try {
      await clearAdminSession();
    } finally {
      setUser(null);
      setNotice(message);
      setScreen('signin');
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      try {
        const session = await loadAdminSession();
        if (!isMounted) return;

        if (session && !isAdminExpired(session)) {
          setUser(session.user);
          setScreen('home');
        } else if (session) {
          await clearAdminSession();
          if (!isMounted) return;
          setNotice('Your session expired. Please sign in again.');
          setScreen('signin');
        } else {
          setScreen('landing');
        }
      } catch {
        if (!isMounted) return;
        setNotice('Unable to restore your session. Please sign in.');
        setScreen('signin');
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (screen !== 'home') return undefined;

    const subscription = AppState.addEventListener('change', async state => {
      if (state !== 'active') return;

      try {
        const session = await loadAdminSession();

        if (!session || isAdminExpired(session)) {
          await logout('Your session expired. Please sign in again.');
        }
      } catch {
        await logout('Unable to verify your session. Please sign in again.');
      }
    });

    return () => subscription.remove();
  }, [screen, logout]);

  const handleSignedIn = useCallback(async ({ token, user: adminUser, expiresAt }) => {
    const session = {
      token,
      user: adminUser,
      expiresAt,
      lastActivityAt: Date.now(),
    };

    await saveAdminSession(session);
    setUser(adminUser);
    setNotice('');
    setScreen('success');
  }, []);

  const handleTouch = useCallback(() => {
    if (screen !== 'home') return;

    touchAdminSession()
      .then(isActive => {
        if (!isActive) {
          logout('Your session expired. Please sign in again.');
        }
      })
      .catch(() => {
        logout('Unable to verify your session. Please sign in again.');
      });
  }, [screen, logout]);

  if (screen === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.green} />
      </View>
    );
  }

  if (screen === 'landing') {
    return <AdminLandingScreen onDone={() => setScreen('signin')} />;
  }

  if (screen === 'signin') {
    return (
      <AdminSignInScreen
        notice={notice}
        onSignedIn={handleSignedIn}
      />
    );
  }

  if (screen === 'success') {
    return (
      <SuccessScreen
        variant="signin"
        onContinue={() => setScreen('home')}
      />
    );
  }

  return (
    <Pressable style={styles.app} onTouchStart={handleTouch}>
      <AdminHomeScreen user={user} onLogout={logout} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  app: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
});