import { Brand } from "@paysplit/ui";

// Placeholder until the Figma landing page and sign-in flow are built (M2).
export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex h-16 items-center border-b border-border bg-surface px-9">
        <Brand />
      </header>
      <section className="mx-auto flex max-w-2xl flex-1 flex-col justify-center px-6 py-16">
        <h1 className="text-4xl font-semibold text-charcoal">Your salary, split automatically.</h1>
        <p className="mt-4 text-lg text-gray-700">
          Set your rules once. Every payday PaySplit moves money into your savings wallets and sends it to the
          people you support, with a receipt for every naira.
        </p>
      </section>
    </main>
  );
}
