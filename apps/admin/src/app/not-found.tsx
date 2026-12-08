import { buttonClass, StatusPage } from "@paysplit/ui";
import Link from "next/link";

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="This page doesn't exist"
      message="The link may be old, or the page may have moved. Your money and settings are not affected."
      actions={
        <Link href="/" className={buttonClass()}>
          Go to the admin home
        </Link>
      }
    />
  );
}
