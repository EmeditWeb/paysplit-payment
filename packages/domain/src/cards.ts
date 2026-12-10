export type IssuedCard = {
  providerReference: string;
  brand: "mastercard";
  last4: string;
  expiryMonth: number;
  expiryYear: number;
};

/** Issues virtual cards. PaySplit never stores a full card number: `revealNumber` asks the provider each time. */
export interface CardProvider {
  /** "test" is shown on the card itself, so nobody mistakes it for one that can pay. */
  readonly name: "test";
  issueCard(input: { customerReference: string; cardholderName: string }): Promise<IssuedCard>;
  revealNumber(providerReference: string): Promise<string>;
}
