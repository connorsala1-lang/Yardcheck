import fs from "fs";
import path from "path";
import {
  PDFDocument,
  PDFFont,
  PDFPage,
  StandardFonts,
  rgb,
  type RGB,
} from "pdf-lib";
import { companySettings, getCheck, getDriver, getMachine } from "./db";

function companyLabel(): string {
  const company = companySettings();
  return [company.name, company.location].filter(Boolean).join(" · ");
}
import { formatDateTime, meterReading } from "./format";
import { uploadsDir } from "./paths";
import type { CheckItemResult, PrestartCheckDetail } from "./types";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const INK = rgb(0.07, 0.13, 0.17);
const MUTED = rgb(0.23, 0.29, 0.35);
const LINE = rgb(0.84, 0.82, 0.76);
const PAPER = rgb(0.97, 0.96, 0.93);
const AMBER = rgb(0.85, 0.47, 0.02);
const GREEN = rgb(0.08, 0.48, 0.23);
const ORANGE = rgb(0.76, 0.25, 0.05);
const RED = rgb(0.71, 0.14, 0.09);
const WHITE = rgb(1, 1, 1);

type DrawCtx = {
  doc: PDFDocument;
  page: PDFPage;
  font: PDFFont;
  bold: PDFFont;
  y: number;
};

function pdfSafe(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = pdfSafe(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word;
      continue;
    }
    let chunk = "";
    for (const char of word) {
      const trial = chunk + char;
      if (font.widthOfTextAtSize(trial, size) <= maxWidth) {
        chunk = trial;
      } else {
        if (chunk) lines.push(chunk);
        chunk = char;
      }
    }
    current = chunk;
  }
  if (current) lines.push(current);
  return lines;
}

function ratingLabel(result: CheckItemResult["result"]): string {
  if (result === "Green") return "PASS (GREEN)";
  if (result === "Orange") return "ADVISORY (ORANGE)";
  if (result === "Red") return "DEFECT (RED)";
  return "N/A";
}

function ratingColor(result: string): RGB {
  if (result === "Green") return GREEN;
  if (result === "Orange") return ORANGE;
  if (result === "Red") return RED;
  return MUTED;
}

function itemNote(item: CheckItemResult): string {
  if (item.result === "Orange") return item.orange_note ?? "";
  if (item.result === "Red") {
    return [item.red_severity, item.red_description].filter(Boolean).join(" - ");
  }
  return "";
}

