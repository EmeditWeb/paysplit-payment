import styles from "./paysplit-card-art.module.css";

export function PaySplitCardArtwork({ placement }: { placement: "dashboard" | "setup" }) {
  return (
    <div aria-hidden="true" className={`${styles.art} ${styles[placement]}`}>
      <div className={styles.stack}>
        <div className={styles.back} />
        <div className={styles.face}>
          <span className={styles.wordmark}>PaySplit</span>
          <span className={styles.chip} />
          <span className={styles.mask}>•••• &nbsp; •••• &nbsp; •••• &nbsp; ••••</span>
          <span className={styles.mastercard} />
        </div>
      </div>
    </div>
  );
}
