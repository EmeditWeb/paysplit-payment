import { Brand } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";

// Figma "Landing Page" frame 6418:11594 (1440 x 903).
// Two soft blue radial glows over a black-to-#121212 linear gradient, as in the frame fill.
const pageBackground = [
  "radial-gradient(ellipse 37% 110% at 13% 115%, rgba(51,167,245,0.31), rgba(51,167,245,0) 100%)",
  "radial-gradient(ellipse 31% 106% at 67% 112%, rgba(51,167,245,0.23), rgba(51,167,245,0.17) 45%, rgba(51,167,245,0) 100%)",
  "linear-gradient(90deg, #000000 0%, #121212 100%)",
].join(", ");

const navLinks = [
  { label: "About PaySplit", href: "/about" },
  { label: "Blog", href: "/blog" },
  { label: "Contact", href: "/contact" },
];

// Icon boxes and offsets match the Figma layers: Apple 28px box, Google Play 24px box.
type StoreIcon = { src: string; box: number; width: number; height: number; left: number; top: number };

const appleIcon: StoreIcon = {
  src: "/landing/apple.svg",
  box: 28,
  width: 23.58,
  height: 28,
  left: 2.33,
  top: 0,
};
const googlePlayIcon: StoreIcon = {
  src: "/landing/google-play.svg",
  box: 24,
  width: 21.64,
  height: 24,
  left: 1,
  top: 0.5,
};

function StoreBadge({ icon, store, className }: { icon: StoreIcon; store: string; className: string }) {
  return (
    <span
      className={`flex items-center justify-center gap-[6px] rounded-[20px] bg-[#121212] py-[10px] ${className}`}
    >
      <span className="relative shrink-0" style={{ width: icon.box, height: icon.box }}>
        <Image
          src={icon.src}
          alt=""
          width={icon.width}
          height={icon.height}
          className="absolute"
          style={{ left: icon.left, top: icon.top }}
        />
      </span>
      <span className="flex min-w-0 flex-col font-poppins sm:w-[100px]">
        <span className="whitespace-nowrap text-[10px] leading-[1.3] sm:text-[11px] text-[#b3b3b3]">
          Download on the
        </span>
        <span className="text-[13px] font-medium leading-[1.5] sm:text-base text-white">{store}</span>
      </span>
    </span>
  );
}

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col" style={{ background: pageBackground }}>
      <header className="sticky top-0 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] xl:px-[50px] xl:py-[21px]">
        <Link
          href="/"
          className="inline-flex min-h-11 w-fit items-center rounded-sm focus-visible:outline-2 focus-visible:outline-primary-400"
          aria-label="PaySplit home"
        >
          <Brand tone="light" label="PaySplit" prominent />
        </Link>
        <nav className="hidden items-center gap-8 text-sm leading-6 text-[#faf9f6] lg:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-primary-300"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center justify-self-end gap-1.5 sm:gap-2">
          <Link
            href="/sign-in"
            className="paysplit-cta flex min-h-11 min-w-11 items-center justify-center rounded-sm px-2.5 text-xs font-medium text-white hover:bg-white/10 sm:px-3 sm:text-sm focus-visible:outline-2 focus-visible:outline-primary-400 xl:h-[60px] xl:px-4"
          >
            Login
          </Link>
          <Link
            href="/sign-up"
            className="paysplit-cta flex min-h-11 items-center rounded-sm bg-primary-500 px-2.5 text-xs leading-[1.3] text-white sm:px-3 sm:text-sm hover:bg-primary-600 focus-visible:outline-2 focus-visible:outline-primary-400 xl:h-[60px] xl:px-4"
          >
            Get Started
          </Link>
        </div>
      </header>

      <main className="relative flex flex-1 flex-col overflow-hidden xl:block xl:min-h-[801px]">
        {/* MacBook mockup: 1597-wide group placed 80px from the left edge of the 1440 frame. */}
        <div
          aria-hidden
          className="paysplit-landing-artwork pointer-events-none relative order-2 hidden md:block mx-auto mt-5 aspect-[1597/874] w-full max-w-[820px] xl:absolute xl:top-[-155px] xl:left-[calc(50%-640px)] xl:mt-0 xl:h-[1197.75px] xl:w-[1597px] xl:max-w-none"
        >
          <div className="absolute top-0 left-[11.916%] h-[70.171%] w-[63.2%] xl:top-[324.19px] xl:left-[190.31px] xl:h-[612.98px] xl:w-[1009.3px]">
            <Image
              src="/landing/macbook.png"
              alt=""
              fill
              sizes="(min-width: 1280px) 1010px, (min-width: 820px) 520px, (min-width: 768px) 63vw, 1px"
              className="object-cover"
            />
          </div>
          <div className="absolute top-[1.341%] left-[33.45%] h-[64.137%] w-[40.77%] xl:top-[335.9px] xl:left-[534.19px] xl:h-[560.28px] xl:w-[651.04px]">
            <Image
              src="/landing/dashboard-screen.png"
              alt=""
              fill
              sizes="(min-width: 1280px) 652px, (min-width: 820px) 335px, (min-width: 768px) 41vw, 1px"
              className="object-cover"
            />
          </div>
          <div className="absolute top-[57.37%] left-0 h-[42.63%] w-full xl:top-[825.38px] xl:h-[372.37px]">
            <Image
              src="/landing/platform.png"
              alt=""
              fill
              sizes="(min-width: 1280px) 1597px, (min-width: 820px) 820px, (min-width: 768px) 100vw, 1px"
              className="object-cover"
            />
          </div>
        </div>
        <div
          aria-hidden
          className="absolute top-[497px] hidden h-[720px] xl:block w-[720px] -translate-x-1/2 rounded-full bg-[rgba(18,18,18,0.8)] blur-[97px]"
          style={{ left: "calc(50% + 260px)" }}
        />

        <div className="paysplit-enter relative order-1 flex flex-col gap-5 px-5 pt-9 md:px-10 md:pt-12 xl:gap-[33px] xl:absolute xl:top-[170px] xl:left-[56px] xl:px-0 xl:pt-0">
          <h1 className="w-full max-w-[493px] font-arimo text-[clamp(2.125rem,6vw,70px)] leading-[1.03] xl:leading-[61px] text-white [text-box:trim-both_cap_alphabetic]">
            We automate salary partitions that ignite financial clarity.
          </h1>
          <div className="grid w-full max-w-[359px] grid-cols-2 gap-2 sm:grid-cols-[178px_173px]">
            <StoreBadge icon={appleIcon} store="App Store" className="px-2 sm:px-5" />
            <StoreBadge icon={googlePlayIcon} store="Google Play" className="px-2 sm:px-2.5" />
          </div>
        </div>
      </main>
    </div>
  );
}
