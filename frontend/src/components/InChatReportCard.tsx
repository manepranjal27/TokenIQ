import { useState } from "react";
import {
  MODEL_TIER_LABELS,
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "../data/modelCatalog";
import type { Workload } from "../types/workload";
import type { AuthUser } from "../utils/authApi";
import type { ChatbotGeneratedReport } from "../utils/chatbotApi";
import {
  formatSavingsPercentage,
  NO_CHEAPER_MODEL_MESSAGE,
} from "../utils/costEngine";
import {
  buildTokenIqReportPdfBytes,
  downloadTokenIqPdf,
  uint8ArrayToBase64,
} from "../utils/pdfReportGenerator";
import { sendReportEmailApi } from "../utils/tokeniqApi";
import {
  KpiMetricIcon,
  ProviderLogoIcon,
  TechniqueIcon,
} from "./AnalyzeIcons";

interface InChatReportCardProps {
  report: ChatbotGeneratedReport;
  user: AuthUser;
}

const RECIPIENT_EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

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

export function InChatReportCard({ report, user }: InChatReportCardProps) {
  const { analysis, workloads, recommendedTrio } = report;

  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [shareSuccess, setShareSuccess] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  const [dateStamp] = useState(() =>
    (report.generatedAt ? new Date(report.generatedAt) : new Date())
      .toISOString()
      .slice(0, 10),
  );
  const pdfFileName = `TokenIQ_Report_${dateStamp}.pdf`;

  const savingsPct = formatSavingsPercentage(
    analysis.potentialMonthlySavingsUsd,
    analysis.currentCombinedMonthlyCostUsd,
  );

  const techniques = [
    {
      key: "downgrade" as const,
      name: "Model Downgrade",
      amount: analysis.leverTotals.modelDowngradeUsd,
      cls: "bar-downgrade",
      desc: "Selects lowest-cost verified catalog model satisfying your quality & task requirements.",
    },
    {
      key: "caching" as const,
      name: "Prompt Caching",
      amount: analysis.leverTotals.promptCachingUsd,
      cls: "bar-caching",
      desc: "Applies provider cached input read/write pricing to repeated prompt prefixes.",
    },
    {
      key: "batch" as const,
      name: "Batch Processing (24h)",
      amount: analysis.leverTotals.batchPricingUsd,
      cls: "bar-batch",
      desc: "Routes 24h-tolerant traffic to async Batch APIs without double-discounting.",
    },
    {
      key: "routing" as const,
      name: "Smart Routing",
      amount: analysis.leverTotals.smartRoutingUsd,
      cls: "bar-routing",
      desc: "Routes 35% of simple real-time queries to smaller verified eligible models.",
    },
  ];

  function handleSavePdf() {
    setSaveNotice(null);
    setSaveError(null);

    const res = downloadTokenIqPdf(
      {
        contact: {
          fullName: user.fullName,
          mobileNumber: user.email,
        },
        workloads,
        analysis,
        recommendedTrio,
        generatedAt: dateStamp,
      },
      pdfFileName,
    );

    if (!res.ok) {
      setSaveError(res.error ?? "Failed to generate and download PDF.");
      return;
    }

    setSaveNotice(`Downloaded ${pdfFileName} to your computer.`);
  }

  async function handleShareSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSending) return;

    setShareSuccess(null);
    setShareError(null);

    const trimmed = recipientEmail.trim();
    if (!trimmed) {
      setEmailError("Recipient Email Address is required.");
      return;
    }
    if (!RECIPIENT_EMAIL_REGEX.test(trimmed)) {
      setEmailError("Please enter a valid email address.");
      return;
    }
    setEmailError(null);

    setIsSending(true);
    try {
      const pdfBytes = buildTokenIqReportPdfBytes({
        contact: {
          fullName: user.fullName,
          mobileNumber: user.email,
        },
        workloads,
        analysis,
        recommendedTrio,
        generatedAt: dateStamp,
      });

      const pdfBase64 = uint8ArrayToBase64(pdfBytes);

      const response = await sendReportEmailApi({
        source: "chatbot",
        recipientEmail: trimmed,
        contact: {
          fullName: user.fullName,
        },
        pdfBase64,
        fileName: pdfFileName,
        summary: {
          currentMonthlyCostUsd: analysis.currentCombinedMonthlyCostUsd,
          optimizedMonthlyCostUsd: analysis.optimizedCombinedMonthlyCostUsd,
          monthlySavingsUsd: analysis.potentialMonthlySavingsUsd,
          annualSavingsUsd: analysis.potentialAnnualSavingsUsd,
        },
      });

      setShareSuccess(
        `Report (${pdfFileName}) sent successfully to ${trimmed} via ${response.provider}!`,
      );
      setRecipientEmail("");
      setShareOpen(false);
    } catch (err) {
      setShareError(
        err instanceof Error
          ? err.message
          : "Email delivery failed. Please check backend email configuration.",
      );
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div
      className="inchat-report-card"
      role="region"
      aria-label="TokenIQ AI Cost Optimization Report"
    >
      {/* Header */}
      <div className="inchat-report-head">
        <div>
          <span className="analysis-complete-badge">Report Generated</span>
          <h3>TokenIQ AI Cost Optimization Report</h3>
          <p>
            ID: <code>{report.reportId}</code> · Prepared for{" "}
            <strong>{user.fullName}</strong> ({workloads.length}{" "}
            {workloads.length === 1 ? "workload" : "workloads"})
          </p>
        </div>
      </div>

      {/* 1. Workload Summary & 2. Token Usage Details */}
      <div className="inchat-report-section">
        <h4>1. Workload Summary &amp; Token Usage Details</h4>
        <div className="inchat-wl-list">
          {analysis.workloadResults.map((res, idx) => (
            <div key={res.workload.id || idx} className="inchat-wl-item">
              <div className="inchat-wl-row-top">
                <strong>
                  #{idx + 1} · {getTaskLabel(res.workload.taskType)} (
                  {res.currentProviderName} ·{" "}
                  {res.currentModel?.name ?? res.workload.model})
                </strong>
                <span className="cyan-value">
                  {res.currentMonthlyCostUsd !== null
                    ? `$${formatMoney(res.currentMonthlyCostUsd)}/mo → $${formatMoney(
                        res.optimizedMonthlyCostUsd ?? res.currentMonthlyCostUsd,
                      )}/mo`
                    : "Unverified pricing"}
                </span>
              </div>
              <div className="inchat-wl-meta">
                <span>
                  Requests: {res.workload.requestsPerMonth.toLocaleString()}/mo
                </span>
                <span>
                  Monthly Input Tokens:{" "}
                  {(
                    res.workload.requestsPerMonth *
                    res.workload.averageInputTokens
                  ).toLocaleString()}
                </span>
                <span>
                  Monthly Output Tokens:{" "}
                  {(
                    res.workload.requestsPerMonth *
                    res.workload.averageOutputTokens
                  ).toLocaleString()}
                </span>
                <span>
                  Quality: {getQualityLabel(res.workload.qualityRequirement)}
                </span>
              </div>
              <p className="inchat-wl-rec">
                <strong>Recommendation:</strong>{" "}
                {res.downgradeSavingsUsd === 0 &&
                res.pricingStatus === "verified"
                  ? NO_CHEAPER_MODEL_MESSAGE
                  : res.recommendationReason}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Current Cost Analysis & 6. Estimated Savings (4 KPI Cards) */}
      <div className="inchat-report-section">
        <h4>2. Current Cost Analysis &amp; Estimated Savings</h4>
        <div className="inchat-kpi-grid">
          <article className="analyze-kpi-card kpi-accent-coral">
            <div className="kpi-card-top-row">
              <span className="kpi-label">Current Monthly</span>
              <div className="kpi-icon-badge icon-coral">
                <KpiMetricIcon variant="current" />
              </div>
            </div>
            <strong className="kpi-metric-value">
              ${formatMoney(analysis.currentCombinedMonthlyCostUsd)}
            </strong>
          </article>

          <article className="analyze-kpi-card kpi-accent-cyan">
            <div className="kpi-card-top-row">
              <span className="kpi-label">Optimized Monthly</span>
              <div className="kpi-icon-badge icon-cyan">
                <KpiMetricIcon variant="optimized" />
              </div>
            </div>
            <strong className="kpi-metric-value cyan-value">
              ${formatMoney(analysis.optimizedCombinedMonthlyCostUsd)}
            </strong>
          </article>

          <article className="analyze-kpi-card kpi-accent-emerald">
            <div className="kpi-card-top-row">
              <span className="kpi-label">Monthly Savings</span>
              <div className="kpi-icon-badge icon-emerald">
                <KpiMetricIcon variant="monthly" />
              </div>
            </div>
            <strong className="kpi-metric-value emerald-value">
              ${formatMoney(analysis.potentialMonthlySavingsUsd)} ({savingsPct}%)
            </strong>
          </article>

          <article className="analyze-kpi-card kpi-accent-purple">
            <div className="kpi-card-top-row">
              <span className="kpi-label">Annual Savings</span>
              <div className="kpi-icon-badge icon-purple">
                <KpiMetricIcon variant="annual" />
              </div>
            </div>
            <strong className="kpi-metric-value purple-value">
              ${formatMoney(analysis.potentialAnnualSavingsUsd)}
            </strong>
          </article>
        </div>
      </div>

      {/* 4. Model Comparison */}
      {recommendedTrio.length > 0 && (
        <div className="inchat-report-section">
          <h4>3. Model Comparison &amp; Recommendations</h4>
          <div className="inchat-trio-grid">
            {recommendedTrio.map((card) => (
              <div
                key={card.role}
                className={`trio-model-card role-${card.role}`}
              >
                <div className="trio-card-header">
                  <div className="trio-provider-brand">
                    <span className="trio-logo-box">
                      <ProviderLogoIcon providerId={card.providerId} />
                    </span>
                    <div>
                      <span className="trio-provider-name">
                        {card.providerName}
                      </span>
                      <h3>{card.modelName}</h3>
                    </div>
                  </div>
                  <span className={`trio-role-badge badge-${card.role}`}>
                    {card.badgeLabel}
                  </span>
                </div>
                <div className="trio-cost-row">
                  <strong className="trio-cost-value">
                    {card.monthlyCostUsd !== null
                      ? `$${formatMoney(card.monthlyCostUsd)}/mo`
                      : "Not Available"}
                  </strong>
                  <span className="tier-badge tier-mid-tier">
                    {card.qualityTier === "unverified"
                      ? "Unverified"
                      : MODEL_TIER_LABELS[card.qualityTier]}
                  </span>
                </div>
                <p className="trio-explanation">{card.explanation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Cost Optimization Recommendations & Breakdown + 7. Final Analysis */}
      <div className="inchat-report-section">
        <h4>4. Cost Optimization Breakdown &amp; Final Analysis</h4>
        <div className="chart-bars">
          {techniques.map((tech) => {
            const contribution = formatSavingsPercentage(
              tech.amount,
              analysis.potentialMonthlySavingsUsd,
            );
            const pct =
              analysis.potentialMonthlySavingsUsd > 0 && tech.amount > 0
                ? Math.min(
                    100,
                    Math.max(
                      1,
                      (tech.amount / analysis.potentialMonthlySavingsUsd) * 100,
                    ),
                  )
                : 0;
            return (
              <div key={tech.key} className="chart-row">
                <div className="chart-row-meta">
                  <span className="chart-label-with-dot">
                    <TechniqueIcon technique={tech.key} />
                    {tech.name}
                  </span>
                  <strong>
                    ${formatMoney(tech.amount)}/mo ({contribution}%)
                  </strong>
                </div>
                <div className="chart-track">
                  <div
                    className={`chart-fill ${tech.cls}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <p className="inchat-final-analysis">
          <strong>Final Analysis:</strong> Moving from{" "}
          <strong>${formatMoney(analysis.currentCombinedMonthlyCostUsd)}/mo</strong>{" "}
          to{" "}
          <strong className="cyan-value">
            ${formatMoney(analysis.optimizedCombinedMonthlyCostUsd)}/mo
          </strong>{" "}
          saves{" "}
          <strong className="emerald-value">
            ${formatMoney(analysis.potentialMonthlySavingsUsd)}/mo ($
            {formatMoney(analysis.potentialAnnualSavingsUsd)}/year)
          </strong>{" "}
          under your quality constraints.
        </p>
      </div>

      {/* Save Report / Share Report Actions */}
      {saveError && (
        <div className="error-summary-banner" role="alert">
          {saveError}
        </div>
      )}
      {saveNotice && (
        <div className="success-summary-banner" role="status">
          {saveNotice}
        </div>
      )}
      {shareSuccess && (
        <div className="success-summary-banner" role="status">
          {shareSuccess}
        </div>
      )}
      {shareError && !shareOpen && (
        <div className="error-summary-banner" role="alert">
          {shareError}
        </div>
      )}

      <div className="inchat-report-actions">
        <button
          type="button"
          className="btn-electric"
          onClick={handleSavePdf}
        >
          Save Report (Download PDF)
        </button>

        <button
          type="button"
          className="btn-cyan-outline"
          onClick={() => {
            setShareOpen((prev) => !prev);
            setShareError(null);
            setEmailError(null);
          }}
        >
          Share Report (Email PDF)
        </button>
      </div>

      {/* In-Chat Email Share Interface */}
      {shareOpen && (
        <form
          className="inchat-share-panel"
          onSubmit={(e) => void handleShareSubmit(e)}
          noValidate
        >
          <h5>Share Generated PDF Report via Email</h5>
          {shareError && (
            <div className="error-summary-banner" role="alert">
              {shareError}
            </div>
          )}
          <div className="field-group">
            <label htmlFor={`share-email-${report.reportId}`}>
              Recipient Email Address *
            </label>
            <input
              id={`share-email-${report.reportId}`}
              type="email"
              value={recipientEmail}
              onChange={(e) => {
                setRecipientEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              placeholder="colleague@company.com"
              disabled={isSending}
              required
            />
            {emailError && (
              <span className="field-error" role="alert">
                {emailError}
              </span>
            )}
          </div>
          <div className="inchat-share-btns">
            <button
              type="button"
              className="btn-subtle"
              disabled={isSending}
              onClick={() => {
                setShareOpen(false);
                setEmailError(null);
                setShareError(null);
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-electric"
              disabled={isSending}
            >
              {isSending ? "Sending PDF..." : "Share"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
