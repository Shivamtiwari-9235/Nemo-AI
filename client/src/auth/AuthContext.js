import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import * as SecureStore from 'expo-secure-store';
import { ApiError, apiRequest, setAccessToken } from '../api/client';

const SESSION_KEY = 'nemo.auth.session';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const clearSession = useCallback(async () => {
    setAccessToken(null);
    setSession(null);
    setUser(null);
    setProfile(null);
    await SecureStore.deleteItemAsync(SESSION_KEY);
  }, []);

  const saveIdentity = useCallback(async (nextSession, nextUser, nextProfile) => {
    await SecureStore.setItemAsync(
      SESSION_KEY,
      JSON.stringify({
        session: nextSession,
        user: nextUser,
        profile: nextProfile,
      })
    );
    setAccessToken(nextSession.access_token);
    setSession(nextSession);
    setUser(nextUser);
    setProfile(nextProfile);
  }, []);

  const acceptAuthResponse = useCallback(async (data) => {
    if (!data || !data.session || !data.session.access_token) {
      throw new ApiError(
        502,
        'SESSION_UNAVAILABLE',
        'Authentication succeeded without an access token.'
      );
    }
    await saveIdentity(data.session, data.user || data.session.user || null, data.profile || null);
    setAuthError('');
    return data;
  }, [saveIdentity]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const serialized = await SecureStore.getItemAsync(SESSION_KEY);
        if (!serialized || !active) return;

        let saved;
        try {
          saved = JSON.parse(serialized);
        } catch (_error) {
          await SecureStore.deleteItemAsync(SESSION_KEY);
          if (active) setAuthError('The saved session could not be read. Please sign in again.');
          return;
        }

        const savedSession = saved && saved.session;
        if (!savedSession || !savedSession.access_token) {
          await SecureStore.deleteItemAsync(SESSION_KEY);
          return;
        }

        setAccessToken(savedSession.access_token);
        setSession(savedSession);
        setUser((saved && saved.user) || savedSession.user || null);
        setProfile((saved && saved.profile) || null);

        try {
          const identity = await apiRequest('/auth/me');
          if (!active) return;
          const nextUser = identity.user || (saved && saved.user) || null;
          const nextProfile = identity.profile || null;
          await saveIdentity(savedSession, nextUser, nextProfile);
        } catch (error) {
          if (!active) return;
          if (error && error.status === 401) {
            await clearSession();
          } else {
            setAuthError(error && error.message ? error.message : 'Unable to refresh the saved session.');
          }
        }
      } catch (error) {
        if (active) {
          setAuthError(error && error.message ? error.message : 'Unable to restore the saved session.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, [clearSession, saveIdentity]);

  const login = useCallback(async (email, password) => {
    setAuthError('');
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    return acceptAuthResponse(data);
  }, [acceptAuthResponse]);

  const signup = useCallback(async (email, password, fullName) => {
    setAuthError('');
    const body = { email, password };
    if (fullName && fullName.trim()) body.full_name = fullName.trim();
    const data = await apiRequest('/auth/signup', { method: 'POST', body });
    if (data && data.session && data.session.access_token) {
      await acceptAuthResponse(data);
    }
    return data;
  }, [acceptAuthResponse]);

  const logout = useCallback(async () => {
    let serverLogoutError = null;
    try {
      if (session && session.access_token) {
        await apiRequest('/auth/logout', { method: 'POST' });
      }
    } catch (error) {
      serverLogoutError = error;
    }
    await clearSession();
    if (serverLogoutError) {
      setAuthError(
        `Signed out locally, but the server logout request failed: ${serverLogoutError.message}`
      );
    }
  }, [clearSession, session]);

  const refreshSession = useCallback(async () => {
    if (!session || !session.access_token) return null;
    const identity = await apiRequest('/auth/me');
    const nextUser = identity.user || user;
    const nextProfile = identity.profile || null;
    await saveIdentity(session, nextUser, nextProfile);
    return identity;
  }, [saveIdentity, session, user]);

  const value = useMemo(
    () => ({
      user,
      profile,
      session,
      loading,
      authError,
      login,
      signup,
      logout,
      refreshSession,
    }),
    [authError, loading, login, logout, profile, refreshSession, session, signup, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
