"use client";

import {
  Button,
  type CursorPage,
  DataTable,
  EmptyState,
  formatMoney,
  formatPercent,
  Modal,
  type Money,
  StatusBadge,
  type TableColumn,
} from "@paysplit/ui";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import type { SplitRule } from "./fixtures";
import { RuleForm, type RuleOptions } from "./forms";
import { MobileActionSuccess } from "./mobile-action-success";
import { ProductGuide } from "./product-guide";
import {
  ActionLink,
  Details,
  type FormContract,
  focus,
  formatDate,
  Panel,
  ScreenContent,
  ScreenForm,
  type ScreenState,
  Tabs,
  WebFrame,
} from "./shared";

const dateTime = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});

const filters = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "paused", label: "Paused" },
] as const;
export type RuleFilter = (typeof filters)[number]["key"];
export type RuleDialog = "create" | "detail" | "edit" | "delete";
const wholeMoney = (money: Money) => formatMoney(money).replace(/\.00$/, "");
const paths = {
  toggle: "M5 4h5v16H5zM14 4h5v16h-5z",
  play: "M7 4v16l13-8Z",
  edit: "m11 17 8-8-4-4-8 8-1 5 5-1Zm7-14 3 3M4 8v12h16v-5",
  delete: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5",
};

export type RulesProps = FormContract &
  ScreenState &
  RuleOptions & {
    splitRules: CursorPage<SplitRule>;
    salary: Money;
    allocated: Money;
    remaining: Money;
    basisPoints: number;
    filter: RuleFilter;
    dialog: RuleDialog | null;
    selected: SplitRule | null;
    onFilterChange: (filter: RuleFilter) => void;
    onOpen: (dialog: RuleDialog | null, rule?: SplitRule) => void;
    onEdit?: (id: string, values: Parameters<FormContract["onSubmit"]>[0]) => void;
    onDelete?: (id: string) => void;
    allocationRules?: readonly SplitRule[];
    onToggle: (id: string, active: boolean) => void;
    onLoadMore?: () => void;
    /** Shown above the figures when there is money the rules can still split. */
    banner?: ReactNode;
  };

