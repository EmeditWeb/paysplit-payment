import Image from "next/image";
import mark from "../assets/paysplit-mark.svg";

// Figma Navigation > Brand: 30px mark, 9px gap, "Paysplit" Inter Medium 16px.
// tone "light" is the white wordmark on the dark landing page.
export function Brand({
  label = "Paysplit",
  tone = "dark",
  prominent = false,
}: {
  label?: string;
  tone?: "dark" | "light";
  prominent?: boolean;
}) {
  const size = prominent ? 36 : 30;
  return (
    <span className="paysplit-brand inline-flex items-center gap-[9px]">
      <Image src={mark} alt="" className="paysplit-mark shrink-0" width={size} height={size} priority />
      <span
        className={`paysplit-wordmark ${prominent ? "text-lg font-bold tracking-tight sm:text-xl" : "text-base font-medium"} ${tone === "light" ? "text-white" : "text-black"}`}
      >
        {label}
      </span>
    </span>
  );
}
