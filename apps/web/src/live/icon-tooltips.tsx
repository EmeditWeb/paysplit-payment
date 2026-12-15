"use client";

import { useEffect } from "react";

/** The name a screen reader announces for an icon-only control, or null when the control shows its own text. */
function iconLabel(control: HTMLElement) {
  if (!control.querySelector("svg")) return null;
  const hidden = [...control.querySelectorAll<HTMLElement>(".sr-only")];
  const visibleText = [...control.childNodes]
    .map((node) => (node instanceof HTMLElement && hidden.includes(node) ? "" : (node.textContent ?? "")))
    .join("")
    .trim();
  if (visibleText) return null;
  const label = control.getAttribute("aria-label") ?? hidden.map((h) => h.textContent ?? "").join(" ");
  return label.trim() || null;
}

/**
 * Gives every icon-only button and link a hover tooltip with the same words a screen reader uses, so a mouse user
 * can tell what an icon does before clicking it. Runs once for the whole app instead of on each button.
 */
export function IconTooltips() {
  useEffect(() => {
    function onOver(event: MouseEvent) {
      const control = (event.target as Element | null)?.closest<HTMLElement>("button, a, [role='button']");
      if (!control || control.hasAttribute("title")) return;
      const label = iconLabel(control);
      if (label) control.setAttribute("title", label);
    }
    document.addEventListener("mouseover", onOver);
    return () => document.removeEventListener("mouseover", onOver);
  }, []);
  return null;
}
