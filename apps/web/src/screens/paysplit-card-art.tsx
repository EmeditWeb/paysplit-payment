import styles from "./paysplit-card-art.module.css";

type CardArtworkProps =
  | { placement: "dashboard"; cardholderName: string }
  | { placement: "setup"; cardholderName?: never };

export function PaySplitCardArtwork({ placement, cardholderName }: CardArtworkProps) {
  const name = cardholderName?.trim();
  return (
    <div aria-hidden="true" className={`${styles.art} ${styles[placement]}`}>
      <div className={styles.stack}>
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
