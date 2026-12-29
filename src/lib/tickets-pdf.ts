import fs from "fs";
import path from "path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { companySettings, getDriver, listDriverTickets } from "./db";

function companyLabel(): string {
  const company = companySettings();
  return [company.name, company.location].filter(Boolean).join(" · ");
}
import { formatDate, formatDateTime } from "./format";
import { uploadsDir } from "./paths";
import type { Driver, DriverTicket } from "./types";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const INK = rgb(0.07, 0.13, 0.17);
const MUTED = rgb(0.23, 0.29, 0.35);
const LINE = rgb(0.84, 0.82, 0.76);
const PAPER = rgb(0.97, 0.96, 0.93);
const GREEN = rgb(0.08, 0.48, 0.23);
const ORANGE = rgb(0.76, 0.25, 0.05);
const RED = rgb(0.71, 0.14, 0.09);
const WHITE = rgb(1, 1, 1);

function pdfSafe(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");
}

function wrapText(text: string, font: { widthOfTextAtSize: (t: string, s: number) => number }, size: number, maxWidth: number): string[] {
  const words = pdfSafe(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function photoFileFromPath(photoPath: string | null): string | null {
  if (!photoPath) return null;
  const filename = photoPath.replace(/^\/api\/uploads\//, "");
  if (!/^[A-Za-z0-9._-]+$/.test(filename)) return null;
  const filePath = path.join(uploadsDir(), filename);
  if (!filePath.startsWith(uploadsDir()) || !fs.existsSync(filePath)) return null;
  return filePath;
}

function detectImageKind(buffer: Buffer): "jpg" | "png" | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png";
  }
  return null;
}

function statusColor(status: DriverTicket["status"]) {
  if (status === "EXPIRED") return RED;
  if (status === "EXPIRING SOON") return ORANGE;
  return GREEN;
}

export function ticketsPdfFilename(driver: Driver): string {
  return `yardcheck-tickets-${driver.id}.pdf`;
}

export async function buildDriverTicketsPdf(driverId: string): Promise<{
  bytes: Uint8Array;
  filename: string;
  driver: Driver;
  tickets: DriverTicket[];
} | null> {
  const driver = getDriver(driverId);
  if (!driver) return null;
  const tickets = listDriverTickets(driverId);

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed >= MARGIN + 24) return;
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  };

  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - 86,
    width: PAGE_WIDTH,
    height: 86,
    color: rgb(0.11, 0.17, 0.22),
  });
  page.drawText("YARDCHECK", {
    x: MARGIN,
    y: PAGE_HEIGHT - 36,
    size: 22,
    font: bold,
    color: WHITE,
  });
  page.drawText("Operator Tickets & Certifications Pack", {
    x: MARGIN,
    y: PAGE_HEIGHT - 54,
    size: 11,
    font,
    color: rgb(0.93, 0.9, 0.82),
  });
  page.drawText(companyLabel(), {
    x: MARGIN,
    y: PAGE_HEIGHT - 70,
    size: 10,
    font,
    color: rgb(0.93, 0.9, 0.82),
  });
  y = PAGE_HEIGHT - 108;

  const meta = [
    ["Driver Name", driver.name],
    ["Primary Site", driver.primary_site || "-"],
    ["Generated", formatDateTime(new Date().toISOString())],
  ];
  for (const [label, value] of meta) {
    page.drawText(label, { x: MARGIN, y, size: 9, font: bold, color: MUTED });
    page.drawText(pdfSafe(value), { x: MARGIN + 110, y, size: 10, font, color: INK });
    y -= 14;
  }
  y -= 10;

  page.drawText("Tickets and certifications", {
    x: MARGIN,
    y,
    size: 12,
    font: bold,
    color: INK,
  });
  y -= 16;

  const cols = [MARGIN, MARGIN + 90, MARGIN + 250, MARGIN + 360, MARGIN + 445];
  page.drawText("Type", { x: cols[0], y, size: 8, font: bold, color: MUTED });
  page.drawText("Qualification / Category", { x: cols[1], y, size: 8, font: bold, color: MUTED });
  page.drawText("Card Number", { x: cols[2], y, size: 8, font: bold, color: MUTED });
  page.drawText("Expiry", { x: cols[3], y, size: 8, font: bold, color: MUTED });
  page.drawText("Status", { x: cols[4], y, size: 8, font: bold, color: MUTED });
  y -= 12;

  if (tickets.length === 0) {
    page.drawText("No tickets recorded for this operator.", {
      x: MARGIN,
      y,
      size: 10,
      font,
      color: MUTED,
    });
    y -= 16;
  }

  for (const ticket of tickets) {
    const titleLines = wrapText(ticket.title, font, 8, 150);
    const rowHeight = Math.max(titleLines.length, 1) * 11 + 6;
    ensureSpace(rowHeight + 4);
    page.drawRectangle({
      x: MARGIN - 4,
      y: y - rowHeight + 10,
      width: CONTENT_WIDTH + 8,
      height: rowHeight,
      color: PAPER,
    });
    page.drawText(pdfSafe(ticket.ticket_type).slice(0, 16), {
      x: cols[0],
      y,
      size: 8,
      font,
      color: INK,
    });
    titleLines.forEach((line, index) => {
      page.drawText(line, { x: cols[1], y: y - index * 11, size: 8, font, color: INK });
    });
    page.drawText(pdfSafe(ticket.card_number || "-").slice(0, 18), {
      x: cols[2],
      y,
      size: 8,
      font,
      color: INK,
    });
    page.drawText(pdfSafe(formatDate(ticket.expiry_date)), {
      x: cols[3],
      y,
      size: 8,
      font,
      color: INK,
    });
    page.drawText(ticket.status, {
      x: cols[4],
      y,
      size: 7.5,
      font: bold,
      color: statusColor(ticket.status),
    });
    y -= rowHeight;
  }

  const photos = tickets.filter((ticket) => ticket.photo_path);
  if (photos.length > 0) {
    y -= 12;
    ensureSpace(24);
    page.drawText("Card photos", { x: MARGIN, y, size: 12, font: bold, color: INK });
    y -= 16;
    for (const ticket of photos) {
      ensureSpace(28);
      for (const line of wrapText(`${ticket.ticket_type}: ${ticket.title}`, bold, 9, CONTENT_WIDTH)) {
        ensureSpace(12);
        page.drawText(line, { x: MARGIN, y, size: 9, font: bold, color: INK });
        y -= 12;
      }
      const filePath = photoFileFromPath(ticket.photo_path);
      if (!filePath) {
        page.drawText("Card photo is missing or unreadable.", {
          x: MARGIN,
          y,
          size: 9,
          font,
          color: MUTED,
        });
        y -= 16;
        continue;
      }
      try {
        const buffer = fs.readFileSync(filePath);
        const kind = detectImageKind(buffer);
        if (!kind) {
          page.drawText("Card photo format is not supported in the PDF (JPEG/PNG only).", {
            x: MARGIN,
            y,
            size: 9,
            font,
            color: MUTED,
          });
          y -= 16;
          continue;
        }
        const image = kind === "jpg" ? await doc.embedJpg(buffer) : await doc.embedPng(buffer);
        const scale = Math.min(CONTENT_WIDTH / image.width, 220 / image.height, 1);
        const width = image.width * scale;
        const height = image.height * scale;
        ensureSpace(height + 12);
        page.drawImage(image, { x: MARGIN, y: y - height, width, height });
        y -= height + 14;
      } catch {
        page.drawText("Card photo could not be embedded.", {
          x: MARGIN,
          y,
          size: 9,
          font,
          color: MUTED,
        });
        y -= 16;
      }
    }
  }

  const pages = doc.getPages();
  pages.forEach((item, index) => {
    item.drawLine({
      start: { x: MARGIN, y: 28 },
      end: { x: PAGE_WIDTH - MARGIN, y: 28 },
      thickness: 0.6,
      color: LINE,
    });
    item.drawText("YardCheck Operator Tickets & Certifications Pack", {
      x: MARGIN,
      y: 16,
      size: 8,
      font,
      color: MUTED,
    });
    const label = `Page ${index + 1} of ${pages.length}`;
    item.drawText(label, {
      x: PAGE_WIDTH - MARGIN - font.widthOfTextAtSize(label, 8),
      y: 16,
      size: 8,
      font,
      color: MUTED,
    });
  });

  return {
    bytes: await doc.save(),
    filename: ticketsPdfFilename(driver),
    driver,
    tickets,
  };
}

export function ticketsEmailCopy(driver: Driver): { subject: string; body: string } {
  const subject = `YardCheck tickets pack · ${driver.name}`;
  const body = [
    `Please find the YardCheck Operator Tickets & Certifications Pack for ${driver.name}.`,
    `Primary site: ${driver.primary_site || "-"}`,
    "",
    "This pack lists the operator's current tickets, card numbers, expiry dates and status.",
  ].join("\n");
  return { subject, body };
}
