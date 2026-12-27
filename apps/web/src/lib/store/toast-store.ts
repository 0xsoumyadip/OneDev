import { create } from "zustand";

export type ToastVariant = "default" | "success" | "error";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastState {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, "id" | "variant"> & { variant?: ToastVariant }) => string;
  dismiss: (id: string) => void;
}

let toastCounter = 0;

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  push: (toast) => {
    const id = `toast-${++toastCounter}`;
    const item: ToastItem = {
      id,
      title: toast.title,
      description: toast.description,
      variant: toast.variant ?? "default",
    };

    set((state) => ({
      toasts: [...state.toasts.slice(-3), item],
    }));

    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        get().dismiss(id);
      }, 4500);
    }

    return id;
  },

  dismiss: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    }));
  },
}));
