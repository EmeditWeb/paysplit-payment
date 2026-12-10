"use client";

import { createContext, type PointerEvent, type ReactNode, useContext, useRef, useState } from "react";
import styles from "./paysplit-card-art.module.css";

/** The member's virtual card. Without one the artwork stays plain decoration. */
export type CardOnArtwork = {
  cardholderName: string;
  last4: string;
  /** MM/YY */
  expiry: string;
  test: boolean;
  /** Fetches the full number; null if it couldn't be loaded. */
  onReveal: () => Promise<string | null>;
};
const CardContext = createContext<CardOnArtwork | null>(null);
export function CardArtworkProvider({ card, children }: { card: CardOnArtwork | null; children: ReactNode }) {
  return <CardContext value={card}>{children}</CardContext>;
}

type CardArtworkProps =
  | { placement: "dashboard"; cardholderName: string }
  | { placement: "setup"; cardholderName?: never };

const reducedMotion = "(prefers-reduced-motion: reduce)";

const hidden = "••••";
const grouped = (number: string) => number.match(/.{1,4}/g) ?? [];

function CardStack({ cardholderName, card }: { cardholderName?: string; card?: CardOnArtwork | null }) {
  const name = card?.cardholderName ?? cardholderName?.trim();
  const [number, setNumber] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const groups = number ? grouped(number) : [hidden, hidden, hidden, card?.last4 ?? hidden];
  async function toggle() {
    if (number || !card) return setNumber(null);
    setLoading(true);
    setNumber(await card.onReveal());
    setLoading(false);
  }
  return (
    <div className={styles.stack}>
      <div className={styles.float}>
        <div className={styles.back} />
        <div className={styles.face}>
          <span className={styles.wordmark}>PaySplit</span>
          <span className={styles.chip} />
          <div className={styles.details}>
            <span className={styles.mask}>{groups.join(" \u00a0 ")}</span>
            {card ? (
              <span className={styles.expiry}>
                {card.expiry}
                {card.test ? " · Test card" : ""}
              </span>
            ) : null}
            {name ? <span className={styles.cardholder}>{name}</span> : null}
          </div>
          <span className={styles.mastercard} />
          {card ? (
            <button
              type="button"
              className={styles.reveal}
              disabled={loading}
              aria-pressed={Boolean(number)}
              aria-label="Show full card number"
              title={number ? "Hide card number" : "Show card number"}
              onClick={toggle}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function DashboardCardArtwork({ cardholderName }: { cardholderName: string }) {
  const camera = useRef<HTMLDivElement>(null);
  const card = useContext(CardContext);

  function resetTilt() {
    const style = camera.current?.style;
    style?.removeProperty("--pointer-x");
    style?.removeProperty("--pointer-y");
  }

  function tiltCard(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || window.matchMedia(reducedMotion).matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    const style = camera.current?.style;
    style?.setProperty("--pointer-x", `${-y * 10}deg`);
    style?.setProperty("--pointer-y", `${x * 14}deg`);
  }

  return (
    <div className={styles.dashboard} aria-hidden={card ? undefined : "true"}>
      <div className={styles.scene} onPointerMove={tiltCard} onPointerLeave={resetTilt}>
        <div className={styles.illumination} />
        <div className={styles.horizon}>
          <div className={styles.ground}>
            <div className={styles.rings} />
            <div className={styles.pulse} />
          </div>
        </div>
        <div ref={camera} className={styles.camera}>
          <CardStack cardholderName={cardholderName} card={card} />
        </div>
      </div>
    </div>
  );
}

export function PaySplitCardArtwork({ placement, cardholderName }: CardArtworkProps) {
  if (placement === "dashboard") return <DashboardCardArtwork cardholderName={cardholderName} />;

  return (
    <div aria-hidden="true" className={`${styles.art} ${styles.setup}`}>
      <CardStack />
    </div>
  );
}
