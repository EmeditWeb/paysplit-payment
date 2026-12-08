"use client";

import Image from "next/image";
import { useState } from "react";

const inputClass =
  "h-[60px] w-full rounded-sm border border-[#d0d5dd] bg-white px-[14px] text-base leading-6 text-charcoal shadow-[0_1px_2px_0_rgba(16,24,40,0.05)] outline-none placeholder:text-[#667085] focus:border-primary-500 focus:ring-4 focus:ring-primary-100";
const labelClass = "text-sm font-medium leading-5 text-[#344054]";

// Figma "Admin Login" modal (6640:7989). Sign-in is wired to Clerk once its keys are set.
export function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);

  return (
    // shortcut: submit does nothing until Clerk is connected (needs keys from docs/KEYS.md).
    <form className="flex w-full flex-col" onSubmit={(event) => event.preventDefault()}>
      <div className="flex flex-col gap-5 px-6">
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-[6px]">
            <span className={labelClass}>Email</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              placeholder="Enter your email"
              required
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-[6px]">
            <span className={labelClass}>Password</span>
            <span className="relative">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                placeholder="******"
                required
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute top-1/2 right-[14px] -translate-y-1/2"
              >
                <Image src="/login/eye.svg" alt="" width={24} height={24} />
              </button>
            </span>
          </label>
        </div>
        <div className="flex items-center">
          <label className="flex flex-1 items-start gap-2">
            <input
              type="checkbox"
              name="remember"
              className="mt-[2px] size-4 rounded-[4px] border border-[#d0d5dd] accent-primary-500"
            />
            <span className={labelClass}>Remember for 30 days</span>
          </label>
          <a
            href="/forgot-password"
            className="text-sm font-medium leading-5 text-primary-500 hover:text-primary-600"
          >
            Forgot password
          </a>
        </div>
      </div>
      <div className="flex flex-col pt-8">
        <Image src="/login/divider.svg" alt="" width={540} height={25} className="h-[25px] w-full" />
        <div className="px-6 pb-6">
          <button
            type="submit"
            className="flex h-[60px] w-full items-center justify-center rounded-sm bg-primary-500 px-[18px] text-base font-medium leading-6 text-white shadow-[0_1px_2px_0_rgba(16,24,40,0.05)] hover:bg-primary-600"
          >
            Confirm
          </button>
        </div>
      </div>
    </form>
  );
}
