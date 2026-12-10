"use client";

import {
  Button,
  type CursorPage,
  DataTable,
  EmptyState,
  formatMoney,
  formatPercent,
  MetricCard,
  Modal,
  type Money,
  StatusBadge,
  type TableColumn,
} from "@paysplit/ui";
import type { ReactNode } from "react";
import type { SplitRule } from "./fixtures";
import { RuleForm, type RuleOptions } from "./forms";
import { MobileActionSuccess } from "./mobile-action-success";
import {
  Details,
  type FormContract,
  formatDate,
  Panel,
  ScreenContent,
  type ScreenState,
  Tabs,
  useGate,
  WebFrame,
} from "./shared";

const filters = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "paused", label: "Paused" },
] as const;
export type RuleFilter = (typeof filters)[number]["key"];
export type RulesProps = FormContract &
  ScreenState &
  RuleOptions & {
    splitRules: CursorPage<SplitRule>;
    salary: Money;
    allocated: Money;
    remaining: Money;
    basisPoints: number;
    filter: RuleFilter;
    dialog: "create" | "detail" | null;
    selected: SplitRule | null;
    onFilterChange: (filter: RuleFilter) => void;
    onOpen: (dialog: "create" | "detail" | null, rule?: SplitRule) => void;
    onToggle: (id: string, active: boolean) => void;
    onLoadMore?: () => void;
    /** Shown above the figures when there is money the rules can still split. */
    banner?: ReactNode;
  };

