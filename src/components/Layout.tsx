import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, useRouter } from '../lib/router.tsx';
import { useApp } from '../lib/context.tsx';
import type { Role } from '../shared/types.ts';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const links = [
    { to: '/features', label: 'Features' },
    { to: '/architecture', label: 'Architecture' },
    { to: '/audit', label: 'Audit' },
    { to: '/pitchdeck', label: 'Pitch Deck' },
    { to: '/docs', label: 'Docs' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-teal-800 whitespace-nowrap shrink-0"
          >
            PreClear
          </Link>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="Primary">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-teal-800 hover:underline underline-offset-4 ${
                  pathname === l.to ? 'text-teal-800 underline' : ''
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/demo-user"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Try the demo
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-2 text-sm">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setMobileOpen(false)}
                className="py-2 text-slate-700 hover:text-teal-800 font-medium"
              >
                {l.label}
              </Link>
            ))}
            <div className="pt-2 mt-1 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
              <Link to="/app" onClick={() => setMobileOpen(false)}>Workspace</Link>
              <Link to="/admin" onClick={() => setMobileOpen(false)}>Admin</Link>
              <Link to="/data" onClick={() => setMobileOpen(false)}>Data</Link>
              <Link to="/security" onClick={() => setMobileOpen(false)}>Security</Link>
              <Link to="/presentation" onClick={() => setMobileOpen(false)}>Slides</Link>
              <Link to="/launch" onClick={() => setMobileOpen(false)}>Launch</Link>
              <Link to="/prompt" onClick={() => setMobileOpen(false)}>Prompt</Link>
            </div>
          </nav>
        )}
      </header>

      <div className="bg-teal-50/70 border-b border-teal-100 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 text-xs text-teal-900">
          Do not enter real patient information · Synthetic demo data only · All payers and criteria are fictional demo rules
        </div>
      </div>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-8">
            <div className="max-w-sm">
              <p className="font-display font-bold text-teal-800 text-base">PreClear</p>
              <p className="mt-2 text-sm text-slate-600">
                Provider-side prior authorization readiness copilot. Never decides medical necessity, coverage, or treatment.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-10 gap-y-2 text-sm text-slate-600">
              <Link to="/app" className="hover:text-teal-800">Workspace</Link>
              <Link to="/demo-user" className="hover:text-teal-800">Officer demo</Link>
              <Link to="/demo-admin" className="hover:text-teal-800">Admin demo</Link>
              <Link to="/features" className="hover:text-teal-800">Features (F1–F10)</Link>
              <Link to="/audit" className="hover:text-teal-800">Audit & Eval</Link>
              <Link to="/admin" className="hover:text-teal-800">Admin console</Link>
              <Link to="/data" className="hover:text-teal-800">Data schema</Link>
              <Link to="/security" className="hover:text-teal-800">Security & Fairness</Link>
              <Link to="/architecture" className="hover:text-teal-800">Architecture</Link>
              <Link to="/docs" className="hover:text-teal-800">Docs</Link>
              <Link to="/presentation" className="hover:text-teal-800">Presentation (8)</Link>
              <Link to="/pitchdeck" className="hover:text-teal-800">Pitch deck (10)</Link>
              <Link to="/launch" className="hover:text-teal-800">Launch plan</Link>
              <Link to="/prompt" className="hover:text-teal-800">Build prompt</Link>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-slate-100 text-xs text-slate-500">
            PreClear synthetic demonstration · Fictional demo payers: Shapla Demo Health (BD) and Liberty Demo Health (US).
          </div>
        </div>
      </footer>
    </div>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useRouter();
  const { role, setRole, lang, setLang, t } = useApp();
  const [navOpen, setNavOpen] = useState(false);

  const navItems = [
    { to: '/app', label: t.navCases },
    { to: '/app/new', label: t.navNewCase },
    { to: '/app/inbox', label: t.navInbox },
    { to: '/app/queue', label: t.navQueue },
    { to: '/app/cases/US-DEMO', label: 'US Rule Pack' },
    { to: '/admin', label: t.navAdmin },
    { to: '/audit', label: t.navAudit },
  ];

  const publicLinks = [
    { to: '/features', label: t.navFeatures },
    { to: '/docs', label: t.navDocs },
    { to: '/security', label: 'Security' },
    { to: '/architecture', label: 'Architecture' },
    { to: '/data', label: 'Data' },
    { to: '/', label: 'Landing' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Thin safety banner */}
      <div className="bg-teal-900 text-teal-50 text-xs no-print">
        <div className="px-4 sm:px-6 py-1.5 flex items-center justify-between gap-4">
          <span className="truncate">{t.demoSafety}</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
              className="underline underline-offset-2 font-medium hover:text-white whitespace-nowrap"
            >
              {lang === 'en' ? 'বাংলা' : 'English'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex md:w-60 md:flex-col border-r border-slate-200 bg-white shrink-0 no-print">
          <div className="px-5 h-14 flex items-center border-b border-slate-200">
            <Link to="/" className="font-display text-lg font-bold tracking-tight text-teal-800 whitespace-nowrap">
              PreClear
            </Link>
          </div>

          <nav className="flex-1 p-3 space-y-1 text-sm" aria-label="Workspace">
            {navItems.map((item) => {
              const active =
                item.to === '/app' ? pathname === '/app' : pathname === item.to || pathname.startsWith(item.to + '/');
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`block px-3 py-2 rounded-lg font-medium transition-colors ${
                    active
                      ? 'bg-teal-50 text-teal-900'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <div className="pt-4 mt-4 border-t border-slate-100">
              <p className="px-3 mb-1.5 text-xs font-medium text-slate-400">Reference</p>
              {publicLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="block px-3 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-50 hover:text-teal-800"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>

          {/* Active Demo Role Switcher inside workspace sidebar */}
          <div className="p-4 border-t border-slate-200 bg-slate-50/70">
            <label htmlFor="role-select" className="block text-xs font-medium text-slate-600 mb-1.5">
              Active demo role
            </label>
            <select
              id="role-select"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="officer">Officer (own cases)</option>
              <option value="doctor">Doctor (attest/facts)</option>
              <option value="admin">Supervisor / Admin</option>
            </select>
          </div>
        </aside>

        {/* Mobile header */}
        <div className="md:hidden bg-white border-b border-slate-200 px-4 h-12 flex items-center justify-between no-print">
          <Link to="/" className="font-display font-bold text-teal-800">
            PreClear
          </Link>
          <div className="flex items-center gap-2">
            <select
              aria-label="Active demo role"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
            >
              <option value="officer">Officer</option>
              <option value="doctor">Doctor</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="button"
              onClick={() => setNavOpen((v) => !v)}
              aria-label="Toggle workspace menu"
              className="p-1.5 rounded text-slate-700 hover:bg-slate-100"
            >
              {navOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
        {navOpen && (
          <nav className="md:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1 text-sm no-print">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setNavOpen(false)}
                className="block py-2 text-slate-800 font-medium"
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
              {publicLinks.map((item) => (
                <Link key={item.to} to={item.to} onClick={() => setNavOpen(false)}>
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        )}

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
