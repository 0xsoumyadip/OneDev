import { create } from "zustand";
import { authClient } from "auth/client";
import type { SessionUser } from "@/lib/types";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";
type OAuthProvider = "github" | "google";

interface AuthState {
  user: SessionUser | null;
  status: AuthStatus;
  error: string | null;
  initialized: boolean;
  fetchSession: () => Promise<void>;
  signIn: (provider: OAuthProvider) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: "loading",
  error: null,
  initialized: false,

  fetchSession: async () => {
    if (get().initialized) return;

    try {
      const result = await authClient.getSession();

      if (result.error || !result.data?.user) {
        set({
          user: null,
          status: "unauthenticated",
          initialized: true,
        });
        return;
      }

      set({
        user: result.data.user as SessionUser,
        status: "authenticated",
        error: null,
        initialized: true,
      });
    } catch {
      set({
        user: null,
        status: "unauthenticated",
        error: null,
        initialized: true,
      });
    }
  },

  signIn: async (provider) => {
    set({ error: null });

    try {
      const callbackURL =
        typeof window !== "undefined"
          ? `${window.location.origin}/dashboard`
          : "/dashboard";

      const result = await authClient.signIn.social({
        provider,
        callbackURL,
      });

      if (result && "error" in result && result.error) {
        set({
          error: result.error.message ?? "Unable to start sign in",
        });
      }
    } catch (error) {
      set({
        error:
          error instanceof Error ? error.message : "Unable to start sign in",
      });
    }
  },

  signOut: async () => {
    try {
      await authClient.signOut();
    } catch {
      // Clear the local session even if the network request fails.
    }

    set({
      user: null,
      status: "unauthenticated",
      error: null,
    });
  },

  clearError: () => set({ error: null }),
}));
