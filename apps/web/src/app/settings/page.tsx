import { SettingsPreview } from "@/screens/previews";
import { pick, type Query, status } from "@/screens/route-values";
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <SettingsPreview
      status={status(query)}
      initial={pick(query, "tab", ["profile", "security", "notifications", "devices", "salary"], "profile")}
    />
  );
}
