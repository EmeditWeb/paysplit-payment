"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useId, useRef } from "react";

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
};

export function Modal({ open, onClose, title, description, icon, actions, children, wide }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`fixed inset-x-0 bottom-0 m-0 max-h-[calc(100dvh-1rem)] w-full max-w-none overflow-y-auto rounded-t-[20px] bg-surface text-charcoal shadow-xl backdrop:bg-black/50 md:inset-0 md:m-auto md:w-[calc(100%-2rem)] md:rounded-[20px] ${wide ? "md:max-w-[678px]" : "md:max-w-[540px]"}`}
    >
      <div className="relative px-4 pt-6 pb-5 text-center sm:px-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute top-4 right-4 grid size-11 place-items-center rounded-sm hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600"
        >
          <Image src="/foundations/close.svg" alt="" width={24} height={24} unoptimized />
        </button>
        {icon ? <div className="mb-4 flex justify-center">{icon}</div> : null}
        <h2 id={`${id}-title`} className="px-11 text-xl leading-7 font-semibold">
          {title}
        </h2>
        {description ? (
          <p id={`${id}-description`} className="mt-1 text-sm leading-5 text-field-hint">
            {description}
          </p>
        ) : null}
      </div>
      <div className="px-4 pb-6 sm:px-6">{children}</div>
      {actions ? (
        <div className="flex flex-wrap gap-3 border-t border-border px-4 py-6 sm:px-6">{actions}</div>
      ) : null}
    </dialog>
  );
}
