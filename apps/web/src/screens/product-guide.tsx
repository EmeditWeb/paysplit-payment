"use client";

import { Button } from "@paysplit/ui";
import {
  createContext,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { guideHighlight, guidePlacement } from "./guide-placement";
import { type GuideName, guides } from "./guide-steps";
import styles from "./product-guide.module.css";

export type GuideStore = {
  read: () => Promise<readonly string[] | null>;
  mark: (name: GuideName) => Promise<void>;
  clear: () => Promise<void>;
};

const GuideContext = createContext<{
  read: GuideStore["read"];
  mark: GuideStore["mark"];
  clear: GuideStore["clear"];
  revision: number;
  available: boolean;
} | null>(null);

export function GuideProvider({ store, children }: { store: GuideStore; children: ReactNode }) {
  const pending = useRef(new Set<GuideName>());
  const queue = useRef(Promise.resolve());
  const [revision, setRevision] = useState(0);
  const [available, setAvailable] = useState(false);
  const transact = useCallback((action: () => Promise<void>) => {
    const run = queue.current.then(action);
    queue.current = run.catch(() => undefined);
    return run;
  }, []);
  const read = useCallback(async () => {
    await queue.current;
    const seen = await store.read();
    if (!seen) return null;
    setAvailable(true);
    const visited = [...pending.current];
    for (const name of visited) {
      await transact(async () => {
        if (!pending.current.has(name)) return;
        if (!seen.includes(name)) await store.mark(name);
        pending.current.delete(name);
      }).catch(() => undefined);
    }
    // After a failed write, retry on a later visit while keeping this session usable.
    return [...seen, ...visited];
  }, [store, transact]);
  const mark = useCallback(
    (name: GuideName) =>
      transact(async () => {
        pending.current.add(name);
        await store.mark(name);
        pending.current.delete(name);
      }),
    [store, transact],
  );
  const clear = useCallback(
    () =>
      transact(async () => {
        await store.clear();
        pending.current.clear();
        setRevision((value) => value + 1);
      }),
    [store, transact],
  );

  return (
    <GuideContext.Provider value={{ read, mark, clear, revision, available }}>
      {children}
    </GuideContext.Provider>
  );
}

export function ReplayGuides() {
  const guide = useContext(GuideContext);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  if (!guide?.available) return null;

  async function replay() {
    setStatus("saving");
    try {
      await guide?.clear();
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="text-sm">
      <Button size="sm" variant="text" onClick={() => void replay()} disabled={status === "saving"}>
        {status === "saving" ? "Resetting guides…" : "Replay all guides"}
      </Button>
      <p role="status" className="text-danger">
        {status === "error" ? "Could not reset guides. Try again." : null}
      </p>
    </div>
  );
}

const mobileQuery = "(max-width: 47.999rem)";
const otherDialog =
  'dialog[open]:not([data-product-guide]), :is([role="dialog"], [role="alertdialog"])[aria-modal="true"]:not([hidden]):not([data-product-guide])';

function findAnchor(name: string) {
  return [...document.querySelectorAll<HTMLElement>(`[data-guide-anchor="${name}"]`)].find(
    (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible",
  );
}

type GuideStep = (typeof guides)[GuideName]["desktop"][number];

function visibleSteps(name: GuideName, mobile: boolean) {
  return guides[name][mobile ? "mobile" : "desktop"].flatMap((step: GuideStep) => {
    const target = findAnchor(step.anchor) ?? (step.fallback ? findAnchor(step.fallback) : undefined);
    return target ? [{ ...step, target }] : [];
  });
}

export function ProductGuide({ name }: { name: GuideName }) {
  const guide = useContext(GuideContext);
  if (!guide) return null;
  return <FirstVisit key={`${name}:${guide.revision}`} name={name} read={guide.read} mark={guide.mark} />;
}

function FirstVisit({
  name,
  read,
  mark,
}: {
  name: GuideName;
  read: GuideStore["read"];
  mark: GuideStore["mark"];
}) {
  const [eligible, setEligible] = useState(false);
  const [blocked, setBlocked] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [index, setIndex] = useState(0);
  const [steps, setSteps] = useState<ReturnType<typeof visibleSteps>>([]);
  const dismissed = useRef(false);

  useEffect(() => {
    let current = true;
    void read()
      .then((seen) => {
        if (current && seen && !seen.includes(name) && !dismissed.current) setEligible(true);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [name, read]);

  useEffect(() => {
    if (!eligible) return;
    const media = window.matchMedia(mobileQuery);
    let frame = 0;
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const hasDialog = [...document.querySelectorAll<HTMLElement>(otherDialog)].some(
          (element) => element.getClientRects().length > 0,
        );
        setBlocked(hasDialog);
        if (hasDialog) return;
        setMobile(media.matches);
        const next = visibleSteps(name, media.matches);
        setSteps((current) =>
          current.length === next.length &&
          current.every(
            (step, position) =>
              step.target === next[position]?.target && step.anchor === next[position]?.anchor,
          )
            ? current
            : next,
        );
      });
    }
    const observer = new MutationObserver((records) => {
      if (
        records.some(({ target }) => !(target instanceof Element && target.closest("[data-product-guide]")))
      )
        update();
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open", "hidden", "aria-modal", "class", "data-guide-anchor"],
    });
    media.addEventListener("change", update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      media.removeEventListener("change", update);
    };
  }, [eligible, name]);

  function finish() {
    dismissed.current = true;
    setEligible(false);
    void mark(name).catch(() => undefined);
  }

  const position = Math.min(index, steps.length - 1);
  const current = steps[position];
  if (!eligible || blocked || !current) return null;
  return (
    <GuideDialog
      step={current}
      index={position}
      count={steps.length}
      mobile={mobile}
      move={setIndex}
      finish={finish}
    />
  );
}

function GuideDialog({
  step,
  index,
  count,
  mobile,
  move,
  finish,
}: {
  step: GuideStep & { target: HTMLElement };
  index: number;
  count: number;
  mobile: boolean;
  move: (index: number) => void;
  finish: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [layout, setLayout] = useState<{
    highlight: ReturnType<typeof guideHighlight>;
    card: ReturnType<typeof guidePlacement>;
  } | null>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof element.showModal !== "function") return;
    element.showModal();
    return () => {
      element.close();
      if (document.querySelector(otherDialog)) return;
      if (previous?.isConnected && previous !== document.body) {
        previous.focus({ preventScroll: true });
      } else {
        const pageHeading = [...document.querySelectorAll<HTMLElement>("h1")].find(
          (heading) => heading.getClientRects().length,
        );
        if (pageHeading) {
          pageHeading.tabIndex = -1;
          pageHeading.focus({ preventScroll: true });
        }
      }
    };
  }, []);

  useLayoutEffect(() => {
    const content = card.current;
    const element = dialog.current;
    if (!content || !element) return;
    const target = step.target;
    const targetRect = target.getBoundingClientRect();
    if (
      targetRect.top < 8 ||
      targetRect.bottom > element.clientHeight - 8 ||
      targetRect.left < 8 ||
      targetRect.right > element.clientWidth - 8
    ) {
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    }
    const update = () => {
      const viewport = { width: element.clientWidth, height: element.clientHeight };
      const highlight = guideHighlight(target.getBoundingClientRect(), viewport);
      setLayout({
        highlight,
        card: guidePlacement(highlight, content.getBoundingClientRect(), viewport, mobile),
      });
    };
    const observer = new ResizeObserver(update);
    observer.observe(target);
    observer.observe(content);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("transitionend", update, true);
    update();
    const focusFrame = requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(focusFrame);
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("transitionend", update, true);
    };
  }, [mobile, step]);

  const last = index === count - 1;
  function keyboard(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      if (event.key === "ArrowLeft" && index > 0) move(index - 1);
      if (event.key === "ArrowRight" && !last) move(index + 1);
    }
    if (event.key === "Tab") {
      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (!buttons.length) return;
      const active = document.activeElement;
      const current = active instanceof HTMLButtonElement ? buttons.indexOf(active) : -1;
      const next =
        current < 0
          ? event.shiftKey
            ? buttons.length - 1
            : 0
          : (current + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
      event.preventDefault();
      buttons[next]?.focus();
    }
  }

  return (
    <dialog
      ref={dialog}
      data-product-guide
      className={styles.overlay}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(event) => {
        event.preventDefault();
        finish();
      }}
      onKeyDown={keyboard}
    >
      {layout ? <div className={styles.highlight} aria-hidden="true" style={layout.highlight} /> : null}
      <section
        ref={card}
        className={styles.card}
        style={{
          left: layout?.card.left ?? 8,
          top: layout?.card.top ?? 8,
          visibility: layout ? "visible" : "hidden",
        }}
      >
        {layout ? (
          <span
            aria-hidden="true"
            className={styles.arrow}
            data-side={layout.card.side}
            style={
              layout.card.side === "above" || layout.card.side === "below"
                ? { left: layout.card.arrow }
                : { top: layout.card.arrow }
            }
          />
        ) : null}
        <div
          className={`${styles.panel} relative overflow-y-auto rounded-[20px] border border-border bg-surface p-4 text-charcoal shadow-xl`}
        >
          <div aria-live="polite" aria-atomic="true">
            <p className="text-xs font-medium text-field-hint">
              {index + 1} of {count}
            </p>
            <h2
              ref={title}
              tabIndex={-1}
              id={`${id}-title`}
              className="mt-1 text-lg font-semibold focus:outline-none"
            >
              {step.title}
            </h2>
            <p id={`${id}-text`} className="mt-1.5 text-sm leading-relaxed text-gray-700">
              {step.text}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" variant="text" className="min-h-11 px-2 text-sm" onClick={finish}>
              Skip
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                className="border border-border text-sm"
                disabled={index === 0}
                onClick={() => move(index - 1)}
              >
                Back
              </Button>
              <Button size="sm" className="text-sm" onClick={last ? finish : () => move(index + 1)}>
                {last ? "Done" : "Next"}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </dialog>
  );
}
