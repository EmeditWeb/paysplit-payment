"use client";

import Image from "next/image";
import { type CSSProperties, type ReactNode, useEffect, useId, useRef } from "react";

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  width?: number;
  headerImageSrc?: string;
  desktopPlacement?: "center" | "top-right";
  mobilePage?: boolean;
  mobileTitle?: string;
  mobileDescription?: string;
  mobileToolbar?: boolean;
  mobileAction?: ReactNode;
  mobileIcon?: boolean;
  className?: string;
};

export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  actions,
  children,
  wide,
  width,
  headerImageSrc,
  desktopPlacement = "center",
  mobilePage = false,
  mobileTitle,
  mobileDescription,
  mobileToolbar = false,
  mobileAction,
  mobileIcon = false,
  className = "",
}: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const toolbar = mobilePage && mobileToolbar;
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  const anchored = desktopPlacement === "top-right";
  return (
    <dialog
      ref={dialog}
      style={{ "--dialog-width": `${width ?? (wide ? 678 : 540)}px` } as CSSProperties}
      aria-labelledby={`${id}-title`}
      aria-describedby={description || mobileDescription ? `${id}-description` : undefined}
      // React passes both events up from a dialog inside this one, so each dialog only answers its own.
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      // Browsers can close a dialog on Escape without a cancel event first; the owner must still hear about it.
      onClose={(event) => {
        if (open && event.target === event.currentTarget) onClose();
      }}
      className={`paysplit-dialog fixed inset-x-0 bottom-0 m-0 max-h-[calc(100dvh-1rem)] w-full max-w-none overflow-y-auto rounded-t-[20px] bg-surface text-charcoal shadow-xl backdrop:bg-black/50 md:w-[calc(100%-2rem)] md:max-w-(--dialog-width) ${anchored ? "md:inset-[1.5rem_clamp(1rem,2.5vw,3rem)_auto_auto] md:rounded-xl md:backdrop:bg-black/40 md:backdrop:backdrop-blur-[2px]" : "md:inset-0 md:m-auto md:rounded-[20px]"} ${mobilePage ? "paysplit-app-dialog-page max-md:inset-0 max-md:h-dvh max-md:max-h-dvh max-md:rounded-none max-md:shadow-none" : ""} ${className}`}
    >
      <div
        className={`paysplit-dialog-heading relative px-4 pb-5 text-center sm:px-6 ${headerImageSrc ? "pt-16" : "pt-6"} ${anchored ? "md:pb-4 md:text-left" : ""} ${toolbar ? "max-md:flex max-md:min-h-[4.75rem] max-md:items-center max-md:gap-3 max-md:px-4 max-md:py-3 max-md:text-left" : mobilePage ? "max-md:pt-20 max-md:pb-7" : ""}`}
      >
        {headerImageSrc ? (
          <div className={`absolute inset-x-0 top-0 h-12 ${mobilePage ? "max-md:hidden" : ""}`}>
            <Image
              src={headerImageSrc}
              alt=""
              fill
              className="object-cover"
              sizes="(max-width: 767px) 100vw, 678px"
              unoptimized
            />
          </div>
        ) : null}
        {mobileAction ? (
          <div className="absolute top-4 right-4 left-[4.5rem] flex min-h-11 items-center justify-end text-sm md:hidden">
            {mobileAction}
          </div>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className={`absolute top-4 right-4 grid size-12 place-items-center rounded-sm hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600 ${toolbar ? "max-md:static max-md:shrink-0" : mobilePage ? "max-md:right-auto max-md:left-4" : ""}`}
        >
          {mobilePage ? (
            <Image
              src="/app-design/back.svg"
              alt=""
              width={44}
              height={44}
              className="md:hidden"
              unoptimized
            />
          ) : null}
          <Image
            src="/foundations/close.svg"
            alt=""
            width={24}
            height={24}
            className={mobilePage ? "max-md:hidden" : ""}
            unoptimized
          />
        </button>
        {icon ? (
          <div className={`mb-4 flex justify-center ${mobilePage && !mobileIcon ? "max-md:hidden" : ""}`}>
            {icon}
          </div>
        ) : null}
        <h2
          id={`${id}-title`}
          className={`px-11 text-xl leading-7 font-semibold ${anchored ? "md:pl-0 md:text-base" : ""} ${toolbar ? "max-md:min-w-0 max-md:px-0 max-md:break-words" : mobilePage ? "max-md:px-0 max-md:text-2xl" : ""}`}
        >
          {mobileTitle ? (
            <>
              <span className="md:hidden">{mobileTitle}</span>
              <span className="hidden md:inline">{title}</span>
            </>
          ) : (
            title
          )}
        </h2>
        {description || mobileDescription ? (
          <p id={`${id}-description`} className="mt-1 text-sm leading-5 text-field-hint">
            {mobileDescription ? (
              <>
                <span className="md:hidden">{mobileDescription}</span>
                <span className="hidden md:inline">{description}</span>
              </>
            ) : (
              description
            )}
          </p>
        ) : null}
      </div>
      <div className="px-4 pb-6 sm:px-6">{children}</div>
      {actions ? (
        <div
          className={`paysplit-dialog-actions flex flex-wrap gap-3 border-t border-border px-4 py-6 sm:px-6 ${anchored ? "md:justify-end md:py-3" : ""}`}
        >
          {actions}
        </div>
      ) : null}
    </dialog>
  );
}
