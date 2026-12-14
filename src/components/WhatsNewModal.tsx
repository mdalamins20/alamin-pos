'use client';

import { useState, useEffect, useCallback } from 'react';
import { Sparkles, CheckCircle2, Wrench, Zap, X, ChevronDown, ChevronUp } from 'lucide-react';
import bundledReleaseData from '../data/releaseNotes.json';

export interface ReleaseEntry {
  id: string;
  version: string;
  date: string;
  title: string;
  summary?: string;
  newFeatures?: string[];
  fixes?: string[];
  improvements?: string[];
}

interface ReleasePayload {
  latestReleaseId?: string;
  releases: ReleaseEntry[];
}

const STORAGE_KEY = 'alamin_pos_seen_release_id';

export function openWhatsNewDialog() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('openWhatsNew'));
  }
}

export default function WhatsNewModal() {
  const [releases, setReleases] = useState<ReleaseEntry[]>(
    (bundledReleaseData.releases || []) as ReleaseEntry[]
  );
  const [isOpen, setIsOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const latest = releases[0];
  const olderReleases = releases.slice(1);

  const dismiss = useCallback(() => {
    if (latest?.id && typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, latest.id);
      } catch {}
    }
    setIsOpen(false);
    setShowHistory(false);
  }, [latest?.id]);

  // Dynamically load /whats-new.json (always fresh after deploy, offline-safe fallback)
  useEffect(() => {
    let active = true;
    let openTimer: ReturnType<typeof setTimeout> | null = null;

    const checkRelease = async () => {
      let activeReleases: ReleaseEntry[] = (bundledReleaseData.releases || []) as ReleaseEntry[];

      try {
        const res = await fetch(`/whats-new.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as ReleasePayload;
          if (Array.isArray(data?.releases) && data.releases.length > 0) {
            activeReleases = data.releases;
          }
        }
      } catch {
        // Offline or dev without prebuild — gracefully use bundled release notes
      }

      if (!active || activeReleases.length === 0) return;
      setReleases(activeReleases);

      const newestId = activeReleases[0]?.id;
      if (!newestId || typeof window === 'undefined') return;

      try {
        const lastSeen = localStorage.getItem(STORAGE_KEY);
        if (lastSeen !== newestId) {
          openTimer = setTimeout(() => {
            if (active) setIsOpen(true);
          }, 450);
        }
      } catch {}
    };

    checkRelease();

    const handleManualOpen = () => {
      setIsOpen(true);
    };
    window.addEventListener('openWhatsNew', handleManualOpen);

    return () => {
      active = false;
      if (openTimer) clearTimeout(openTimer);
      window.removeEventListener('openWhatsNew', handleManualOpen);
    };
  }, []);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, dismiss]);

  if (!isOpen || !latest) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
    >
      <div className="relative flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Branded Header */}
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#3E2723] via-[#4E342E] to-[#2C1A16] px-6 py-5 text-white">
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-amber-300/15 blur-2xl" />
          <div className="relative flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/30 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  What&apos;s New
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white">
                  v{latest.version}
                </span>
                {latest.date && (
                  <span className="text-xs text-white/70">{latest.date}</span>
                )}
              </div>
              <h2 id="whats-new-title" className="text-xl sm:text-2xl font-bold tracking-tight">
                {latest.title}
              </h2>
              {latest.summary && (
                <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                  {latest.summary}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Close What's New"
              className="rounded-lg p-1.5 text-white/75 hover:bg-white/15 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Release Notes Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {latest.newFeatures && latest.newFeatures.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                New Features ({latest.newFeatures.length})
              </h3>
              <ul className="space-y-2">
                {latest.newFeatures.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/40 px-3.5 py-2.5 text-xs sm:text-sm text-foreground leading-relaxed"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {latest.fixes && latest.fixes.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                  <Wrench className="h-3.5 w-3.5" />
                </span>
                Bug Fixes ({latest.fixes.length})
              </h3>
              <ul className="space-y-2">
                {latest.fixes.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-amber-100 bg-amber-50/40 px-3.5 py-2.5 text-xs sm:text-sm text-foreground leading-relaxed"
                  >
                    <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {latest.improvements && latest.improvements.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                  <Zap className="h-3.5 w-3.5" />
                </span>
                Performance &amp; Improvements ({latest.improvements.length})
              </h3>
              <ul className="space-y-2">
                {latest.improvements.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/40 px-3.5 py-2.5 text-xs sm:text-sm text-foreground leading-relaxed"
                  >
                    <Zap className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {olderReleases.length > 0 && (
            <div className="pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showHistory ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                {showHistory ? 'Hide previous updates' : `View ${olderReleases.length} previous update(s)`}
              </button>

              {showHistory && (
                <div className="mt-3 space-y-4">
                  {olderReleases.map((rel) => (
                    <div key={rel.id} className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-foreground">
                          v{rel.version} — {rel.title}
                        </span>
                        <span className="text-xs text-muted-foreground">{rel.date}</span>
                      </div>
                      <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
                        {[...(rel.newFeatures || []), ...(rel.fixes || []), ...(rel.improvements || [])].map(
                          (item, i) => (
                            <li key={i}>{item}</li>
                          )
                        )}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer with Close & OK buttons */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-t border-border bg-muted/30 px-6 py-4">
          <p className="text-xs text-muted-foreground hidden sm:block">
            You won&apos;t see this popup again until the next update.
          </p>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={dismiss}
              className="rounded-xl border border-border bg-background px-4 py-2 text-xs sm:text-sm font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="rounded-xl bg-primary px-6 py-2 text-xs sm:text-sm font-bold text-primary-foreground shadow-sm hover:bg-primary/90 transition-all active:scale-[0.98] cursor-pointer"
            >
              OK, Got It
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
