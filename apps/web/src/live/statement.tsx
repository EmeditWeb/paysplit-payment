"use client";

import { useAuth } from "@clerk/nextjs";
import { type StatementPeriod, statementDays, statementPeriods } from "@paysplit/domain";
import { Button, Modal, Select } from "@paysplit/ui";
import { type ReactNode, useState } from "react";
import type { Transaction } from "@/screens/fixtures";
import { saveFile } from "./api";
import { exportAll } from "./money-actions";
import { useNotice } from "./notice";
import { moneyApi } from "./split-api";
import { toTransaction } from "./split-data";

/** A name starting with = + - or @ would run as a formula when the file is opened in a spreadsheet. */
const asText = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

function toCsv(rows: readonly Transaction[]) {
  const cells = [
    ["Reference", "Destination", "Category", "Date", "Status", "Amount minor", "Currency"],
    ...rows.map((row) => [
      row.reference,
      asText(row.destination),
      row.category,
      row.createdAt,
      row.status,
      String(row.money.amountMinor),
      row.money.currency,
    ]),
  ];
  const csv = cells
    .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  return new Blob([csv], { type: "text/csv;charset=utf-8" });
}

/** The export window, and a function that opens it. */
export function useStatement(): [dialog: ReactNode, open: () => void] {
  const { getToken } = useAuth();
  const [notice, show] = useNotice();
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<StatementPeriod>("This month");
  const [busy, setBusy] = useState<"pdf" | "csv" | null>(null);

  async function save(kind: "pdf" | "csv") {
    setBusy(kind);
    try {
      const { from, to } = statementDays(period, new Date());
      if (kind === "pdf") await moneyApi.statement(await getToken(), from, to);
      else {
        const page = async (cursor?: string) => {
          const query = new URLSearchParams({ from, to, ...(cursor ? { cursor } : {}) });
          const found = await moneyApi.transactions(await getToken(), query);
          return { data: found.data.map(toTransaction), nextCursor: found.nextCursor };
        };
        saveFile(toCsv(await exportAll(await page(), page)), `paysplit-statement-${from}-to-${to}.csv`);
      }
      setOpen(false);
      show({ tone: "success", title: "Statement downloaded" });
    } catch (error) {
      show({ tone: "danger", title: error instanceof Error ? error.message : "Something went wrong." });
    } finally {
      setBusy(null);
    }
  }

  return [
    <div key="statement">
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Export statement"
        description="PDF is best for reading and printing. CSV opens in a spreadsheet."
        width={440}
        className="max-md:top-auto"
        actions={
          <>
            <Button variant="outline" disabled={busy !== null} onClick={() => void save("csv")}>
              {busy === "csv" ? "Preparing…" : "Download CSV"}
            </Button>
            <Button disabled={busy !== null} onClick={() => void save("pdf")}>
              {busy === "pdf" ? "Preparing…" : "Download PDF"}
            </Button>
          </>
        }
      >
        <Select
          label="Period"
          value={period}
          onChange={(event) => setPeriod(event.currentTarget.value as StatementPeriod)}
          options={statementPeriods.map((value) => ({ value, label: value }))}
        />
      </Modal>
      {notice}
    </div>,
    () => setOpen(true),
  ];
}
