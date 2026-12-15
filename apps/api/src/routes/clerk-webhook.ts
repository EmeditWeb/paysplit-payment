import { verifyWebhook } from "@clerk/backend/webhooks";
import { AppError, roleFrom } from "@paysplit/contracts";
import { Hono } from "hono";
import { logActivity } from "../activity.js";
import { sendEmails } from "../email.js";
import type { Env } from "../env.js";
import type { Services } from "../services.js";

/**
 * Clerk's sign-up, sign-in, sign-out and account-deleted messages. Each is signed with the secret from Clerk's
 * webhook page; anything else is refused. Sign-ins add the browser, device type and approximate city that Clerk saw.
 * No IP address is stored.
 */
export function clerkWebhookRoutes(services: Services | undefined, env: Env) {
  const app = new Hono();
  app.post("/webhooks/clerk", async (c) => {
    if (!services || !env.CLERK_WEBHOOK_SIGNING_SECRET) throw new AppError("SERVICE_UNAVAILABLE");
    // Clerk may send the same message again; its id makes sure it is logged once.
    const eventId = c.req.header("svix-id") ?? c.req.header("webhook-id") ?? undefined;
    const event = await verifyWebhook(c.req.raw, { signingSecret: env.CLERK_WEBHOOK_SIGNING_SECRET }).catch(
      () => {
        logActivity(services, {
          category: "system",
          level: "warning",
          action: "webhook_refused",
          memberId: null,
          detail: "A sign-in webhook with a bad signature was refused",
        });
        throw new AppError("UNAUTHENTICATED");
      },
    );

    const who = async (userId: string) => {
      const person = await services.getMember(userId);
      const name = person ? `${person.firstName} ${person.lastName}`.trim() || person.email : "Unknown user";
      const isStaff = person ? roleFrom(person.publicMetadata) !== "customer" : false;
      // Staff aren't members, so their entries name them without linking a member page. Signing up also signs the
      // member in, often before the sign-up message arrives, so their record is made here if it isn't there yet.
      if (person && !isStaff) await services.accounts.ensure(person);
      const memberId = person && !isStaff ? userId : null;
      return { name: isStaff ? `${name} (staff)` : name, memberId };
    };

    if (event.type === "user.created") {
      const { name } = await who(event.data.id);
      const person = await services.getMember(event.data.id);
      // A new member gets their record now, so the entry links to them, and a welcome email.
      if (person && roleFrom(person.publicMetadata) === "customer") {
        await services.accounts.ensure(person);
        services.background(
          services.email
            .queue(person.id, {
              key: `welcome:${person.id}`,
              subject: "Welcome to PaySplit",
              body: "Welcome to PaySplit. Set your rules once, and every salary is split the moment it lands: savings, rent, family and more.\nFirst, verify your identity with your BVN or NIN and a short face check. You can set up wallets and rules before that, and they start working once you're verified.",
              link: "/dashboard",
              follows: "email",
            })
            .then(() => sendEmails(services, person.id))
            .catch(() => {}),
        );
      }
      logActivity(services, {
        category: "auth",
        action: "sign_up",
        actorId: event.data.id,
        actorName: name,
        eventId,
        memberId: person && roleFrom(person.publicMetadata) === "customer" ? event.data.id : null,
        detail: "Created an account",
      });
    } else if (event.type === "user.deleted") {
      // The person's sign-in is gone, so their PaySplit records go too, or are closed if they have money history.
      if (event.data.id) await services.accounts.erase(event.data.id);
    } else if (event.type === "session.created") {
      const { name, memberId } = await who(event.data.user_id);
      const sessionId = event.data.id;
      // The device and city can take a few seconds to appear, so the entry is written after Clerk has its answer.
      services.background(
        services.signInPlace(sessionId).then(async (place) => {
          logActivity(services, {
            category: "auth",
            action: "sign_in",
            actorId: event.data.user_id,
            actorName: name,
            eventId,
            memberId,
            detail: "Signed in",
            ...place,
          });
          // Members only, only from a device and city not seen before, and once however often Clerk sends it.
          if (
            !memberId ||
            (await services.admin.signedInFromBefore(memberId, place, eventId).catch(() => true))
          )
            return;
          const where = [place.device, place.city && `in ${place.city}`].filter(Boolean).join(" ");
          const when = new Date().toLocaleString("en-NG", {
            timeZone: "Africa/Lagos",
            dateStyle: "medium",
            timeStyle: "short",
          });
          await services.email
            .queue(memberId, {
              key: `sign-in:${sessionId}`,
              subject: "New sign-in to PaySplit",
              body: `You signed in to PaySplit${where ? ` from ${where}` : ""} on ${when}, Lagos time.\nIf this wasn't you, change your password now and turn on two-factor authentication in Settings, Security.`,
              link: "/settings",
              follows: "security",
            })
            .then(() => sendEmails(services, memberId))
            .catch(() => {});
        }),
      );
    } else if (
      event.type === "session.ended" ||
      event.type === "session.removed" ||
      event.type === "session.revoked"
    ) {
      const { name, memberId } = await who(event.data.user_id);
      logActivity(services, {
        category: "auth",
        action: "sign_out",
        actorId: event.data.user_id,
        actorName: name,
        eventId,
        memberId,
        detail: event.type === "session.revoked" ? "Signed out by another device" : "Signed out",
      });
    }
    return c.json({ received: true });
  });
  return app;
}
