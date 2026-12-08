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

function ArrowRight() {
  return <Image src="/landing/arrow-right.svg" alt="" width={16} height={16} />;
}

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
      <span className="flex w-[100px] flex-col font-poppins">
        <span className="text-[11px] leading-[1.3] text-[#b3b3b3]">Download on the</span>
        <span className="text-base font-medium leading-[1.5] text-white">{store}</span>
      </span>
    </span>
  );
}

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col" style={{ background: pageBackground }}>
      <header className="sticky top-0 z-20 flex items-center flex-wrap justify-between gap-2 px-4 py-3 xl:px-[50px] xl:py-[21px]">
        <Link
          href="/"
          className="inline-flex min-h-11 w-fit items-center xl:w-[240px]"
          aria-label="PaySplit home"
        >
          <Brand tone="light" />
        </Link>
        <nav className="hidden items-center gap-10 text-base leading-6 text-[#faf9f6] lg:flex">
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
        <div className="flex items-center justify-between xl:w-[240px]">
          <Link
            href="/sign-in"
            className="flex min-h-11 items-center gap-2 rounded-sm px-3 xl:h-[60px] xl:px-4 text-sm text-white"
          >
            Login
            <ArrowRight />
          </Link>
          <Link
            href="/sign-up"
            className="flex min-h-11 items-center gap-2 rounded-sm bg-primary-500 px-3 xl:h-[60px] xl:px-4 text-[13.846px] leading-[1.3] text-white hover:bg-primary-600"
          >
            Get Started
            <ArrowRight />
          </Link>
        </div>
      </header>

      <main className="relative min-h-[550px] overflow-hidden xl:h-[801px]">
        {/* MacBook mockup: 1597-wide group placed 80px from the left edge of the 1440 frame. */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-[-155px] hidden h-[1197.75px] w-[1597px] xl:block"
          style={{ left: "calc(50% - 640px)" }}
        >
          <div className="absolute top-[324.19px] left-[190.31px] h-[612.98px] w-[1009.3px]">
            <Image src="/landing/macbook.png" alt="" fill sizes="1010px" className="object-cover" priority />
          </div>
          <div className="absolute top-[335.9px] left-[534.19px] h-[560.28px] w-[651.04px]">
            <Image
              src="/landing/dashboard-screen.png"
              alt=""
              fill
              sizes="652px"
              className="object-cover"
              priority
            />
          </div>
          <div className="absolute top-[825.38px] left-0 h-[372.37px] w-[1597px]">
            <Image src="/landing/platform.png" alt="" fill sizes="1597px" className="object-cover" />
          </div>
        </div>
        <div
          aria-hidden
          className="absolute top-[497px] hidden h-[720px] xl:block w-[720px] -translate-x-1/2 rounded-full bg-[rgba(18,18,18,0.8)] blur-[97px]"
          style={{ left: "calc(50% + 260px)" }}
        />

        <div className="relative flex flex-col gap-[33px] px-5 pt-14 md:px-10 xl:absolute xl:top-[170px] xl:left-[56px] xl:px-0 xl:pt-0">
          <h1 className="w-full max-w-[493px] font-arimo text-[clamp(2.6rem,6vw,70px)] leading-[1.03] xl:leading-[61px] text-white [text-box:trim-both_cap_alphabetic]">
            We automate salary partitions that ignite financial clarity.
          </h1>
          <div className="flex flex-wrap gap-2">
            <StoreBadge icon={appleIcon} store="App Store" className="w-[178px] px-5" />
            <StoreBadge icon={googlePlayIcon} store="Google play" className="w-[173px] px-[10px]" />
          </div>
        </div>
      </main>
    </div>
  );
}
