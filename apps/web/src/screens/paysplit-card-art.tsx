"use client";

import { type PointerEvent, useRef } from "react";
import styles from "./paysplit-card-art.module.css";

type CardArtworkProps =
  | { placement: "dashboard"; cardholderName: string }
  | { placement: "setup"; cardholderName?: never };

const reducedMotion = "(prefers-reduced-motion: reduce)";

function CardStack({ cardholderName }: { cardholderName?: string }) {
  const name = cardholderName?.trim();
  return (
    <div className={styles.stack}>
      <div className={styles.float}>
        <div className={styles.back} />
        <div className={styles.face}>
          <span className={styles.wordmark}>PaySplit</span>
          <span className={styles.chip} />
          <div className={styles.details}>
            <span className={styles.mask}>•••• &nbsp; •••• &nbsp; •••• &nbsp; ••••</span>
            {name ? <span className={styles.cardholder}>{name}</span> : null}
          </div>
          <span className={styles.mastercard} />
        </div>
      </div>
    </div>
  );
}

function DashboardCardArtwork({ cardholderName }: { cardholderName: string }) {
  const camera = useRef<HTMLDivElement>(null);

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
    <div className={styles.dashboard} aria-hidden="true">
      <div className={styles.scene} onPointerMove={tiltCard} onPointerLeave={resetTilt}>
        <div className={styles.illumination} />
        <div className={styles.horizon}>
          <div className={styles.ground}>
            <div className={styles.rings} />
            <div className={styles.pulse} />
          </div>
        </div>
        <div ref={camera} className={styles.camera}>
          <CardStack cardholderName={cardholderName} />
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
