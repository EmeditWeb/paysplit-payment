import { auth } from "@clerk/nextjs/server";
import { canTransact } from "@paysplit/contracts";
import type { ReactNode } from "react";
import { loadCard, loadMember } from "@/live/account";
import { LiveCard } from "@/live/card";
import { MemberGuides } from "@/live/guides";
import { IconTooltips } from "@/live/icon-tooltips";
import { PageVisits } from "@/live/page-visits";
import { PaymentsProvider } from "@/live/payments";
import { MemberProvider } from "@/screens/shared";

// Every page in this group belongs to a signed-in member; anyone else is sent to sign in.
// Moving money and exports stay locked until the member has finished KYC and setup.
// `receipt` is the @receipt folder: a transaction opened from any of these pages shows over that page.
export default async function MemberLayout({
  children,
  receipt,
}: {
  children: ReactNode;
  receipt: ReactNode;
}) {
  await auth.protect();
  // Asked for together, so the page waits for one answer and not two. The API gives a card only to verified members.
  const [member, card] = await Promise.all([loadMember(), loadCard()]);
  return (
    <MemberProvider
      value={{
        name: `${member.firstName} ${member.lastName}`.trim(),
        avatarUrl: member.avatarUrl,
        locked: !canTransact(member.onboarding),
      }}
    >
      <PageVisits />
      <IconTooltips />
      <PaymentsProvider>
        <MemberGuides enabled={canTransact(member.onboarding)}>
          <LiveCard card={card}>{children}</LiveCard>
          {receipt}
        </MemberGuides>
      </PaymentsProvider>
    </MemberProvider>
  );
}
