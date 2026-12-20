import {
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "../data/modelCatalog";
import type { Workload } from "../types/workload";
import {
  formatSavingsPercentage,
  type CombinedCostAnalysis,
  type RecommendedTrioCardData,
} from "./costEngine";

export interface PdfReportContact {
  fullName: string;
  mobileNumber: string;
  companyName?: string;
}

export interface PdfReportInput {
  contact: PdfReportContact;
  workloads: Workload[];
  analysis: CombinedCostAnalysis;
  recommendedTrio: RecommendedTrioCardData[];
  generatedAt?: string;
}

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getTaskLabel(taskType: Workload["taskType"]): string {
  return (
    TASK_TYPE_OPTIONS.find((t) => t.value === taskType)?.label ?? taskType
  );
}

function getQualityLabel(quality: Workload["qualityRequirement"]): string {
  return (
    QUALITY_REQUIREMENT_OPTIONS.find((q) => q.value === quality)?.label ??
    quality
  );
}

function asciiSafe(text: string): string {
  return String(text || "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u2212/g, "-")
    .replace(/\u00b7/g, "|")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pdfEscape(text: string): string {
  return asciiSafe(text)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const words = asciiSafe(text).split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Self-contained PDF 1.4 writer producing a genuine binary PDF document
 * mirroring the TokenIQ Analyze Page sections (Header, KPI Summary,
 * Recommended AI Models, Optimization Techniques, colorful Savings Breakdown
 * bar chart, Submitted Workloads, and User Contact Information).
 */
export function buildTokenIqReportPdfBytes(input: PdfReportInput): Uint8Array {
  const generatedStamp = input.generatedAt ?? new Date().toISOString().slice(0, 10);
  const { contact, workloads, analysis, recommendedTrio } = input;

  const pagesContent: string[][] = [[]];
  let pageIdx = 0;
  let cursorY = 755;

  const pushCmd = (cmd: string) => {
    pagesContent[pageIdx].push(cmd);
  };

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < 52) {
      pagesContent.push([]);
      pageIdx += 1;
      cursorY = 755;
      drawTopHeaderBar(true);
    }
  };

  const drawText = (
    x: number,
    y: number,
    text: string,
    options: { font?: "F1" | "F2"; size?: number; rgb?: string } = {},
  ) => {
    const font = options.font ?? "F1";
    const size = options.size ?? 10;
    const rgb = options.rgb ?? "0.10 0.14 0.24";
    pushCmd(
      `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${pdfEscape(
        text,
      )}) Tj ET`,
    );
  };

  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb: string,
    strokeRgb?: string,
  ) => {
    if (strokeRgb) {
      pushCmd(`${fillRgb} rg ${strokeRgb} RG 0.8 w ${x} ${y} ${w} ${h} re B`);
    } else {
      pushCmd(`${fillRgb} rg ${x} ${y} ${w} ${h} re f`);
    }
  };

  function drawTopHeaderBar(isContinuation = false) {
    drawRect(0, 770, 612, 72, "0.06 0.11 0.20");
    drawText(36, 804, "TokenIQ - AI Cost Optimization Report", {
      font: "F2",
      size: 16,
      rgb: "0.92 0.95 0.99",
    });
    drawText(
      36,
      786,
      isContinuation
        ? `Continued Report | Generated ${generatedStamp}`
        : `Analysis Complete | ${workloads.length} ${
            workloads.length === 1 ? "Workload" : "Workloads"
          } | Generated ${generatedStamp}`,
      { font: "F1", size: 9.5, rgb: "0.26 0.85 0.91" },
    );
    cursorY = 748;
  }

  drawTopHeaderBar(false);

  // 1. Contact Information Box
  const contactBoxH = contact.companyName?.trim() ? 58 : 44;
  ensureSpace(contactBoxH + 14);
  drawRect(36, cursorY - contactBoxH, 540, contactBoxH, "0.95 0.97 1.00", "0.78 0.85 0.95");
  drawText(48, cursorY - 16, "Prepared For", {
    font: "F2",
    size: 10.5,
    rgb: "0.08 0.22 0.48",
  });
  drawText(
    48,
    cursorY - 31,
    `Full Name: ${contact.fullName}    |    Mobile Number: ${contact.mobileNumber}`,
    { font: "F1", size: 9.5, rgb: "0.14 0.18 0.28" },
  );
  if (contact.companyName?.trim()) {
    drawText(48, cursorY - 46, `Company Name: ${contact.companyName.trim()}`, {
      font: "F1",
      size: 9.5,
      rgb: "0.14 0.18 0.28",
    });
  }
  cursorY -= contactBoxH + 16;

  // 2. KPI Cards (4 cards in one row)
  ensureSpace(78);
  drawText(36, cursorY, "Overall Cost Summary", {
    font: "F2",
    size: 12,
    rgb: "0.06 0.11 0.20",
  });
  cursorY -= 12;

  const kpis = [
    {
      label: workloads.length === 1 ? "Current Monthly" : "Total Current",
      val: `$${formatMoney(analysis.currentCombinedMonthlyCostUsd)}`,
      accent: "0.86 0.24 0.36",
    },
    {
      label: workloads.length === 1 ? "Optimized Monthly" : "Total Optimized",
      val: `$${formatMoney(analysis.optimizedCombinedMonthlyCostUsd)}`,
      accent: "0.04 0.56 0.72",
    },
    {
      label: "Monthly Savings",
      val: `$${formatMoney(analysis.potentialMonthlySavingsUsd)}`,
      accent: "0.05 0.60 0.42",
    },
    {
      label: "Annual Savings",
      val: `$${formatMoney(analysis.potentialAnnualSavingsUsd)}`,
      accent: "0.42 0.22 0.76",
    },
  ];
  const cardW = 128;
  const gap = 9.3;
  kpis.forEach((kpi, i) => {
    const x = 36 + i * (cardW + gap);
    drawRect(x, cursorY - 52, cardW, 52, "0.97 0.98 1.00", "0.82 0.87 0.94");
    drawRect(x, cursorY - 4, cardW, 4, kpi.accent);
    drawText(x + 8, cursorY - 19, kpi.label, {
      font: "F1",
      size: 8.5,
      rgb: "0.34 0.40 0.52",
    });
    drawText(x + 8, cursorY - 39, kpi.val, {
      font: "F2",
      size: 13,
      rgb: kpi.accent,
    });
  });
  cursorY -= 70;

  // 3. Recommended AI Models (Top 3 Trio)
  if (recommendedTrio.length > 0) {
    ensureSpace(125);
    drawText(36, cursorY, "Recommended AI Models", {
      font: "F2",
      size: 12,
      rgb: "0.06 0.11 0.20",
    });
    cursorY -= 12;

    const modelW = 173;
    const modelGap = 10.5;
    recommendedTrio.forEach((card, idx) => {
      const x = 36 + idx * (modelW + modelGap);
      drawRect(x, cursorY - 96, modelW, 96, "0.97 0.98 1.00", "0.82 0.87 0.94");
      const badgeColor =
        card.role === "lowest-cost"
          ? "0.05 0.60 0.42"
          : card.role === "best-match"
            ? "0.06 0.48 0.78"
            : "0.42 0.22 0.76";
      drawRect(x, cursorY - 3.5, modelW, 3.5, badgeColor);
      drawText(x + 8, cursorY - 16, card.badgeLabel, {
        font: "F2",
        size: 8.5,
        rgb: badgeColor,
      });
      drawText(x + 8, cursorY - 30, card.modelName.slice(0, 24), {
        font: "F2",
        size: 10.5,
        rgb: "0.06 0.11 0.20",
      });
      drawText(x + 8, cursorY - 42, card.providerName, {
        font: "F1",
        size: 8.5,
        rgb: "0.35 0.41 0.52",
      });
      drawText(
        x + 8,
        cursorY - 56,
        card.monthlyCostUsd !== null
          ? `$${formatMoney(card.monthlyCostUsd)} / month`
          : "Not Available",
        { font: "F2", size: 9.5, rgb: "0.06 0.34 0.72" },
      );
      const wrapped = wrapText(card.explanation, 32).slice(0, 2);
      wrapped.forEach((line, lIdx) => {
        drawText(x + 8, cursorY - 70 - lIdx * 11, line, {
          font: "F1",
          size: 7.8,
          rgb: "0.32 0.38 0.48",
        });
      });
    });
    cursorY -= 114;
  }

  // 4. Optimization Techniques & 5. Savings Breakdown Graph
  const bars = [
    {
      label: "Model Downgrade",
      amount: analysis.leverTotals.modelDowngradeUsd,
      rgb: "0.23 0.51 0.96",
      desc: "Switches eligible traffic to lower-cost verified models meeting task quality.",
    },
    {
      label: "Prompt Caching",
      amount: analysis.leverTotals.promptCachingUsd,
      rgb: "0.04 0.71 0.83",
      desc: "Applies provider cache read/write rates to repeated prompt prefixes.",
    },
    {
      label: "Batch Processing (24h)",
      amount: analysis.leverTotals.batchPricingUsd,
      rgb: "0.06 0.73 0.51",
      desc: "Routes 24h-tolerant async requests to provider Batch APIs.",
    },
    {
      label: "Smart Routing",
      amount: analysis.leverTotals.smartRoutingUsd,
      rgb: "0.55 0.36 0.96",
      desc: "Routes simple real-time queries (35% split) to smaller eligible models.",
    },
  ];

  ensureSpace(145);
  drawText(36, cursorY, "Optimization Techniques & Savings Breakdown Chart", {
    font: "F2",
    size: 12,
    rgb: "0.06 0.11 0.20",
  });
  cursorY -= 14;

  const maxBarAmount = Math.max(
    1,
    ...bars.map((b) => b.amount),
  );
  const trackW = 290;

  bars.forEach((bar) => {
    const share = formatSavingsPercentage(
      bar.amount,
      analysis.potentialMonthlySavingsUsd,
    );
    const fillW =
      bar.amount > 0 ? Math.max(6, Math.round((bar.amount / maxBarAmount) * trackW)) : 0;

    drawText(36, cursorY - 10, bar.label, {
      font: "F2",
      size: 9.5,
      rgb: "0.10 0.14 0.24",
    });
    drawRect(185, cursorY - 12, trackW, 10, "0.91 0.93 0.97");
    if (fillW > 0) {
      drawRect(185, cursorY - 12, fillW, 10, bar.rgb);
    }
    drawText(
      485,
      cursorY - 10,
      `$${formatMoney(bar.amount)}/mo (${share}%)`,
      { font: "F2", size: 9, rgb: "0.12 0.18 0.30" },
    );
    cursorY -= 22;
  });

  if (analysis.leverTotals.committedCapacityAssumedUsd > 0) {
    drawText(
      36,
      cursorY - 6,
      `Separate Modeling Assumption (20% Committed Capacity): -$${formatMoney(
        analysis.leverTotals.committedCapacityAssumedUsd,
      )}/mo -> $${formatMoney(analysis.postCommittedCapacityMonthlyCostUsd)}/mo`,
      { font: "F1", size: 8.5, rgb: "0.40 0.45 0.56" },
    );
    cursorY -= 18;
  } else {
    cursorY -= 6;
  }

  // 6. Submitted Workloads Breakdown
  ensureSpace(44);
  drawText(
    36,
    cursorY,
    `Included Workloads (${analysis.workloadResults.length})`,
    { font: "F2", size: 12, rgb: "0.06 0.11 0.20" },
  );
  cursorY -= 14;

  analysis.workloadResults.forEach((res, idx) => {
    ensureSpace(58);
    drawRect(36, cursorY - 48, 540, 48, "0.97 0.98 1.00", "0.84 0.88 0.95");
    const wlName =
      res.workload.name?.trim() || `${getTaskLabel(res.workload.taskType)} #${idx + 1}`;
    drawText(46, cursorY - 15, `${idx + 1}. ${wlName}`, {
      font: "F2",
      size: 10,
      rgb: "0.06 0.11 0.20",
    });
    const costLabel =
      res.currentMonthlyCostUsd !== null && res.optimizedMonthlyCostUsd !== null
        ? `$${formatMoney(res.currentMonthlyCostUsd)} -> $${formatMoney(
            res.optimizedMonthlyCostUsd,
          )}/mo (Save $${formatMoney(res.monthlySavingsUsd)}/mo)`
        : "Unverified pricing";
    drawText(330, cursorY - 15, costLabel, {
      font: "F2",
      size: 9,
      rgb: "0.04 0.48 0.72",
    });
    drawText(
      46,
      cursorY - 29,
      `Current: ${res.currentProviderName} (${
        res.currentModel?.name ?? res.workload.model
      })  |  Recommended: ${
        res.recommendedModel
          ? `${res.recommendedModel.providerName} ${res.recommendedModel.name}`
          : res.workload.model
      }`,
      { font: "F1", size: 8.5, rgb: "0.28 0.34 0.45" },
    );
    drawText(
      46,
      cursorY - 41,
      `Task: ${getTaskLabel(res.workload.taskType)} | Quality: ${getQualityLabel(
        res.workload.qualityRequirement,
      )} | Traffic: ${res.workload.requestsPerMonth.toLocaleString()} req/mo (${
        res.workload.averageInputTokens
      } in / ${res.workload.averageOutputTokens} out)`,
      { font: "F1", size: 8.5, rgb: "0.35 0.41 0.52" },
    );
    cursorY -= 56;
  });

  // Assemble valid PDF 1.4 object table
  const objects: string[] = [];
  // 1: Catalog, 2: Pages
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");

  const pageObjNums: number[] = [];
  const nextObjNumStart = 5; // 3 = Font F1, 4 = Font F2
  for (let i = 0; i < pagesContent.length; i += 1) {
    pageObjNums.push(nextObjNumStart + i * 2);
  }

  objects.push(
    `<< /Type /Pages /Kids [${pageObjNums
      .map((n) => `${n} 0 R`)
      .join(" ")}] /Count ${pagesContent.length} >>`,
  );
  // 3: Helvetica Regular, 4: Helvetica Bold
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  pagesContent.forEach((cmds, i) => {
    const pageObj = nextObjNumStart + i * 2;
    const streamObj = pageObj + 1;
    const streamText = cmds.join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObj} 0 R >>`,
    );
    objects.push(
      `<< /Length ${streamText.length} >>\nstream\n${streamText}\nendstream`,
    );
  });

  const chunks: string[] = ["%PDF-1.4\n"];
  const offsets: number[] = [0];
  let byteLen = chunks[0].length;

  objects.forEach((body, index) => {
    const objStr = `${index + 1} 0 obj\n${body}\nendobj\n`;
    offsets.push(byteLen);
    chunks.push(objStr);
    byteLen += objStr.length;
  });

  const xrefStart = byteLen;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(xref, trailer);

  const fullStr = chunks.join("");
  const bytes = new Uint8Array(fullStr.length);
  for (let i = 0; i < fullStr.length; i += 1) {
    bytes[i] = fullStr.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function downloadTokenIqPdf(
  input: PdfReportInput,
  fileName = "TokenIQ_Report.pdf",
): { ok: boolean; bytes: Uint8Array; error?: string } {
  try {
    const bytes = buildTokenIqReportPdfBytes(input);
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    return { ok: true, bytes };
  } catch (err) {
    return {
      ok: false,
      bytes: new Uint8Array(0),
      error:
        err instanceof Error
          ? err.message
          : "Failed to generate and download PDF report.",
    };
  }
}
