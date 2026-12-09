import { MetricCard } from "@paysplit/ui";
import { MobilePager } from "./mobile-app-frame";
import type { DashboardData } from "./overview";
import { formatDate, Panel } from "./shared";

export function DashboardMetrics({ data, onProfile }: { data: DashboardData; onProfile: () => void }) {
  const balance = (
    <MetricCard
      label="Salary Account Balance"
      money={data.balance}
      detail={
        data.salaryAccount.status === "pending"
          ? "Account pending"
          : `••••${data.salaryAccount.accountNumber.slice(-4)} ${data.salaryAccount.name}`
      }
      onView={onProfile}
    />
  );
  const allocation = (
    <MetricCard
      label="Split Allocation"
      money={data.allocated}
      detail="Allocation Rate"
      basisPoints={data.parts
        .filter((part) => part.tone !== "gray")
        .reduce((total, part) => total + part.basisPoints, 0)}
    />
  );
  const wallets = (
    <MetricCard
      label="Total in Wallets"
      money={data.walletBalance}
      detail={`${data.wallets.data.length} active wallets`}
    />
  );
  const next = (
    <Panel title="Expected Next Split Run">
      <p className="text-xl font-semibold">
        {data.nextSplitAt ? formatDate(data.nextSplitAt) : "Awaiting salary"}
      </p>
      <p className="mt-1 text-sm text-gray-700">Fund status</p>
    </Panel>
  );
  return (
    <div className="min-w-0 max-md:-mt-9">
      <MobilePager
        label="Salary summary"
        slides={[
          { key: "balance", label: "salary account balance", content: balance },
          { key: "wallets", label: "wallet balance", content: wallets },
          { key: "allocation", label: "split allocation", content: allocation },
          { key: "next", label: "next split", content: next },
        ]}
      />
      <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,1fr)]">
        {balance}
        {allocation}
        {wallets}
        {next}
      </div>
    </div>
  );
}
