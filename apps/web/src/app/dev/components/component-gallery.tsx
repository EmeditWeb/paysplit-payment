"use client";

import {
  Brand,
  Button,
  Card,
  Checkbox,
  DataTable,
  EmptyState,
  formatMoney,
  Input,
  KycStepper,
  MetricCard,
  MobileNavigation,
  Modal,
  type NavigationSection,
  NotificationCard,
  Select,
  SetupStepper,
  Skeleton,
  StatusBadge,
  type StatusTone,
  Toast,
  TopNavigation,
} from "@paysplit/ui";
import { type ReactNode, useState } from "react";
import { ThemeToggle } from "@/screens/theme-toggle";
import { columns, statuses, transactions } from "./fixtures";

const navigation: NavigationSection[] = ["dashboard", "transactions", "destinations", "splitRules"];
const navigationLabels = {
  dashboard: "Dashboard",
  transactions: "Transactions",
  destinations: "Destinations",
  splitRules: "Split Rules",
};
const profile = {
  name: "Paul",
  avatarSrc: "/foundations/avatar.jpg",
  mobileAvatarSrc: "/foundations/mobile-avatar.png",
};
const wallets = [
  { value: "rent", label: "Rent & Housing" },
  { value: "savings", label: "Savings" },
];
const emptyRows = { data: [], nextCursor: null };
const amount = { amountMinor: 4750000, currency: "NGN" } as const;

function Example({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-sm font-medium text-gray-700">{label}</h3>
      {children}
    </div>
  );
}

