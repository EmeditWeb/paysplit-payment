import { Brand } from "@paysplit/ui";

// Placeholder until the admin sign-in and overview are built (M6).
export default function AdminHome() {
  return (
    <main className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex h-16 items-center border-b border-border bg-surface px-9">
        <Brand label="Paysplit Admin" />
      </header>
      <section className="mx-auto flex max-w-2xl flex-1 flex-col justify-center px-6 py-16">
        <h1 className="text-3xl font-semibold text-charcoal">Admin dashboard</h1>
        <p className="mt-4 text-base text-gray-700">
          Sign-in, users, salary pay-ins and split runs arrive in Milestone 6.
        </p>
      </section>
    </main>
  );
}
