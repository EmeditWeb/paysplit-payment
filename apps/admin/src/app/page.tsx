import { Brand } from "@paysplit/ui";
import Image from "next/image";
import { LoginForm } from "./login-form";

// Figma "Admin Login" frame 6640:7833 (1440 x 949).
export default function AdminLoginPage() {
  return (
    <div className="flex min-h-dvh bg-[#fcfcfc] p-5">
      <div className="flex flex-1 flex-col justify-between rounded-[20px] bg-white">
        <header className="flex h-[72px] items-center border-b border-border px-8">
          <Brand />
        </header>

        <main className="flex flex-col items-center p-[50px]">
          <section
            aria-labelledby="login-title"
            className="flex w-full max-w-[540px] flex-col items-center rounded-[20px] bg-white"
          >
            <div className="flex w-full flex-col gap-1 px-6 pt-6 pb-5 text-center">
              <h1 id="login-title" className="text-2xl font-medium leading-7 text-black">
                Welcome back!
              </h1>
              <p className="text-sm leading-5 text-[#475467]">
                Please enter your details, to log in to your account
              </p>
            </div>
            <LoginForm />
          </section>
        </main>

        <footer className="flex h-[72px] items-center justify-between border-t border-border px-8 text-sm leading-[1.5]">
          <p className="flex items-center gap-[10px] whitespace-nowrap">
            <span className="text-black">Paysplit 2026</span>
            <a href="/terms" className="text-[#9e9e9e] underline">
              Terms of Use
            </a>
            <a href="/privacy" className="text-[#9e9e9e] underline">
              Privacy Policy
            </a>
          </p>
          <p className="flex items-center gap-[10px] whitespace-nowrap">
            <span className="flex items-center gap-[10px] text-black">
              <Image src="/login/global.svg" alt="" width={14} height={14} />
              English
            </span>
            <span className="text-[#9e9e9e] underline">United States</span>
          </p>
        </footer>
      </div>
    </div>
  );
}
