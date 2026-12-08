import Image from "next/image";
import mark from "../assets/paysplit-mark.svg";

// Figma Navigation > Brand: 30px mark, 9px gap, "Paysplit" Inter Medium 16px.
// tone "light" is the white wordmark on the dark landing page.
export function Brand({ label = "Paysplit", tone = "dark" }: { label?: string; tone?: "dark" | "light" }) {
  return (
    <span className="inline-flex items-center gap-[9px]">
      <Image src={mark} alt="" width={30} height={30} priority />
      <span className={`text-base font-medium ${tone === "light" ? "text-white" : "text-black"}`}>
        {label}
      </span>
    </span>
  );
}
