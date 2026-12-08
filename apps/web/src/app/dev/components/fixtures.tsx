import { formatMoney, type Money, StatusBadge, type StatusTone, type TableColumn } from "@paysplit/ui";

export type Transaction = {
  id: string;
  reference: string;
  destination: string;
  category: string;
  createdAt: string;
  status: StatusTone;
  statusLabel: string;
  money: Money;
};

const date = new Intl.DateTimeFormat("en-NG", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

export const columns: TableColumn<Transaction>[] = [
  { key: "reference", label: "Reference", render: ({ reference }) => reference },
  { key: "destination", label: "Destination", primary: true, render: ({ destination }) => destination },
  {
    key: "category",
    label: "Category",
    render: ({ category }) => <StatusBadge tone="neutral">{category}</StatusBadge>,
  },
  {
    key: "createdAt",
    label: "Date",
    render: ({ createdAt }) => <time dateTime={createdAt}>{date.format(new Date(createdAt))}</time>,
  },
  {
    key: "status",
    label: "Status",
    render: ({ status, statusLabel }) => <StatusBadge tone={status}>{statusLabel}</StatusBadge>,
  },
  { key: "amount", label: "Amount", render: ({ money }) => formatMoney(money) },
];

export const transactions: Transaction[] = [
  {
    id: "fe45b78c-b425-4be7-8753-37047874c16c",
    reference: "PAY-20251121-9901",
    destination: "Dec Trip Fund Wallet",
    category: "Savings",
    createdAt: "2025-11-21T11:00:00Z",
    status: "success",
    statusLabel: "Success",
    money: { amountMinor: -4750000, currency: "NGN" },
  },
  {
    id: "0ad46044-f5a7-45c1-9654-4bcbeb464e5d",
    reference: "PAY-20251122-9902",
    destination: "Emergency Fund",
    category: "Savings",
    createdAt: "2025-11-22T10:00:00Z",
    status: "pending",
    statusLabel: "Pending",
    money: { amountMinor: 15000000, currency: "NGN" },
  },
  {
    id: "78de67d5-0848-491b-9851-e255f0df2c43",
    reference: "PAY-20251129-9903",
    destination: "Family support",
    category: "Transfer",
    createdAt: "2025-11-29T11:00:00Z",
    status: "danger",
    statusLabel: "Failed",
    money: { amountMinor: -2500000, currency: "NGN" },
  },
];

export const statuses = [
  { tone: "success", title: "Success", description: "Your split rule is active." },
  { tone: "danger", title: "Failed", description: "We couldn’t complete this transfer. You can try again." },
  { tone: "pending", title: "Pending", description: "We’re waiting for confirmation from the bank." },
  { tone: "neutral", title: "Inactive", description: "Your split rule was paused." },
  { tone: "info", title: "Info", description: "Your salary account details are ready to view." },
] satisfies { tone: StatusTone; title: string; description: string }[];
