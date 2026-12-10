import PDFDocument from "pdfkit";
import type { TransactionRow } from "../services.js";
import { regular, semibold } from "./inter.js";

type Movement = TransactionRow & { reference: string; reason: string | null };
export type Owner = {
  name: string;
  accountId: string;
  account: { accountNumber: string; bankName: string } | null;
  /** Printed on every page, so a test document can never pass for a real one. */
  testMode: boolean;
};

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
const show = (kobo: bigint) => naira.format(Number(kobo) / 100);
const zone = { timeZone: "Africa/Lagos" } as const;
const day = new Intl.DateTimeFormat("en-NG", { ...zone, day: "numeric", month: "short", year: "numeric" });
const time = new Intl.DateTimeFormat("en-NG", { ...zone, hour: "numeric", minute: "2-digit" });
const when = (date: Date) => `${day.format(date)}, ${time.format(date)}`;
const statusText = { successful: "Successful", pending: "Pending", failed: "Failed" } as const;
const ink = { text: "#151d2b", muted: "#5d6879", line: "#dfe4ea", brand: "#1b74c5", tint: "#f2f7fc" };
const margin = 48;

type Doc = InstanceType<typeof PDFDocument>;

/** Opens a page with our header, lets `draw` fill it, then numbers the pages. */
function render(title: string, owner: Owner, draw: (doc: Doc) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: margin, left: margin, right: margin, bottom: 64 },
      bufferPages: true,
      // Never the built-in fonts: they have no naira sign.
      font: "",
      info: { Title: `PaySplit ${title.toLowerCase()}`, Author: "PaySplit" },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.registerFont("regular", regular).registerFont("semibold", semibold);

    doc.font("semibold").fontSize(18).fillColor(ink.brand).text("PaySplit", margin, margin);
    doc.font("semibold").fontSize(12).fillColor(ink.text);
    doc.text(title, margin, margin + 5, { width: width(doc), align: "right" });
    doc.y = margin + 36;
    draw(doc);

    const { start, count } = doc.bufferedPageRange();
    for (let page = start; page < start + count; page++) {
      doc.switchToPage(page);
      // Writing inside the bottom margin would otherwise start a new page.
      doc.page.margins.bottom = 0;
      const y = doc.page.height - 44;
      doc.font("regular").fontSize(8).fillColor(ink.muted);
      const note = owner.testMode ? "Test mode: no real money was moved. " : "";
      doc.text(`${note}Made ${when(new Date())}`, margin, y, { width: width(doc) - 80 });
      doc.text(`Page ${page - start + 1} of ${count}`, margin, y, { width: width(doc), align: "right" });
    }
    doc.end();
  });
}

const width = (doc: Doc) => doc.page.width - margin * 2;
const rule = (doc: Doc, y: number) =>
  doc
    .moveTo(margin, y)
    .lineTo(margin + width(doc), y)
    .lineWidth(0.75)
    .strokeColor(ink.line)
    .stroke();

/** Label on the left, value on the right, a line under each. Long values wrap. */
function details(doc: Doc, items: [label: string, value: string][]) {
  for (const [label, value] of items) {
    const top = doc.y + 9;
    const room = { width: width(doc) - 170, align: "right" as const };
    doc.font("regular").fontSize(10).fillColor(ink.muted).text(label, margin, top, { width: 160 });
    doc.font("semibold").fillColor(ink.text);
    const height = doc.heightOfString(value, room);
    doc.text(value, margin + 170, top, room);
    doc.y = top + height + 9;
    rule(doc, doc.y);
  }
}

const accountLine = ({ account }: Owner) =>
  account ? `${account.accountNumber} · ${account.bankName}` : "Not opened yet";

