import { DomainError } from "./errors.js";

/**
 * A payout's life: queued (funds reserved) → in_flight (sent to the provider) → succeeded or failed.
 * A failed payout is reversed (funds back to salary). An in_flight payout with no answer is reconciled with the
 * provider before any retry, and a retry reuses the same reference so the provider can reject a duplicate.
 */
export type TransferStatus = "queued" | "in_flight" | "succeeded" | "failed" | "reversed";

const transferMoves: Record<TransferStatus, readonly TransferStatus[]> = {
  queued: ["in_flight", "failed"],
  in_flight: ["succeeded", "failed"],
  failed: ["reversed"],
  succeeded: [],
  reversed: [],
};

export function canMoveTransfer(from: TransferStatus, to: TransferStatus): boolean {
  return transferMoves[from].includes(to);
}

export function moveTransfer(from: TransferStatus, to: TransferStatus): TransferStatus {
  if (from === to) return to; // the same webhook twice is not an error
  if (!canMoveTransfer(from, to))
    throw new DomainError("INVALID_TRANSITION", `A transfer cannot go from ${from} to ${to}.`);
  return to;
}

export type RunItemStatus = "allocated" | "skipped" | TransferStatus;
export type RunStatus = "pending" | "successful" | "partially_completed" | "failed";

/**
 * A split run's status, from its items. Wallet allocations are "allocated" at once; beneficiary payouts follow the
 * transfer statuses. A run with nothing to do (no active rules) counts as successful.
 */
export function runStatus(items: readonly RunItemStatus[]): RunStatus {
  if (items.some((s) => s === "queued" || s === "in_flight")) return "pending";
  const done = items.filter((s) => s === "allocated" || s === "succeeded").length;
  if (done === items.length) return "successful";
  return done === 0 ? "failed" : "partially_completed";
}