export function ComponentGallery() {
  const [active, setActive] = useState<NavigationSection>("dashboard");
  const [collapsed, setCollapsed] = useState(true);
  const [modal, setModal] = useState<"default" | "wide" | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [openToasts, setOpenToasts] = useState<StatusTone[]>(statuses.map(({ tone }) => tone));
  const [feedback, setFeedback] = useState("");

  return (
    <main className="mx-auto max-w-[1440px] space-y-7 px-4 py-8 md:px-8">
      <div>
        <ThemeToggle className="float-right ml-4" />
        <h1 className="text-3xl font-semibold">PaySplit component gallery</h1>
        <p className="mt-2 text-sm text-gray-700">
          Shared UI with local fixtures for comparison against the Style Guide.
        </p>
      </div>

      <Card title="Navigation">
        <div className="mb-4 flex flex-wrap gap-2">
          {navigation.map((section) => (
            <Button
              key={section}
              variant={active === section ? "primary" : "outline"}
              size="sm"
              aria-pressed={active === section}
              onClick={() => setActive(section)}
            >
              {navigationLabels[section]}
            </Button>
          ))}
        </div>
        <div className="overflow-hidden rounded-sm border border-border">
          <TopNavigation
            active={active}
            profile={profile}
            createdAt="2025-12-25T11:00:00Z"
            onSearch={() => setFeedback("Search selected.")}
            onNotifications={() => setFeedback("Notifications selected.")}
            onProfile={() => setFeedback("Profile selected.")}
          />
        </div>
        <div className="-mx-5 mt-4">
          <MobileNavigation active={active} fixed={false} />
        </div>
        <p role="status" className="mt-2 text-sm text-gray-700">
          {feedback}
        </p>
      </Card>

      <Card title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button size="sm">Small primary</Button>
          <Button disabled>Inactive</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="text" className="min-h-11">
            Text link
          </Button>
        </div>
      </Card>

      <Card title="Inputs and selects">
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Email" name="email" type="email" placeholder="Enter your email" required />
          <Input
            label="Password"
            name="password"
            type="password"
            defaultValue="PaySplit"
            hint="Use at least eight characters."
          />
          <Input
            label="Invalid email"
            name="invalidEmail"
            defaultValue="paul@"
            error="Enter a valid email address."
          />
          <Input label="Disabled email" name="disabledEmail" defaultValue="paul@example.com" disabled />
          <Select label="Select Wallet" name="walletId" options={wallets} placeholder="Choose a wallet" />
          <Select
            label="Selected wallet"
            name="selectedWalletId"
            options={wallets}
            defaultValue="rent"
            hint="This wallet receives the split."
          />
          <Select
            label="Wallet required"
            name="requiredWalletId"
            options={wallets}
            placeholder="Choose a wallet"
            error="Select a wallet to continue."
            required
          />
          <Select
            label="Disabled wallet"
            name="disabledWalletId"
            options={wallets}
            defaultValue="savings"
            disabled
          />
        </div>
      </Card>

      <Card title="Checkboxes">
        <div className="grid gap-2 sm:grid-cols-2">
          <Checkbox label="Remember for 30 days" />
          <Checkbox label="Get email notifications" defaultChecked />
          <Checkbox label="Some destinations selected" indeterminate />
          <Checkbox label="Disabled checkbox" disabled />
          <Checkbox label="Disabled checked checkbox" disabled defaultChecked />
          <Checkbox label="Accept the terms" error="You must accept the terms to continue." />
        </div>
      </Card>

      <Card title="Modals">
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setModal("default")}>Open standard modal</Button>
          <Button variant="outline" onClick={() => setModal("wide")}>
            Open wide modal
          </Button>
        </div>
        <Modal
          open={modal === "default"}
          onClose={() => setModal(null)}
          title="Welcome back!"
          description="Please enter your details, to log in to your account."
          icon={<Brand label="" />}
          actions={
            <Button className="w-full" onClick={() => setModal(null)}>
              Confirm
            </Button>
          }
        >
          <div className="grid gap-4">
            <Input label="Email" type="email" placeholder="Enter your email" />
            <Input label="Password" type="password" placeholder="Enter your password" />
            <Checkbox label="Remember for 30 days" />
          </div>
        </Modal>
        <Modal
          open={modal === "wide"}
          onClose={() => setModal(null)}
          title="Review split rule"
          description="Check the destination before activating the rule."
          actions={
            <>
              <Button variant="outline" onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button onClick={() => setModal(null)}>Activate split rule</Button>
            </>
          }
          wide
        >
          <Select label="Select Wallet" options={wallets} defaultValue="rent" />
        </Modal>
      </Card>

      <Card title="Cards">
        <div className="grid gap-4 lg:grid-cols-3">
          <MetricCard label="Salary Account Balance" money={{ amountMinor: 85000000, currency: "NGN" }} />
          <MetricCard
            label="Split Allocation"
            money={amount}
            detail="6 split rules running"
            basisPoints={2500}
            onView={() => setFeedback("Split allocation selected.")}
          />
          <MetricCard
            label="Total wallet balance"
            money={{ amountMinor: 0, currency: "NGN" }}
            detail="No funds yet"
          />
          <NotificationCard onView={() => setFeedback("Notification selected.")}>
            Split {formatMoney(amount)} to Emergency Fund.
          </NotificationCard>
          <NotificationCard stacked onView={() => setFeedback("Notification selected.")}>
            Your salary split has completed.
          </NotificationCard>
        </div>
      </Card>

      <Card title="Progress steppers">
        <div className="grid gap-4">
          <Example label="KYC progress">
            <KycStepper currentStep={1} collapsed={collapsed} onCollapsedChange={setCollapsed} />
          </Example>
          <Example label="Setup progress">
            <SetupStepper currentStep={2} />
          </Example>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {([0, 1, 2, 3] as const).map((currentStep) => (
              <Example
                key={currentStep}
                label={
                  ["Profile Basics", "Identity Verification", "Biometric Liveness", "KYC complete"][
                    currentStep
                  ] ?? ""
                }
              >
                <KycStepper currentStep={currentStep} layout="compact" />
              </Example>
            ))}
            {([0, 1, 2, 3, 4] as const).map((currentStep) => (
              <Example
                key={currentStep}
                label={["Income", "Wallets", "Recipients", "Rule", "Setup complete"][currentStep] ?? ""}
              >
                <SetupStepper currentStep={currentStep} layout="compact" />
              </Example>
            ))}
            <Example label="Collapsed setup">
              <SetupStepper currentStep={0} collapsed layout="compact" />
            </Example>
          </div>
        </div>
      </Card>

      <Card title="Tables">
        <DataTable
          label="Transactions"
          columns={columns}
          rows={{
            data: showAll ? transactions : transactions.slice(0, 2),
            nextCursor: showAll ? null : (transactions[1]?.id ?? null),
          }}
          onLoadMore={() => setShowAll(true)}
          selectedIds={selection}
          onSelectionChange={setSelection}
        />
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          <Example label="Loading">
            <DataTable label="Transactions" columns={columns} rows={emptyRows} status="loading" />
          </Example>
          <Example label="Empty">
            <DataTable
              label="Transactions"
              columns={columns}
              rows={emptyRows}
              status="empty"
              emptyState={<EmptyState title="No Transaction Yet" />}
            />
          </Example>
          <Example label="Error">
            <DataTable
              label="Transactions"
              columns={columns}
              rows={emptyRows}
              status="error"
              error={{
                message: "Unable to load transactions.",
                onRetry: () => setFeedback("Retry selected."),
              }}
            />
          </Example>
        </div>
      </Card>

      <Card title="Status badges and toasts">
        <div className="mb-4 flex flex-wrap gap-2">
          {statuses.map(({ tone, title }) => (
            <StatusBadge key={tone} tone={tone}>
              {title}
            </StatusBadge>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {statuses.map(({ tone, title, description }) => (
            <Toast
              key={tone}
              tone={tone}
              title={title}
              description={description}
              open={openToasts.includes(tone)}
              durationMs={0}
              onDismiss={() => setOpenToasts(openToasts.filter((item) => item !== tone))}
            />
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => setOpenToasts(statuses.map(({ tone }) => tone))}
        >
          Reset toasts
        </Button>
      </Card>

      <Card title="Empty states and skeletons">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <EmptyState title="No Transaction Yet" />
          <EmptyState
            title="No Saved Beneficiary Yet"
            illustration="beneficiaries"
            action={<Button size="sm">Add beneficiary</Button>}
          />
          <div
            role="status"
            aria-label="Loading balance"
            className="grid content-center gap-3 rounded-sm bg-gray-50 p-5"
          >
            <Skeleton className="w-28" />
            <Skeleton className="h-8 w-2/3 bg-gray-150" />
            <Skeleton className="w-24" />
          </div>
        </div>
      </Card>
    </main>
  );
}
