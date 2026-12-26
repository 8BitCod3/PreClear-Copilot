import React, { createContext, useContext, useState } from 'react';
import type { Role } from '../shared/types.ts';
import { setApiRole } from './api.ts';
import { UI_TEXT, type Lang } from './i18n.ts';

interface AppContextValue {
  role: Role;
  setRole: (role: Role) => void;
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (typeof UI_TEXT)[Lang];
  tourActive: boolean;
  tourStep: number;
  startTour: () => void;
  nextTourStep: () => void;
  prevTourStep: () => void;
  endTour: () => void;
  toast: { message: string; kind: 'ok' | 'error' | 'info' } | null;
  showToast: (message: string, kind?: 'ok' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<Role>('officer');
  const [lang, setLang] = useState<Lang>('en');
  const [tourActive, setTourActive] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [toast, setToast] = useState<{ message: string; kind: 'ok' | 'error' | 'info' } | null>(null);

  const setRole = (r: Role) => {
    setRoleState(r);
    setApiRole(r);
  };

  const showToast = (message: string, kind: 'ok' | 'error' | 'info' = 'ok') => {
    setToast({ message, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  return (
    <AppContext.Provider
      value={{
        role,
        setRole,
        lang,
        setLang,
        t: UI_TEXT[lang],
        tourActive,
        tourStep,
        startTour: () => {
          setTourStep(0);
          setTourActive(true);
        },
        nextTourStep: () => setTourStep((s) => Math.min(4, s + 1)),
        prevTourStep: () => setTourStep((s) => Math.max(0, s - 1)),
        endTour: () => setTourActive(false),
        toast,
        showToast,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-lg border px-4 py-3 text-sm font-medium shadow-md transition-opacity ${
            toast.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : toast.kind === 'info'
              ? 'border-slate-200 bg-white text-slate-900'
              : 'border-teal-200 bg-teal-50 text-teal-900'
          }`}
        >
          {toast.message}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
