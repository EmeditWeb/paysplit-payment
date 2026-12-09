"use client";

import { type PointerEvent, useRef, useState, useSyncExternalStore } from "react";
import styles from "./paysplit-card-art.module.css";

type CardArtworkProps =
  | { placement: "dashboard"; cardholderName: string }
  | { placement: "setup"; cardholderName?: never };

const reducedMotion = "(prefers-reduced-motion: reduce)";

function subscribeToMotionPreference(onChange: () => void) {
  const media = window.matchMedia(reducedMotion);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(reducedMotion).matches;
}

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
  const reduced = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion, () => true);
  const [motion, setMotion] = useState<boolean | null>(null);
  const camera = useRef<HTMLDivElement>(null);
  const playing = motion ?? !reduced;

  function resetTilt() {
    const style = camera.current?.style;
    style?.removeProperty("--pointer-x");
    style?.removeProperty("--pointer-y");
  }

  function tiltCard(event: PointerEvent<HTMLDivElement>) {
    if (!playing || reduced || event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    const style = camera.current?.style;
    style?.setProperty("--pointer-x", `${-y * 10}deg`);
    style?.setProperty("--pointer-y", `${x * 14}deg`);
  }

  function toggleMotion() {
    if (playing) resetTilt();
    setMotion(!playing);
  }

  return (
    <div className={styles.dashboard} data-motion={playing ? "playing" : "paused"}>
      <div className={styles.scene} aria-hidden="true" onPointerMove={tiltCard} onPointerLeave={resetTilt}>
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
      <button
        type="button"
        onClick={toggleMotion}
        className={`${styles.motionControl} min-h-11 rounded-lg border border-white/20 bg-[#15243a] px-3 text-xs font-semibold text-white hover:bg-[#263955] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400`}
      >
        {playing ? "Pause motion" : "Play motion"}
      </button>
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