export function RulesScreen({
  splitRules,
  salary,
  allocated,
  remaining,
  basisPoints,
  filter,
  dialog,
  selected,
  onFilterChange,
  onOpen,
  onToggle,
  onLoadMore,
  onSubmit,
  submitting,
  errors,
  wallets,
  beneficiaries,
  destination,
  banner,
  ...state
}: RulesProps) {
  const gate = useGate();
  const columns: TableColumn<SplitRule>[] = [
    {
      key: "name",
      label: "Rule Name",
      primary: true,
      render: ({ name, status }) => (
        <div className="grid gap-1">
          <span>{name}</span>
          <StatusBadge tone={status === "active" ? "success" : "neutral"}>
            {status === "active" ? "Active" : "Paused"}
          </StatusBadge>
        </div>
      ),
    },
    { key: "destination", label: "Destination", render: ({ destination }) => destination },
    {
      key: "method",
      label: "Method",
      render: ({ allocation }) =>
        "money" in allocation ? formatMoney(allocation.money) : formatPercent(allocation.basisPoints),
    },
    { key: "allocated", label: "Allocated This Month", render: ({ allocated }) => formatMoney(allocated) },
    {
      key: "action",
      label: "Action",
      render: (rule) => (
        <Button variant="text" className="min-h-11 min-w-11" onClick={() => onOpen("detail", rule)}>
          View
        </Button>
      ),
    },
    { key: "createdAt", label: "Date Created", render: ({ createdAt }) => formatDate(createdAt) },
  ];
  return (
    <WebFrame
      active="/split-rules"
      title="Split Rules"
      mobile={{ actions: null }}
      actions={
        <Button onClick={() => onOpen("create")} {...gate}>
          Add New Rule
        </Button>
      }
    >
      <ScreenContent
        {...state}
        mobileSuccess={
          <MobileActionSuccess
            title="Split Rule Created"
            description="Your salary split rule has been saved."
          />
        }
      >
        <div className="grid gap-4">
          {banner}
          <div className="hidden gap-4 md:grid md:grid-cols-3">
            <MetricCard label="Monthly Salary Baseline" money={salary} />
            <MetricCard label="Total Allocated" money={allocated} />
            <MetricCard label="Spend Account Remainder" money={remaining} />
          </div>
          <Panel title="Allocation Progress">
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <p>{formatPercent(basisPoints)} of Salary</p>
              <p className="hidden md:block">{formatMoney(remaining)} unallocated</p>
            </div>
            <progress
              className="mt-2 h-4 w-full accent-primary-600"
              aria-label="Allocation progress"
              max={10000}
              value={Math.max(0, Math.min(10000, basisPoints))}
            />
            {splitRules.data.length ? (
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-700 md:hidden">
                {[...new Set(splitRules.data.map(({ destination }) => destination))]
                  .slice(0, 5)
                  .map((destination) => (
                    <li className="min-w-0 [overflow-wrap:anywhere]" key={destination}>
                      <span
                        aria-hidden="true"
                        className="mr-1.5 inline-block size-2 rounded-full bg-primary-500"
                      />
                      {destination}
                    </li>
                  ))}
              </ul>
            ) : null}
            <dl className="mt-4 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 rounded-xl bg-primary-50 p-3 text-sm md:hidden">
              {[
                { label: "Monthly Salary Baseline", amount: salary },
                { label: "Spend Account Remainder", amount: remaining },
                { label: "Total Allocated", amount: allocated },
                { label: "Total Unallocated", amount: remaining },
              ].map(({ label, amount }) => (
                <div className="min-w-0" key={label}>
                  <dt className="text-xs text-gray-700">{label}</dt>
                  <dd className="mt-1 font-semibold tabular-nums [overflow-wrap:anywhere]">
                    {formatMoney(amount)}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel
            title="All Salary Rules"
            actions={
              <>
                <Tabs items={filters} value={filter} onChange={onFilterChange} label="Rule status" />
                <Button size="sm" className="md:hidden" onClick={() => onOpen("create")} {...gate}>
                  Add New Rule
                </Button>
              </>
            }
          >
            <div className="md:hidden">
              {splitRules.data.length ? (
                <ul className="divide-y divide-border">
                  {splitRules.data.map((rule) => (
                    <li key={rule.id}>
                      <button
                        type="button"
                        onClick={() => onOpen("detail", rule)}
                        className="flex min-h-[64px] w-full items-center justify-between gap-2 rounded-sm px-1 py-2 text-left focus-visible:outline-2 focus-visible:outline-primary-600"
                      >
                        <div className="min-w-0">
                          <p className="break-words font-semibold">{rule.name}</p>
                          <p className="text-sm text-gray-700">{rule.destination}</p>
                        </div>
                        <StatusBadge tone={rule.status === "active" ? "success" : "neutral"}>
                          {rule.status === "active" ? "Active" : "Paused"}
                        </StatusBadge>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState illustration={null} title="No split rules yet" />
              )}
              {splitRules.nextCursor && onLoadMore ? (
                <Button size="sm" variant="outline" onClick={onLoadMore}>
                  Load more
                </Button>
              ) : null}
            </div>
            <div className="hidden md:block">
              <DataTable
                label="All salary rules"
                columns={columns}
                rows={splitRules}
                {...(onLoadMore ? { onLoadMore } : {})}
                emptyState={
                  <EmptyState
                    title="No split rules yet"
                    action={
                      <Button onClick={() => onOpen("create")} {...gate}>
                        Add New Rule
                      </Button>
                    }
                  />
                }
              />
            </div>
          </Panel>
        </div>
        <Modal
          open={dialog === "create"}
          onClose={() => onOpen(null)}
          wide
          headerImageSrc="/screens/modal-header.jpg"
          title="Create Split Rule"
          description="Configure automatic distribution of eligible incoming funds."
        >
          <RuleForm
            wallets={wallets}
            beneficiaries={beneficiaries}
            destination={destination}
            onSubmit={onSubmit}
            submitting={submitting}
            {...(errors ? { errors } : {})}
          />
        </Modal>
        <Modal
          open={dialog === "detail" && selected !== null}
          onClose={() => onOpen(null)}
          title={selected?.name ?? "Split rule"}
          mobilePage
          mobileToolbar
          mobileTitle="Details"
          actions={
            selected ? (
              <Button onClick={() => onToggle(selected.id, selected.status === "paused")}>
                {selected.status === "active" ? "Pause rule" : "Activate rule"}
              </Button>
            ) : null
          }
        >
          {selected ? (
            <Details
              items={[
                { label: "Destination", value: selected.destination },
                { label: "Priority", value: selected.priority },
                { label: "Created", value: formatDate(selected.createdAt) },
                { label: "Condition", value: selected.condition },
                { label: "Execution mode", value: selected.mode },
              ]}
            />
          ) : null}
        </Modal>
      </ScreenContent>
    </WebFrame>
  );
}
