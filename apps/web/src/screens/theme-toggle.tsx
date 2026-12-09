"use client";

import { useSyncExternalStore } from "react";
import { themeStorageKey } from "./theme-preference";

function subscribe(update: () => void) {
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-paysplit-theme"],
  });
  return () => observer.disconnect();
}

function isDark() {
  return document.documentElement.dataset.paysplitTheme === "dark";
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  function toggleTheme() {
    const preference = isDark() ? "light" : "dark";
    document.documentElement.dataset.paysplitTheme = preference;
    try {
      localStorage.setItem(themeStorageKey, preference);
    } catch {
      // The theme remains available for this document when storage is unavailable.
    }
  }

  return (
    <button
      type="button"
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggleTheme}
      className={`paysplit-theme-toggle paysplit-press grid size-11 shrink-0 place-items-center rounded-sm border border-border bg-surface text-charcoal hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${className}`}
    >
      <svg
        aria-hidden="true"
        className="paysplit-moon size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      >
        <path d="M20.9 13a9 9 0 0 1-9.9-9.9A9 9 0 1 0 20.9 13Z" strokeLinejoin="round" />
      </svg>
      <svg
        aria-hidden="true"
        className="paysplit-sun size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" />
      </svg>
    </button>
  );
}
