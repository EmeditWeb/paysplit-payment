import Image from "next/image";

/** The bell, with how many notifications are waiting. The list holds the newest 50, so the number stops at 9+. */
export function NotificationBell({
  unread,
  icon,
  size,
  className,
  onClick,
}: {
  unread: number;
  icon: string;
  size: number;
  className: string;
  onClick: () => void;
}) {
  const count = unread > 9 ? "9+" : String(unread);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative ${className}`}
      aria-label={unread ? `Notifications, ${count} unread` : "Notifications"}
    >
      <Image src={icon} alt="" width={size} height={size} unoptimized />
      {unread ? (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-xs leading-none font-semibold text-on-primary tabular-nums"
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}
