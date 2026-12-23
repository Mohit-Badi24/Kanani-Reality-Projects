import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import api, { setUnauthorizedHandler } from "../api/client";
import { useTheme } from "./ThemeContext";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { setTheme } = useTheme();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem("careerpilot_token");
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    const token = localStorage.getItem("careerpilot_token");
    if (!token) {
      setLoading(false);
      return;
    }

    let active = true;
    api
      .get("/auth/me")
      .then((res) => {
        if (!active) return;
        const fetchedUser = res.data.data.user;
        setUser(fetchedUser);
        if (fetchedUser?.themePreference) {
          setTheme(fetchedUser.themePreference);
        }
      })
      .catch(() => {
        if (active) clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clearSession, setTheme]);

  const login = useCallback(
    async (credentials) => {
      const res = await api.post("/auth/login", credentials);
      const { token, user: loggedInUser } = res.data.data;
      localStorage.setItem("careerpilot_token", token);
      setUser(loggedInUser);
      if (loggedInUser?.themePreference) {
        setTheme(loggedInUser.themePreference);
      }
      return loggedInUser;
    },
    [setTheme]
  );

  const register = useCallback(async (payload) => {
    const res = await api.post("/auth/register", payload);
    const { token, user: createdUser } = res.data.data;
    localStorage.setItem("careerpilot_token", token);
    setUser(createdUser);
    return createdUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Stateless token; proceed with local cleanup
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(
    (updatedUser) => {
      setUser(updatedUser);
      if (updatedUser?.themePreference) {
        setTheme(updatedUser.themePreference);
      }
    },
    [setTheme]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
