import Link from "next/link";
import { marketingMetadata } from "@/screens/marketing-metadata";
import { PublicHero, publicCta, publicWrap } from "@/screens/public-site";

const title = "About PaySplit";
const summary =
  "PaySplit gives your salary a plan. Send money to your savings goals and the people you pay regularly, using rules you set once and can update as your needs change.";
export const metadata = marketingMetadata("/about", title, summary);

const steps = [
  {
    title: "Set up your salary account",
    detail:
      "Verify your identity to get a dedicated account number. Share it with your employer so your pay can come into PaySplit.",
  },
  {
    title: "Decide where your pay goes",
    detail:
      "Create a wallet for a goal or add a beneficiary for an external bank payment. Give each split rule a fixed amount or a percentage, then set its priority.",
  },
  {
    title: "See what happened on payday",
    detail:
      "After your salary payment is confirmed, PaySplit evaluates your rules in priority order. Review completed, skipped, or pending allocations in your transaction history.",
  },
];

export default function About() {
  return (
    <>
      <PublicHero title={title} summary={summary}>
        <figure className="grid gap-3 rounded-[24px] border border-white/20 bg-white/8 p-4 sm:p-6">
          <figcaption className="text-sm font-semibold text-[#c8dbef]">Example salary split</figcaption>
          <div className="rounded-xl border border-white/15 bg-[#142844] p-4">
            <p className="text-sm text-[#c8dbef]">Confirmed salary</p>
            <p className="mt-1 text-2xl font-semibold">₦500,000</p>
          </div>
          <div
            aria-hidden="true"
            className="grid h-2 grid-cols-[2fr_1fr_2fr] gap-1 overflow-hidden rounded-full"
          >
            <span className="bg-primary-500" />
            <span className="bg-[#b0a6ff]" />
            <span className="bg-[#9ed5c7]" />
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm min-[480px]:grid-cols-3">
            <div>
              <dt className="text-[#c8dbef]">Rent</dt>
              <dd className="mt-1 font-semibold">₦200,000</dd>
            </div>
            <div>
              <dt className="text-[#c8dbef]">Savings</dt>
              <dd className="mt-1 font-semibold">₦100,000</dd>
            </div>
            <div>
              <dt className="text-[#c8dbef]">Remaining</dt>
              <dd className="mt-1 font-semibold">₦200,000</dd>
            </div>
          </dl>
        </figure>
      </PublicHero>
      <section className={`${publicWrap} py-12 sm:py-16`}>
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {steps.map((step) => (
            <li key={step.title} className="rounded-[20px] border border-border bg-surface p-5 sm:p-6">
              <h3 className="text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-700">{step.detail}</p>
            </li>
          ))}
        </ol>
        <Link href="/sign-up" className={`${publicCta} mt-7`}>
          Get started
        </Link>
      </section>
    </>
  );
}
