import Image from "next/image";
import mark from "../assets/paysplit-mark.svg";

// Figma Navigation > Brand: 30px mark, 9px gap, "Paysplit" Inter Medium 16px charcoal.
export function Brand({ label = "Paysplit" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-[9px]">
      <Image src={mark} alt="" width={30} height={30} priority />
      <span className="text-base font-medium text-charcoal">{label}</span>
    </span>
  );
}
