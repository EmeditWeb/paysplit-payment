"use client";

import { useAuth } from "@clerk/nextjs";
import type { CardView } from "@paysplit/contracts";
import type { ReactNode } from "react";
import { CardArtworkProvider } from "@/screens/paysplit-card-art";
import { splitApi } from "./split-api";

/** Puts the member's card on every card artwork. The full number is fetched only when they ask for it. */
export function LiveCard({ card, children }: { card: CardView | null; children: ReactNode }) {
  const { getToken } = useAuth();
  return (
    <CardArtworkProvider
      card={
        card && {
          cardholderName: card.cardholderName,
          last4: card.last4,
          expiry: `${String(card.expiryMonth).padStart(2, "0")}/${String(card.expiryYear).slice(-2)}`,
          test: card.test,
          onReveal: async () => {
            const result = await splitApi.cardNumber(await getToken()).catch(() => null);
            return result?.number ?? null;
          },
        }
      }
    >
      {children}
    </CardArtworkProvider>
  );
}