const statusLabels = { draft: "Draft", active: "Active", paused: "Paused" };
const RuleStatus = ({ status }: Pick<SplitRule, "status">) => (
  <StatusBadge tone={status === "active" ? "success" : "neutral"}>{statusLabels[status]}</StatusBadge>
);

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
  onEdit,
  onDelete,
  allocationRules = splitRules.data,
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
  const [checked, setChecked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const totalWidth = Math.max(0, Math.min(10_000, basisPoints));
  let remainingWidth = totalWidth;
  const segmentColors = [
    "bg-primary-500",
    "bg-cyan-400",
    "bg-charcoal",
    "bg-primary-800",
    "bg-blue-800",
    "bg-primary-600",
  ];
  const segments = allocationRules
    .filter(({ status }) => status !== "paused")
    .map(({ id, allocation, destination }, index) => {
      const points =
        "basisPoints" in allocation
          ? allocation.basisPoints
          : salary.amountMinor > 0
            ? Math.round((allocation.money.amountMinor / salary.amountMinor) * 10_000)
            : 0;
      const width = Math.min(remainingWidth, Math.max(0, points));
      remainingWidth -= width;
      return { id, destination, width, color: segmentColors[index % segmentColors.length] };
    })
    .filter(({ width }) => width > 0);

  const visibleRules = query
    ? {
        ...splitRules,
        data: splitRules.data.filter(({ name, destination }) =>
          `${name} ${destination}`.toLowerCase().includes(query),
        ),
      }
    : splitRules;
  const columns: TableColumn<SplitRule>[] = [
    {
      key: "name",
      label: "Rule Name",
      primary: true,
      render: (rule) => (
        <button
          type="button"
          className={`min-h-11 text-left ${focus}`}
          onClick={() => onOpen("detail", rule)}
        >
          {rule.name}
          {rule.status === "active" ? null : (
            <span className="ml-1 text-xs text-field-hint">
              ({rule.status === "paused" ? "Paused" : "Draft"})
            </span>
          )}
        </button>
      ),
    },
    { key: "destination", label: "Destination", render: ({ destination }) => destination },
    {
      key: "method",
      label: "Method",
      render: ({ allocation }) =>
        "money" in allocation ? wholeMoney(allocation.money) : formatPercent(allocation.basisPoints),
    },
    {
      key: "createdAt",
      label: "Date Created",
      render: ({ createdAt }) => dateTime.format(new Date(createdAt)),
    },
    {
      key: "allocated",
      label: "Allocated This Month",
      render: ({ allocated }) => <strong>{wholeMoney(allocated)}</strong>,
    },
    {
      key: "action",
      label: "Action",
      render: (rule) => (
        <div className="flex flex-wrap justify-end">
          {(
            [
              // A draft turns on by itself when the member is verified.
              ...(rule.status === "draft"
                ? []
                : [
                    {
                      icon: "toggle" as const,
                      label: rule.status === "active" ? "Pause" : "Activate",
                      run: () => onToggle(rule.id, rule.status !== "active"),
                    },
                  ]),
              ...(onEdit ? [{ icon: "edit" as const, label: "Edit", run: () => onOpen("edit", rule) }] : []),
              ...(onDelete
                ? [{ icon: "delete" as const, label: "Delete", run: () => onOpen("delete", rule) }]
                : []),
            ] as const
          ).map(({ icon, label, run }) => (
            <button
              key={icon}
              type="button"
              // The first rule's Edit is where the guide shows how to change priority.
              data-guide-anchor={
                icon === "edit" && rule.id === splitRules.data[0]?.id ? "rule-priority" : undefined
              }
              title={`${label} rule`}
              aria-label={`${label} ${rule.name}`}
              disabled={submitting}
              className={`grid size-11 place-items-center rounded-lg hover:bg-gray-50 disabled:opacity-50 ${icon === "delete" ? "text-danger" : "text-field-hint"} ${focus}`}
              onClick={run}
            >
              <svg
                aria-hidden="true"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              >
                {/* A paused rule shows play, to turn it back on; an active one shows pause. */}
                <path d={icon === "toggle" && rule.status !== "active" ? paths.play : paths[icon]} />
              </svg>
            </button>
          ))}
        </div>
      ),
    },
  ];
  return (
    <WebFrame
      active="/split-rules"
      title="Split Rules"
      subtitle={
        <>
          <Link href="/dashboard" className="text-primary-700">
            Dashboard
          </Link>
          <span aria-hidden="true"> / </span>Split Rules
        </>
      }
      mobile={{ actions: null }}
      actions={
        <Button data-guide-anchor="add-rule" onClick={() => onOpen("create")}>
          <span aria-hidden="true">+</span> Add New Rule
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
        <ProductGuide name="split-rules" />
        {banner}
        <div className="grid gap-4 md:rounded-[30px] md:border md:border-border md:bg-surface md:p-4">
          <section
            data-guide-anchor="rule-allocation"
            aria-label="Salary allocation overview"
            className="hidden min-w-0 rounded-[20px] bg-linear-to-b from-primary-50 to-surface px-6 py-6 md:block lg:px-8"
          >
            <dl className="flex flex-wrap items-start gap-5">
              {[
                { label: "Monthly Salary Baseline", amount: salary, style: "text-3xl" },
                { label: "Total Allocated", amount: allocated, style: "text-lg" },
                { label: "Spend Account Remainder", amount: remaining, style: "text-lg text-success" },
              ].map(({ label, amount, style }) => (
                <div className="min-w-0 first:mr-auto" key={label}>
                  <dt className="text-xs text-field-hint">{label}</dt>
                  <dd className={`mt-1 font-semibold tabular-nums [overflow-wrap:anywhere] ${style}`}>
                    {wholeMoney(amount)}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-7 flex flex-wrap justify-between gap-2 text-sm">
              <p>
                Allocation Progress: <strong>{formatPercent(basisPoints)} of Salary</strong>
              </p>
              <p className="text-field-hint">{wholeMoney(remaining)} unallocated</p>
            </div>
            <progress
              className="sr-only"
              aria-label="Salary allocation progress"
              max={10000}
              value={totalWidth}
            />
            <div aria-hidden="true" className="mt-2 flex h-[26px] overflow-hidden rounded-lg bg-gray-100">
              {segments.map(({ id, width, color }) => (
                <span
                  key={id}
                  className={`${color} bg-[repeating-linear-gradient(135deg,transparent_0_5px,rgb(255_255_255_/_0.1)_5px_8px)]`}
                  style={{ width: `${width / 100}%` }}
                />
              ))}
              {remainingWidth > 0 ? (
                <span className="bg-primary-600" style={{ width: `${remainingWidth / 100}%` }} />
              ) : null}
            </div>
            {segments.length ? (
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-field-hint">
                {segments.map(({ id, destination, color }) => (
                  <li key={id}>
                    <span aria-hidden="true" className={`mr-1.5 inline-block size-2 rounded-full ${color}`} />
                    {destination}
                  </li>
                ))}
                {totalWidth < 10_000 ? (
                  <li>
                    <span
                      aria-hidden="true"
                      className="mr-1.5 inline-block size-2 rounded-full bg-gray-300"
                    />
                    Spend Balance
                  </li>
                ) : null}
              </ul>
            ) : null}
          </section>
          <Panel title="Allocation Progress" className="md:hidden">
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <p>{formatPercent(basisPoints)} of Salary</p>
            </div>
            <progress
              className="mt-2 h-4 w-full accent-primary-600"
              data-guide-anchor="rule-allocation"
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
            className="md:rounded-[24px] md:bg-gray-50 md:p-2 md:[&>div:first-child]:px-3"
            actions={
              <>
                <label className="hidden md:block">
                  <span className="sr-only">Search salary rules</span>
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.currentTarget.value)}
                    placeholder="Search"
                    className={`min-h-11 max-w-40 rounded-lg border border-border bg-surface px-3 text-sm ${focus}`}
                  />
                </label>
                <Tabs
                  items={filters}
                  value={filter}
                  onChange={onFilterChange}
                  label="Rule status"
                  guideAnchor="rule-status"
                />
                <Button
                  size="sm"
                  className="md:hidden"
                  data-guide-anchor="add-rule"
                  onClick={() => onOpen("create")}
                >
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
                        data-guide-anchor="rule-priority"
                        onClick={() => onOpen("detail", rule)}
                        className="flex min-h-[64px] w-full items-center justify-between gap-2 rounded-sm px-1 py-2 text-left focus-visible:outline-2 focus-visible:outline-primary-600"
                      >
                        <div className="min-w-0">
                          <p className="break-words font-semibold">{rule.name}</p>
                          <p className="text-sm text-gray-700">{rule.destination}</p>
                        </div>
                        <RuleStatus status={rule.status} />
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
            <div className="hidden md:block md:[&_table]:overflow-hidden md:[&_table]:rounded-[20px] md:[&_table]:bg-surface lg:[&_th:nth-child(2)]:w-[22%] lg:[&_th:nth-child(3)]:w-[23%] lg:[&_th:last-child]:w-[148px]">
              <DataTable
                label="All salary rules"
                columns={columns}
                rows={visibleRules}
                selectedIds={checked}
                onSelectionChange={setChecked}
                {...(onLoadMore ? { onLoadMore } : {})}
                emptyState={
                  <EmptyState
                    title={query ? "No matching rules" : "No split rules yet"}
                    action={<Button onClick={() => onOpen("create")}>Add New Rule</Button>}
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
          className="paysplit-rule-sheet md:backdrop:backdrop-blur-[2px]"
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
          open={dialog === "edit" && selected !== null}
          onClose={() => onOpen(null)}
          title="Edit Split Rule"
          width={540}
        >
          {selected && onEdit ? (
            <ScreenForm
              key={selected.id}
              fields={[
                { name: "name", label: "Rule name", initial: selected.name },
                {
                  name: "priority",
                  label: "Priority",
                  format: "integer",
                  initial: String(selected.priority),
                  options: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
                },
                "money" in selected.allocation
                  ? {
                      name: "money",
                      label: "Fixed amount (₦)",
                      format: "money",
                      initial: String(selected.allocation.money.amountMinor / 100),
                    }
                  : {
                      name: "basisPoints",
                      label: "Percentage (%)",
                      format: "basisPoints",
                      initial: String(selected.allocation.basisPoints / 100),
                    },
              ]}
              label="Save changes"
              submitting={submitting}
              {...(errors ? { errors } : {})}
              onSubmit={(values) => onEdit(selected.id, values)}
            />
          ) : null}
        </Modal>
        <Modal
          open={dialog === "delete" && selected !== null}
          onClose={() => onOpen(null)}
          title="Delete split rule?"
          width={440}
          actions={
            selected && onDelete ? (
              <>
                <Button variant="outline" onClick={() => onOpen(null)}>
                  Cancel
                </Button>
                <Button disabled={submitting} onClick={() => onDelete(selected.id)}>
                  Delete rule
                </Button>
              </>
            ) : null
          }
        >
          <p className="text-sm text-field-hint">
            Future salary payments will no longer use {selected?.name}.
          </p>
        </Modal>
        <Modal
          open={dialog === "detail" && selected !== null}
          onClose={() => onOpen(null)}
          title={selected?.name ?? "Split rule"}
          mobilePage
          mobileToolbar
          mobileTitle="Details"
          actions={
            selected?.status === "draft" ? (
              <ActionLink href="/kyc">Verify identity</ActionLink>
            ) : selected ? (
              <>
                {onEdit ? (
                  <Button variant="outline" onClick={() => onOpen("edit", selected)}>
                    Edit rule
                  </Button>
                ) : null}
                <Button onClick={() => onToggle(selected.id, selected.status === "paused")}>
                  {selected.status === "active" ? "Pause rule" : "Activate rule"}
                </Button>
              </>
            ) : null
          }
        >
          {selected?.status === "draft" ? (
            <p className="mb-3 rounded-xl bg-primary-50 px-3 py-2 text-sm">
              This rule is a draft. It turns on when your identity is verified.
            </p>
          ) : null}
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