function photoFileFromUrl(photoUrl: string | null): string | null {
  if (!photoUrl) return null;
  const match = photoUrl.match(/^\/api\/uploads\/([A-Za-z0-9._-]+)$/);
  if (!match) return null;
  const filePath = path.join(uploadsDir(), match[1]);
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

function ensureSpace(ctx: DrawCtx, needed: number) {
  if (ctx.y - needed >= MARGIN + 28) return;
  ctx.page = ctx.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  ctx.y = PAGE_HEIGHT - MARGIN;
}

function drawFooter(page: PDFPage, font: PDFFont, pageNumber: number, pageCount: number) {
  page.drawLine({
    start: { x: MARGIN, y: 28 },
    end: { x: PAGE_WIDTH - MARGIN, y: 28 },
    thickness: 0.6,
    color: LINE,
  });
  page.drawText(`YardCheck locked inspection  ·  ${companyLabel()}`, {
    x: MARGIN,
    y: 16,
    size: 8,
    font,
    color: MUTED,
  });
  const label = `Page ${pageNumber} of ${pageCount}`;
  page.drawText(label, {
    x: PAGE_WIDTH - MARGIN - font.widthOfTextAtSize(label, 8),
    y: 16,
    size: 8,
    font,
    color: MUTED,
  });
}

export function inspectionPdfFilename(check: PrestartCheckDetail): string {
  const date = (check.date_time || "").slice(0, 10) || "undated";
  return `yardcheck-${check.machine_id}-${date}.pdf`;
}

export async function buildInspectionPdf(checkId: string): Promise<{
  bytes: Uint8Array;
  filename: string;
  check: PrestartCheckDetail;
} | null> {
  const check = getCheck(checkId);
  if (!check) return null;
  const machine = getMachine(check.machine_id);
  const driver = check.driver_id ? getDriver(check.driver_id) : null;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ctx: DrawCtx = {
    doc,
    page: doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]),
    font,
    bold,
    y: PAGE_HEIGHT - MARGIN,
  };

  ctx.page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - 78,
    width: PAGE_WIDTH,
    height: 78,
    color: rgb(0.11, 0.17, 0.22),
  });
  ctx.page.drawText("YARDCHECK", {
    x: MARGIN,
    y: PAGE_HEIGHT - 36,
    size: 22,
    font: bold,
    color: WHITE,
  });
  ctx.page.drawText(`${companyLabel()} Check Sheet`, {
    x: MARGIN,
    y: PAGE_HEIGHT - 54,
    size: 10,
    font,
    color: rgb(0.93, 0.9, 0.82),
  });
  const locked = "LOCKED - SUBMITTED";
  ctx.page.drawText(locked, {
    x: PAGE_WIDTH - MARGIN - bold.widthOfTextAtSize(locked, 10),
    y: PAGE_HEIGHT - 36,
    size: 10,
    font: bold,
    color: rgb(0.99, 0.76, 0.28),
  });
  ctx.y = PAGE_HEIGHT - 98;

  const meta = [
    ["Inspection ID", check.id],
    ["Date & Time", formatDateTime(check.date_time)],
    ["Overall Status", check.overall_status.toUpperCase()],
  ];
  for (const [label, value] of meta) {
    ctx.page.drawText(label, { x: MARGIN, y: ctx.y, size: 9, font: bold, color: MUTED });
    ctx.page.drawText(pdfSafe(value), {
      x: MARGIN + 110,
      y: ctx.y,
      size: 10,
      font,
      color: INK,
    });
    ctx.y -= 14;
  }
  ctx.y -= 8;

  ctx.page.drawRectangle({
    x: MARGIN,
    y: ctx.y - 92,
    width: CONTENT_WIDTH,
    height: 104,
    color: PAPER,
    borderColor: LINE,
    borderWidth: 1,
  });
  const boxTop = ctx.y;
  const leftRows: [string, string][] = [
    ["Driver Name", check.operator_name],
    ["Primary Site", driver?.primary_site || "-"],
    ["Machine / Vehicle", `${check.machine_id}  ${check.machine_name ?? machine?.name ?? ""}`],
    ["Category", `${check.machine_vehicle_class ?? machine?.vehicle_class ?? ""} / ${check.machine_category ?? machine?.category ?? ""}`],
  ];
  const rightRows: [string, string][] = [
    ["Make / Model", check.machine_make_model ?? machine?.make_model ?? "-"],
    ["Registration", check.machine_registration || machine?.registration || "-"],
    [
      machine?.vehicle_class === "Van" || machine?.vehicle_class === "Lorry"
        ? "Odometer"
        : "Hours",
      meterReading(
        check.machine_vehicle_class ?? machine?.vehicle_class,
        check.engine_hours,
        check.engine_hours,
      ),
    ],
    ["Overall Status", check.overall_status],
  ];
  leftRows.forEach(([label, value], index) => {
    const y = boxTop - 16 - index * 20;
    ctx.page.drawText(label, { x: MARGIN + 10, y, size: 8, font: bold, color: MUTED });
    ctx.page.drawText(pdfSafe(value).slice(0, 42), {
      x: MARGIN + 10,
      y: y - 11,
      size: 9,
      font,
      color: INK,
    });
  });
  rightRows.forEach(([label, value], index) => {
    const y = boxTop - 16 - index * 20;
    ctx.page.drawText(label, {
      x: MARGIN + CONTENT_WIDTH / 2,
      y,
      size: 8,
      font: bold,
      color: MUTED,
    });
    ctx.page.drawText(pdfSafe(value).slice(0, 36), {
      x: MARGIN + CONTENT_WIDTH / 2,
      y: y - 11,
      size: 9,
      font,
      color: INK,
    });
  });
  ctx.y -= 116;

  if (check.notes) {
    ensureSpace(ctx, 36);
    ctx.page.drawText("Shift notes", { x: MARGIN, y: ctx.y, size: 9, font: bold, color: MUTED });
    ctx.y -= 14;
    for (const line of wrapText(check.notes, font, 10, CONTENT_WIDTH)) {
      ensureSpace(ctx, 14);
      ctx.page.drawText(line, { x: MARGIN, y: ctx.y, size: 10, font, color: INK });
      ctx.y -= 13;
    }
    ctx.y -= 8;
  }

  ensureSpace(ctx, 28);
  ctx.page.drawText("Check sheet items", {
    x: MARGIN,
    y: ctx.y,
    size: 12,
    font: bold,
    color: INK,
  });
  ctx.y -= 8;
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y },
    end: { x: PAGE_WIDTH - MARGIN, y: ctx.y },
    thickness: 1,
    color: AMBER,
  });
  ctx.y -= 16;

  const colItem = MARGIN;
  const colRating = MARGIN + 300;
  const colNote = MARGIN + 410;

  ctx.page.drawText("Item", { x: colItem, y: ctx.y, size: 8, font: bold, color: MUTED });
  ctx.page.drawText("Rating", { x: colRating, y: ctx.y, size: 8, font: bold, color: MUTED });
  ctx.page.drawText("Operator Note", { x: colNote, y: ctx.y, size: 8, font: bold, color: MUTED });
  ctx.y -= 12;

  for (const item of check.items) {
    const itemLines = wrapText(`${item.item_order}. ${item.check_item}`, font, 8, 290);
    const noteLines = wrapText(itemNote(item) || "-", font, 8, 140);
    const rowHeight = Math.max(itemLines.length, noteLines.length, 1) * 11 + 6;
    ensureSpace(ctx, rowHeight + 4);
    ctx.page.drawRectangle({
      x: MARGIN - 4,
      y: ctx.y - rowHeight + 10,
      width: CONTENT_WIDTH + 8,
      height: rowHeight,
      color: item.item_order % 2 === 0 ? PAPER : WHITE,
    });
    itemLines.forEach((line, index) => {
      ctx.page.drawText(line, {
        x: colItem,
        y: ctx.y - index * 11,
        size: 8,
        font,
        color: INK,
      });
    });
    ctx.page.drawText(ratingLabel(item.result), {
      x: colRating,
      y: ctx.y,
      size: 7.5,
      font: bold,
      color: ratingColor(item.result),
    });
    noteLines.forEach((line, index) => {
      ctx.page.drawText(line, {
        x: colNote,
        y: ctx.y - index * 11,
        size: 8,
        font,
        color: INK,
      });
    });
    ctx.y -= rowHeight;
  }

  const photos = check.items.filter((item) => item.photo_url);
  if (photos.length > 0) {
    ctx.y -= 10;
    ensureSpace(ctx, 24);
    ctx.page.drawText("Defect photos", {
      x: MARGIN,
      y: ctx.y,
      size: 12,
      font: bold,
      color: INK,
    });
    ctx.y -= 16;

    for (const item of photos) {
      const filePath = photoFileFromUrl(item.photo_url);
      ensureSpace(ctx, 28);
      for (const line of wrapText(
        `Item ${item.item_order}: ${item.check_item}`,
        bold,
        9,
        CONTENT_WIDTH,
      )) {
        ensureSpace(ctx, 12);
        ctx.page.drawText(line, { x: MARGIN, y: ctx.y, size: 9, font: bold, color: INK });
        ctx.y -= 12;
      }

      if (!filePath) {
        ctx.page.drawText("Photo file is missing or unreadable.", {
          x: MARGIN,
          y: ctx.y,
          size: 9,
          font,
          color: MUTED,
        });
        ctx.y -= 16;
        continue;
      }

      try {
        const buffer = fs.readFileSync(filePath);
        const kind = detectImageKind(buffer);
        if (!kind) {
          ctx.page.drawText("Photo format is not supported in the PDF (JPEG/PNG only).", {
            x: MARGIN,
            y: ctx.y,
            size: 9,
            font,
            color: MUTED,
          });
          ctx.y -= 16;
          continue;
        }
        const image =
          kind === "jpg" ? await doc.embedJpg(buffer) : await doc.embedPng(buffer);
        const maxWidth = CONTENT_WIDTH;
        const maxHeight = 220;
        const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
        const width = image.width * scale;
        const height = image.height * scale;
        ensureSpace(ctx, height + 12);
        ctx.page.drawImage(image, {
          x: MARGIN,
          y: ctx.y - height,
          width,
          height,
        });
        ctx.y -= height + 14;
      } catch {
        ctx.page.drawText("Photo could not be embedded.", {
          x: MARGIN,
          y: ctx.y,
          size: 9,
          font,
          color: MUTED,
        });
        ctx.y -= 16;
      }
    }
  }

  ensureSpace(ctx, 70);
  ctx.y -= 10;
  ctx.page.drawText("Operator sign-off", {
    x: MARGIN,
    y: ctx.y,
    size: 11,
    font: bold,
    color: INK,
  });
  ctx.y -= 16;
  ctx.page.drawText(
    pdfSafe(
      `I confirm this pre-start check was completed for ${check.machine_id} and the sheet is locked.`,
    ),
    { x: MARGIN, y: ctx.y, size: 9, font, color: INK },
  );
  ctx.y -= 28;
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y },
    end: { x: MARGIN + 220, y: ctx.y },
    thickness: 0.8,
    color: INK,
  });
  ctx.page.drawText(pdfSafe(check.operator_name), {
    x: MARGIN,
    y: ctx.y - 14,
    size: 9,
    font,
    color: MUTED,
  });
  ctx.page.drawText(formatDateTime(check.date_time), {
    x: MARGIN + 250,
    y: ctx.y - 14,
    size: 9,
    font,
    color: MUTED,
  });

  const pages = doc.getPages();
  pages.forEach((page, index) => drawFooter(page, font, index + 1, pages.length));

  return {
    bytes: await doc.save(),
    filename: inspectionPdfFilename(check),
    check,
  };
}

export function inspectionEmailCopy(check: PrestartCheckDetail): {
  subject: string;
  body: string;
} {
  const subject = `YardCheck ${check.id} · ${check.machine_id} ${check.overall_status} check sheet`;
  const body = [
    `Please find the locked YardCheck inspection PDF for ${check.machine_id}${
      check.machine_name ? ` (${check.machine_name})` : ""
    }.`,
    `Inspection ID: ${check.id}`,
    `Driver: ${check.operator_name}`,
    `Date: ${formatDateTime(check.date_time)}`,
    `Overall status: ${check.overall_status}`,
    "",
    "This sheet was submitted and locked. No further edits are allowed.",
  ].join("\n");
  return { subject, body };
}
