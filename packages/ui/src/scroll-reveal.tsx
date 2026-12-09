"use client";

import { type ReactNode, useCallback } from "react";

export function ScrollReveal({
  as: Element = "section",
  children,
  className,
}: {
  as?: "article" | "div" | "section";
  children: ReactNode;
  className?: string;
}) {
  const observe = useCallback((target: HTMLElement | null) => {
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        target.dataset.reveal = entry.isIntersecting ? "visible" : "outside";
      },
      { rootMargin: "-24px 0px -32px" },
    );
    observer.observe(target);

    return () => {
      observer.disconnect();
      delete target.dataset.reveal;
    };
  }, []);

  return (
    <Element ref={observe} className={className}>
      {children}
    </Element>
  );
}
