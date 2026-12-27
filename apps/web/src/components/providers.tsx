"use client";

import { useEffect, type ReactNode } from "react";

import { Toaster } from "@/components/toaster";
import { useAuthStore } from "@/lib/store/auth-store";

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    void useAuthStore.getState().fetchSession();
  }, []);

  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
