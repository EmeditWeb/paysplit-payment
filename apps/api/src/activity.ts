import type { NewAudit, Services } from "./services.js";

/** Something for the activity log. Member actions name the member as the actor. */
export type LogEntry = Omit<NewAudit, "actorId" | "actorName"> & { actorId?: string; actorName?: string };

/**
 * Writes to the activity log after the answer has gone, so logging never slows or fails what it records, then tells
 * open staff pages. Only the server calls this: the browser can't write to the log.
 */
export const logActivity = (s: Services, entry: LogEntry) =>
  s.background(
    // Started on the next tick, so even a missing log store can only fail quietly here.
    Promise.resolve()
      .then(() =>
        s.admin.recordAudit({
          ...entry,
          actorId: entry.actorId ?? entry.memberId ?? "system",
          actorName: entry.actorName ?? (entry.memberId ? "Member" : "PaySplit"),
        }),
      )
      .then(() => s.realtime.publishStaff())
      .catch(() => {}),
  );