export function receiptPdf(owner: Owner, t: Movement): Promise<Buffer> {
  // Only money that arrived deserves the word receipt.
  return render(t.status === "successful" ? "Receipt" : "Transaction record", owner, (doc) => {
    const top = doc.y;
    doc.roundedRect(margin, top, width(doc), 92, 10).fill(ink.tint);
    const centred = { width: width(doc), align: "center" as const };
    doc.font("regular").fontSize(10).fillColor(ink.muted);
    doc.text(
      t.status !== "successful" ? "Amount" : t.amountKobo < 0n ? "Amount sent" : "Amount received",
      margin,
      top + 18,
      centred,
    );
    doc.font("semibold").fontSize(26).fillColor(ink.text);
    doc.text(show(t.amountKobo < 0n ? -t.amountKobo : t.amountKobo), margin, top + 36, centred);
    doc.y = top + 108;
    details(doc, [
      [t.amountKobo < 0n ? "To" : "From", t.title],
      ["Category", t.category],
      ["Status", statusText[t.status]],
      ...(t.reason ? [["What happened", t.reason] as [string, string]] : []),
      ["Date", when(t.createdAt)],
      ["Reference", t.reference],
      ["Account holder", owner.name],
      ["PaySplit account ID", owner.accountId],
      ["Salary account", accountLine(owner)],
    ]);
  });
}

export function statementPdf(
  owner: Owner,
  s: { from: Date; to: Date; openingKobo: bigint; movements: Movement[] },
): Promise<Buffer> {
  return render("Salary account statement", owner, (doc) => {
    const counted = s.movements.filter((m) => m.status !== "failed").map((m) => m.amountKobo);
    const total = (amounts: bigint[]) => amounts.reduce((sum, amount) => sum + amount, 0n);
    details(doc, [
      ["Account holder", `${owner.name} (${owner.accountId})`],
      ["Salary account", accountLine(owner)],
      ["Period", `${day.format(s.from)} to ${day.format(s.to)}`],
      ["Opening balance", show(s.openingKobo)],
      ["Money in", show(total(counted.filter((a) => a > 0n)))],
      ["Money out", show(-total(counted.filter((a) => a < 0n)))],
      ["Closing balance", show(s.openingKobo + total(counted))],
    ]);
    doc.y += 22;

    const [date, details_, reference, amount, balance] = [66, 163, 80, 95, 95];
    const columns = [
      { title: "Date", width: date },
      { title: "Details", width: details_ },
      { title: "Reference", width: reference },
      { title: "Amount", width: amount, right: true },
      { title: "Balance", width: balance, right: true },
    ];
    const line = (cells: string[], font: "regular" | "semibold", colour: string) => {
      doc.font(font).fontSize(9);
      const box = (i: number) => ({
        width: (columns[i]?.width ?? 0) - 6,
        align: columns[i]?.right ? ("right" as const) : ("left" as const),
      });
      const height = Math.max(...cells.map((cell, i) => doc.heightOfString(cell, box(i))));
      if (doc.y + height + 16 > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        if (font === "regular") heading();
        doc.font(font).fontSize(9);
      }
      const top = doc.y + 7;
      let x = margin;
      cells.forEach((cell, i) => {
        // The gap between columns sits on the side the text does not touch.
        doc.fillColor(colour).text(cell, columns[i]?.right ? x + 6 : x, top, box(i));
        x += columns[i]?.width ?? 0;
      });
      doc.y = top + height + 7;
      rule(doc, doc.y);
    };
    const heading = () =>
      line(
        columns.map((c) => c.title),
        "semibold",
        ink.muted,
      );

    heading();
    let running = s.openingKobo;
    for (const m of s.movements) {
      if (m.status !== "failed") running += m.amountKobo;
      const note = { successful: "", pending: "Pending", failed: "Failed, money returned" }[m.status];
      line(
        [
          day.format(m.createdAt),
          `${m.title}\n${[m.category, note].filter(Boolean).join(" · ")}`,
          m.reference,
          show(m.amountKobo),
          show(running),
        ],
        "regular",
        ink.text,
      );
    }
    if (!s.movements.length) {
      doc.font("regular").fontSize(10).fillColor(ink.muted);
      doc.text("No money moved in this period.", margin, doc.y + 16, { width: width(doc), align: "center" });
    }
  });
}
