import Image from "next/image";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

/**
 * A person's profile photo, or their initials when they haven't uploaded one.
 * Photos are already 512px WebP from the API and cached by the CDN, so Next's optimizer is skipped.
 */
export function Avatar({
  src,
  name,
  size,
  className = "",
}: {
  src?: string | null | undefined;
  name: string;
  size: number;
  className?: string;
}) {
  if (src)
    return (
      <Image
        src={src}
        alt=""
        width={size}
        height={size}
        className={`rounded-full object-cover ${className}`}
        unoptimized
      />
    );
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)) }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-primary-100 font-semibold text-primary-700 ${className}`}
    >
      {initials(name)}
    </span>
  );
}
