import { Link } from 'react-router-dom';
import { Bug, ShieldCheck } from 'lucide-react';
import { InteractiveGridCanvas } from '../ui/InteractiveGridCanvas';
import { ThemeToggle } from '../ui/ThemeToggle';

export function AuthShell({ topActionTo, topActionLabel, children }) {
  return (
    <div className="relative flex h-screen w-full flex-col justify-between overflow-hidden bg-slate-50 transition-colors duration-300 dark:bg-[#060913]">
      <InteractiveGridCanvas />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-tr from-blue-500/15 via-indigo-500/12 to-cyan-400/12 blur-3xl animate-pulse-soft dark:from-blue-600/20 dark:via-indigo-600/15 dark:to-cyan-500/10"
      />

      <header className="relative z-10 flex items-center justify-between px-6 py-4 sm:px-10 sm:py-5">
        <div className="flex items-center gap-2.5 animate-fade-in">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20">
            <Bug className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-sm font-semibold leading-none tracking-tight text-slate-900 dark:text-white">
              BugTrack AI
            </span>
            <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
              Root Cause Platform
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 animate-fade-in">
          {topActionTo && topActionLabel && (
            <Link
              to={topActionTo}
              className="hidden rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white sm:inline-flex"
            >
              {topActionLabel}
            </Link>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4">
        <div className="w-full max-w-[430px] animate-fade-in-up">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 p-6 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.12)] backdrop-blur-xl transition-all duration-300 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-[0_24px_70px_-15px_rgba(0,0,0,0.65)] sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-500/60 to-transparent"
            />
            {children}
          </div>
        </div>
      </main>

      <footer className="relative z-10 flex items-center justify-center gap-2 px-6 py-3.5 text-[11px] text-slate-500 dark:text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        <span>Role-based access · NVIDIA Nemotron AI · Human-verified triage</span>
      </footer>
    </div>
  );
}
