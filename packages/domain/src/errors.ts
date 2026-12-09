/** A broken business rule inside the domain. The API maps these to its own error catalogue. */
export class DomainError extends Error {
  readonly code: "INVALID_AMOUNT" | "INVALID_RULE" | "UNBALANCED_ENTRY" | "INVALID_TRANSITION";

  constructor(code: DomainError["code"], message: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}
