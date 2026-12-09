import type { Metadata } from "next";
import { requireStaff } from "@/auth/staff";
import { LiveSettings } from "@/live/views";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your PaySplit administrator profile and security.",
};

export default async function Page() {
  const { user } = await requireStaff();
  return (
    <LiveSettings
      name={[user.firstName, user.lastName].filter(Boolean).join(" ")}
      email={user.primaryEmailAddress?.emailAddress ?? ""}
      createdAt={new Date(user.createdAt).toISOString()}
      phoneNumber={user.primaryPhoneNumber?.phoneNumber ?? ""}
    />
  );
}
