import Link from "next/link";
import { marketingMetadata } from "@/screens/marketing-metadata";
import { PublicHero, publicCta, publicLink, publicWrap } from "@/screens/public-site";

const title = "Contact PaySplit";
const summary =
  "Find help with account verification, your salary account, split rules, or a transaction you need to check.";
export const metadata = marketingMetadata("/contact", title, summary);

const topics = [
  {
    title: "Account or verification",
    text: "Tell us what step you reached and share the error message if you saw one. Keep your password, identity numbers, and verification codes private.",
  },
  {
    title: "Salary split or transfer",
    text: "Include the date, amount, and transaction reference from your history. A reference helps identify the payment without sharing your full bank details.",
  },
  {
    title: "Privacy requests",
    text: "You can ask about your personal data or raise a privacy concern. Start with the type of request and the email address on your account.",
  },
];

export default function Contact() {
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();
  const hasSupportEmail = supportEmail && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(supportEmail);
  return (
    <>
      <PublicHero title={title} summary={summary} />
      <div className={`${publicWrap} grid gap-5 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:py-14`}>
        <section className="self-start rounded-[20px] border border-border bg-surface p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Get support</h2>
          {hasSupportEmail ? (
            <>
              <p className="mt-2 text-sm leading-relaxed break-all text-gray-700">{supportEmail}</p>
              <a href={`mailto:${supportEmail}`} className={`${publicCta} mt-4`}>
                Email PaySplit
              </a>
            </>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-gray-700">
              Email support is currently unavailable on this site.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-x-5 border-t border-border pt-2">
            <Link href="/sign-in" className={publicLink}>
              Log in to check your account
            </Link>
            <Link href="/blog" className={publicLink}>
              Browse PaySplit guides
            </Link>
          </div>
        </section>
        <section className="rounded-[20px] border border-border bg-surface p-5 sm:p-7">
          <h2 className="text-xl font-semibold">What to include in your message</h2>
          <dl className="mt-4 grid divide-y divide-border">
            {topics.map(({ title, text }) => (
              <div key={title} className="py-4 first:pt-0 last:pb-0">
                <dt className="font-semibold">{title}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-gray-700">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
