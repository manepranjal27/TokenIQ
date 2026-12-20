import { useEffect, useState } from "react";
import {
  CATALOG_LAST_VERIFIED_DATE,
  type DiscoveredModelEntry,
  mergeDiscoveredModels,
  MODEL_TIER_LABELS,
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "../data/modelCatalog";
import type { Workload } from "../types/workload";
import {
  analyzeAllWorkloads,
  buildCombinedRecommendedTrio,
  findEligibleModelsForWorkload,
  formatSavingsPercentage,
  NO_ELIGIBLE_MODELS_MESSAGE,
  type CombinedCostAnalysis,
  type OptimizationStepBreakdown,
} from "../utils/costEngine";
import { type AppRoute, navigateToRoute } from "../utils/router";
import {
  KpiMetricIcon,
  ProviderLogoIcon,
  TechniqueIcon,
} from "./AnalyzeIcons";

interface ResultsPageProps {
  workloads: Workload[];
  onNavigate: (route: AppRoute) => void;
  isReportMode?: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface DiscoveryState {
  loading: boolean;
  checkedAt: string | null;
  liveDiscoveryEnabled: boolean;
  liveProviders: string[];
  message: string;
  discoveredModels: DiscoveredModelEntry[];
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

function getWorkloadDisplayName(workload: Workload, index: number): string {
  if (workload.name && workload.name.trim()) {
    return workload.name.trim();
  }
  return `${getTaskLabel(workload.taskType)} (Workload #${index + 1})`;
}

function formatWorkloadListSummary(workloads: Workload[]): string {
  const names = workloads.map((w) =>
    w.name && w.name.trim() ? w.name.trim() : getTaskLabel(w.taskType),
  );
  if (names.length === 0) return "";
  if (names.length === 1) {
    return `Complete analysis for your 1 workload: ${names[0]}.`;
  }
  if (names.length === 2) {
    return `Complete analysis for your 2 workloads: ${names[0]} & ${names[1]}.`;
  }
  return `Complete analysis for your ${names.length} workloads: ${names
    .slice(0, -1)
    .join(", ")} & ${names[names.length - 1]}.`;
}

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ResultsPage({
  workloads,
  onNavigate,
  isReportMode = false,
}: ResultsPageProps) {
  const [analysisNonce, setAnalysisNonce] = useState(0);
  const [alertEmail, setAlertEmail] = useState("");
  const [alertError, setAlertError] = useState<string | null>(null);
  const [alertSaved, setAlertSaved] = useState(false);

  const [discovery, setDiscovery] = useState<DiscoveryState>({
    loading: false,
    checkedAt: null,
    liveDiscoveryEnabled: false,
    liveProviders: [],
    message: `Using verified catalog snapshot (${CATALOG_LAST_VERIFIED_DATE}).`,
    discoveredModels: [],
  });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/models/discover")
      .then((res) => {
        if (!res.ok) throw new Error("Discovery endpoint error");
        return res.json() as Promise<{
          checkedAt?: string;
          liveDiscoveryEnabled?: boolean;
          liveProviders?: string[];
          message?: string;
          discoveredModels?: DiscoveredModelEntry[];
        }>;
      })
      .then((data) => {
        if (cancelled) return;
        setDiscovery({
          loading: false,
          checkedAt: data.checkedAt ?? new Date().toISOString(),
          liveDiscoveryEnabled: Boolean(data.liveDiscoveryEnabled),
          liveProviders: data.liveProviders ?? [],
          message:
            data.message ??
            `Checked catalog (${CATALOG_LAST_VERIFIED_DATE}).`,
          discoveredModels: data.discoveredModels ?? [],
        });
      })
      .catch(() => {
        if (cancelled) return;
        setDiscovery((prev) => ({
          ...prev,
          loading: false,
          message: `Verified catalog snapshot active (${CATALOG_LAST_VERIFIED_DATE}).`,
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [analysisNonce]);

  const effectiveCatalog = mergeDiscoveredModels(discovery.discoveredModels);
  const analysis: CombinedCostAnalysis = analyzeAllWorkloads(
    workloads,
    effectiveCatalog,
  );
  const recommendedTrio = buildCombinedRecommendedTrio(
    workloads,
    effectiveCatalog,
  );

  function goTo(route: AppRoute) {
    onNavigate(route);
    navigateToRoute(route);
  }

  function handleSaveToReport() {
    goTo("report");
  }

  function handleAlertSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = alertEmail.trim();
    if (!EMAIL_REGEX.test(trimmed)) {
      setAlertError("Please enter a valid email address.");
      setAlertSaved(false);
      return;
    }
    setAlertError(null);
    setAlertSaved(true);
    setAlertEmail("");
  }

  const isSingleWorkload = workloads.length === 1;
  const singleWorkloadName = isSingleWorkload
    ? getWorkloadDisplayName(workloads[0], 0)
    : "";

  const combinedSavingsPct = formatSavingsPercentage(
    analysis.potentialMonthlySavingsUsd,
    analysis.currentCombinedMonthlyCostUsd,
  );

  const singleEligible = isSingleWorkload
    ? findEligibleModelsForWorkload(workloads[0], effectiveCatalog)
    : [];
  const allTrioUnavailable = recommendedTrio.every((c) => !c.available);
  const shownTrioIds = new Set(
    recommendedTrio.filter((c) => c.available).map((c) => c.modelId),
  );
  const extraEligible = singleEligible
    .filter((c) => !shownTrioIds.has(c.model.id))
    .slice(0, 3);

  const getStageZeroReason = (
    stepKey: OptimizationStepBreakdown["key"],
    fallbackDesc: string,
  ): string => {
    const reasons = analysis.workloadResults
      .map((r) => r.steps.find((s) => s.key === stepKey)?.explanation)
      .filter((msg): msg is string => Boolean(msg));
    if (reasons.length === 0) return fallbackDesc;
    return Array.from(new Set(reasons)).slice(0, 2).join(" ");
  };

  const techniques: Array<{
    key: "downgrade" | "caching" | "batch" | "routing";
    stepKey: OptimizationStepBreakdown["key"];
    name: string;
    description: string;
    savingsUsd: number;
    contributionPct: string;
    colorClass: string;
    workloads: string[];
  }> = [
    {
      key: "downgrade",
      stepKey: "model-downgrade",
      name: "Model Downgrade",
      description:
        analysis.leverTotals.modelDowngradeUsd > 0
          ? "Switches eligible traffic to a lower-cost verified catalog model meeting your Task Type and Quality Requirement."
          : getStageZeroReason(
              "model-downgrade",
              "No cheaper suitable model found for your quality requirements.",
            ),
      savingsUsd: analysis.leverTotals.modelDowngradeUsd,
      contributionPct: formatSavingsPercentage(
        analysis.leverTotals.modelDowngradeUsd,
        analysis.potentialMonthlySavingsUsd,
      ),
      colorClass: "tech-accent-blue",
      workloads: analysis.workloadResults
        .filter((r) => r.downgradeSavingsUsd > 0)
        .map((r) => {
          const i = workloads.findIndex((w) => w.id === r.workload.id);
          return `${getWorkloadDisplayName(r.workload, i)} (−$${formatMoney(r.downgradeSavingsUsd)}/mo)`;
        }),
    },
    {
      key: "caching",
      stepKey: "prompt-caching",
      name: "Prompt Caching",
      description:
        analysis.leverTotals.promptCachingUsd > 0
          ? "Applies provider cache read and cache-write rates to repeated system/RAG prompt prefixes across monthly requests."
          : getStageZeroReason(
              "prompt-caching",
              "Prompt caching did not apply ($0.00): either repeated prefix is 0% or selected model lacks cached input pricing.",
            ),
      savingsUsd: analysis.leverTotals.promptCachingUsd,
      contributionPct: formatSavingsPercentage(
        analysis.leverTotals.promptCachingUsd,
        analysis.potentialMonthlySavingsUsd,
      ),
      colorClass: "tech-accent-cyan",
      workloads: analysis.workloadResults
        .filter((r) => r.cachingSavingsUsd > 0)
        .map((r) => {
          const i = workloads.findIndex((w) => w.id === r.workload.id);
          return `${getWorkloadDisplayName(r.workload, i)} (−$${formatMoney(r.cachingSavingsUsd)}/mo)`;
        }),
    },
    {
      key: "batch",
      stepKey: "batch-pricing",
      name: "Batch Processing",
      description:
        analysis.leverTotals.batchPricingUsd > 0
          ? "Routes requests tolerant of up to 24 hours async queuing through provider Batch APIs without double-discounting caches."
          : getStageZeroReason(
              "batch-pricing",
              "Batch processing did not apply ($0.00): either 0% requests tolerate 24h wait or selected model lacks a Batch API.",
            ),
      savingsUsd: analysis.leverTotals.batchPricingUsd,
      contributionPct: formatSavingsPercentage(
        analysis.leverTotals.batchPricingUsd,
        analysis.potentialMonthlySavingsUsd,
      ),
      colorClass: "tech-accent-emerald",
      workloads: analysis.workloadResults
        .filter((r) => r.batchSavingsUsd > 0)
        .map((r) => {
          const i = workloads.findIndex((w) => w.id === r.workload.id);
          return `${getWorkloadDisplayName(r.workload, i)} (−$${formatMoney(r.batchSavingsUsd)}/mo)`;
        }),
    },
    {
      key: "routing",
      stepKey: "smart-routing",
      name: "Smart Routing",
      description:
        analysis.leverTotals.smartRoutingUsd > 0
          ? "Routes low-complexity real-time queries (35% split, excluding already-batched traffic) to a smaller eligible verified model."
          : getStageZeroReason(
              "smart-routing",
              "Smart routing did not yield extra savings ($0.00): either 100% traffic is batched or active model is already lowest cost.",
            ),
      savingsUsd: analysis.leverTotals.smartRoutingUsd,
      contributionPct: formatSavingsPercentage(
        analysis.leverTotals.smartRoutingUsd,
        analysis.potentialMonthlySavingsUsd,
      ),
      colorClass: "tech-accent-purple",
      workloads: analysis.workloadResults
        .filter((r) => r.smartRoutingSavingsUsd > 0)
        .map((r) => {
          const i = workloads.findIndex((w) => w.id === r.workload.id);
          return `${getWorkloadDisplayName(r.workload, i)} (−$${formatMoney(r.smartRoutingSavingsUsd)}/mo)`;
        }),
    },
  ];

  // Always display all 4 sequential optimization stages so any $0 stage clearly shows its actual reason
  const techniquesToDisplay = techniques;

  return (
    <div className={isReportMode ? "report-analysis-embedded" : "page-shell"}>
      <div className="page-container analyze-page-container">
        {/* Header Row */}
        <div className="page-header-row">
          <div>
            <div className="analysis-status-row">
              {isReportMode && (
                <span className="page-eyebrow" style={{ marginRight: 6 }}>
                  PAGE 4 · REPORT &amp; SHARE
                </span>
              )}
              <span className="analysis-complete-badge">Analysis Complete</span>
              <span className="verification-inline-chip">
                {analysis.dataVerificationStatus === "all-verified"
                  ? "Verified Catalog Rates"
                  : analysis.dataVerificationStatus === "partial"
                    ? "Partial Rate Verification"
                    : "Unverified Pricing"}
              </span>
            </div>
            <h1>
              {isReportMode ? "AI Cost Optimization Report" : "Your AI Cost Analysis"}
            </h1>
            <p>
              {workloads.length > 0
                ? formatWorkloadListSummary(workloads)
                : "Configure your AI workloads on the Configure page to run a deterministic TokenIQ cost analysis."}
            </p>
          </div>

          <div className="page-header-actions">
            {isReportMode ? (
              <button
                type="button"
                className="btn-subtle"
                onClick={() => goTo("results")}
              >
                ← Back to Analyze
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-subtle"
                  onClick={() => goTo("configure")}
                >
                  ← Edit Workloads
                </button>
                <button
                  type="button"
                  className="btn-cyan-outline"
                  onClick={() => {
                    setDiscovery((prev) => ({ ...prev, loading: true }));
                    setAnalysisNonce((n) => n + 1);
                  }}
                  disabled={discovery.loading}
                >
                  {discovery.loading ? "Refreshing..." : "Re-run Analysis"}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Verification Status Bar */}
        <div className="verification-status-bar" role="status">
          <span
            className={`verification-pill ${
              analysis.dataVerificationStatus === "all-verified"
                ? "verified"
                : "partial"
            }`}
          >
            {analysis.dataVerificationStatus === "all-verified"
              ? "All Pricing Verified"
              : analysis.dataVerificationStatus === "partial"
                ? "Partial Verification (Some Unverified)"
                : "Unverified Pricing"}
          </span>
          <span className="verification-text">
            {discovery.message} · Catalog verified:{" "}
            <strong>{CATALOG_LAST_VERIFIED_DATE}</strong>
          </span>
        </div>

        {workloads.length === 0 ? (
          <div className="empty-workloads-card">
            <h2>No workloads submitted yet</h2>
            <p>
              Enter your workload details on the Workload Configuration page or
              use the TokenIQ AI Chatbot on the home page to generate your cost
              analysis.
            </p>
            <div className="empty-actions">
              <button
                type="button"
                className="btn-electric"
                onClick={() => goTo("configure")}
              >
                Configure Workloads
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* A. Four Colorful Dark KPI Cards in One Row */}
            <section
              className="analyze-kpi-row"
              aria-label={
                isSingleWorkload
                  ? `${singleWorkloadName} cost summary`
                  : "Combined cost summary"
              }
            >
              <article className="analyze-kpi-card kpi-accent-coral">
                <div className="kpi-card-top-row">
                  <span className="kpi-label">
                    {isSingleWorkload
                      ? "Current Monthly Cost"
                      : "Total Current Monthly Cost"}
                  </span>
                  <div className="kpi-icon-badge icon-coral">
                    <KpiMetricIcon variant="current" />
                  </div>
                </div>
                <strong className="kpi-metric-value">
                  ${formatMoney(analysis.currentCombinedMonthlyCostUsd)}
                </strong>
                <span className="kpi-footnote">
                  USD / month (
                  {isSingleWorkload
                    ? getTaskLabel(workloads[0].taskType)
                    : `${analysis.totalWorkloads} workloads`}
                  )
                </span>
              </article>

              <article className="analyze-kpi-card kpi-accent-cyan">
                <div className="kpi-card-top-row">
                  <span className="kpi-label">
                    {isSingleWorkload
                      ? "Optimized Monthly Cost"
                      : "Total Optimized Monthly Cost"}
                  </span>
                  <div className="kpi-icon-badge icon-cyan">
                    <KpiMetricIcon variant="optimized" />
                  </div>
                </div>
                <strong className="kpi-metric-value cyan-value">
                  ${formatMoney(analysis.optimizedCombinedMonthlyCostUsd)}
                </strong>
                <span className="kpi-footnote">
                  USD / month after sequential levers
                </span>
              </article>

              <article className="analyze-kpi-card kpi-accent-emerald">
                <div className="kpi-card-top-row">
                  <span className="kpi-label">
                    {isSingleWorkload
                      ? "Monthly Savings"
                      : "Total Monthly Savings"}
                  </span>
                  <div className="kpi-icon-badge icon-emerald">
                    <KpiMetricIcon variant="monthly" />
                  </div>
                </div>
                <strong className="kpi-metric-value emerald-value">
                  ${formatMoney(analysis.potentialMonthlySavingsUsd)}
                </strong>
                <span className="kpi-footnote">
                  <span className="kpi-pct-chip">{combinedSavingsPct}% saved</span>{" "}
                  per month
                </span>
              </article>

              <article className="analyze-kpi-card kpi-accent-purple">
                <div className="kpi-card-top-row">
                  <span className="kpi-label">
                    {isSingleWorkload
                      ? "Annual Savings"
                      : "Total Annual Savings"}
                  </span>
                  <div className="kpi-icon-badge icon-purple">
                    <KpiMetricIcon variant="annual" />
                  </div>
                </div>
                <strong className="kpi-metric-value purple-value">
                  ${formatMoney(analysis.potentialAnnualSavingsUsd)}
                </strong>
                <span className="kpi-footnote">
                  Projected 12-month savings
                </span>
              </article>
            </section>

            {/* B. Recommended AI Models (3-Card Arrangement: Lowest Cost, Best Match, High Capability) */}
            <section
              className="recommended-trio-section"
              aria-labelledby="recommended-trio-heading"
            >
              <div className="section-heading-row">
                <div>
                  <h2 id="recommended-trio-heading" className="section-subhead">
                    Recommended AI Models
                  </h2>
                  <p className="section-subcopy">
                    {allTrioUnavailable
                      ? NO_ELIGIBLE_MODELS_MESSAGE
                      : isSingleWorkload
                        ? `${singleEligible.length} verified ${
                            singleEligible.length === 1 ? "model qualifies" : "models qualify"
                          } for ${singleWorkloadName} (${getQualityLabel(workloads[0].qualityRequirement)}).${
                            extraEligible.length > 0
                              ? ` Other eligible models: ${extraEligible
                                  .map(
                                    (c) =>
                                      `${c.model.name} ($${formatMoney(c.monthlyCostUsd)}/mo)`,
                                  )
                                  .join(", ")}.`
                              : ""
                          }`
                        : `Dynamic verified model recommendations aggregated across your ${analysis.totalWorkloads} submitted workloads.`}
                  </p>
                </div>
              </div>

              <div className="recommended-trio-grid">
                {recommendedTrio.map((card) => (
                  <article
                    key={card.role}
                    className={`trio-model-card role-${card.role} ${
                      !card.available ? "trio-unavailable" : ""
                    }`}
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
                      <div>
                        <span className="trio-cost-label">Monthly Cost</span>
                        <strong className="trio-cost-value">
                          {card.monthlyCostUsd !== null
                            ? `$${formatMoney(card.monthlyCostUsd)}`
                            : "Not Available"}
                        </strong>
                        {card.monthlyCostUsd !== null && (
                          <span className="trio-cost-period">/ month</span>
                        )}
                      </div>
                      <span className="tier-badge tier-mid-tier">
                        {card.qualityTier === "unverified"
                          ? "Unverified"
                          : MODEL_TIER_LABELS[card.qualityTier]}
                      </span>
                    </div>

                    <p className="trio-explanation">{card.explanation}</p>

                    <a
                      href={card.evidenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="evidence-link"
                    >
                      Model Benchmark &amp; Source ↗
                    </a>
                  </article>
                ))}
              </div>
            </section>

            {/* C. Optimization Techniques & D. Savings Breakdown (Side-by-Side Structured Dashboard Grid) */}
            <div className="analyze-split-grid">
              {/* C. Optimization Techniques */}
              <section
                className="techniques-panel-card"
                aria-labelledby="techniques-heading"
              >
                <div className="panel-heading-block">
                  <h2 id="techniques-heading" className="section-subhead">
                    Optimization Techniques
                  </h2>
                  <p className="section-subcopy">
                    Non-overlapping techniques triggered by your submitted workload parameters.
                  </p>
                </div>

                <div className="techniques-stack">
                  {techniquesToDisplay.map((tech) => (
                    <article
                      key={tech.key}
                      className={`technique-card ${tech.colorClass}`}
                    >
                      <div className="technique-card-top">
                        <div className="technique-title-group">
                          <span className={`technique-icon-box ${tech.colorClass}`}>
                            <TechniqueIcon technique={tech.key} />
                          </span>
                          <h3>{tech.name}</h3>
                        </div>
                        <div className="technique-metrics-pills">
                          <span
                            className={`technique-impact ${
                              tech.savingsUsd > 0 ? "positive" : "neutral"
                            }`}
                          >
                            {tech.savingsUsd > 0
                              ? `−$${formatMoney(tech.savingsUsd)}/mo`
                              : "$0.00/mo"}
                          </span>
                          <span className="technique-pct-pill">
                            {tech.contributionPct}% share
                          </span>
                        </div>
                      </div>
                      <p>{tech.description}</p>
                      {tech.workloads.length > 0 && (
                        <div className="technique-workloads">
                          {tech.workloads.map((label) => (
                            <span key={label} className="technique-wl-pill">
                              {label}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>

              {/* D. Savings Breakdown Chart */}
              <section
                className="savings-chart-card analyze-chart-panel"
                aria-labelledby="savings-chart-heading"
              >
                <div className="chart-header">
                  <div>
                    <h2 id="savings-chart-heading">Savings Breakdown</h2>
                    <p>
                      {isSingleWorkload
                        ? `Calculated strictly for ${singleWorkloadName}: `
                        : `Combined sequential totals across ${analysis.totalWorkloads} workloads: `}
                      <strong>
                        ${formatMoney(analysis.currentCombinedMonthlyCostUsd)}/mo
                      </strong>{" "}
                      →{" "}
                      <strong className="cyan-value">
                        ${formatMoney(analysis.optimizedCombinedMonthlyCostUsd)}/mo
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="chart-bars">
                  {[
                    {
                      label: "Model Downgrade",
                      amount: analysis.leverTotals.modelDowngradeUsd,
                      cls: "bar-downgrade",
                      dotCls: "dot-downgrade",
                    },
                    {
                      label: "Prompt Caching",
                      amount: analysis.leverTotals.promptCachingUsd,
                      cls: "bar-caching",
                      dotCls: "dot-caching",
                    },
                    {
                      label: "Batch Processing (24h)",
                      amount: analysis.leverTotals.batchPricingUsd,
                      cls: "bar-batch",
                      dotCls: "dot-batch",
                    },
                    {
                      label: "Smart Routing (35% Easy)",
                      amount: analysis.leverTotals.smartRoutingUsd,
                      cls: "bar-routing",
                      dotCls: "dot-routing",
                    },
                  ].map((bar) => {
                    const shareOfSavings = formatSavingsPercentage(
                      bar.amount,
                      analysis.potentialMonthlySavingsUsd,
                    );
                    const pct =
                      analysis.potentialMonthlySavingsUsd > 0 && bar.amount > 0
                        ? Math.min(
                            100,
                            Math.max(
                              1,
                              (bar.amount / analysis.potentialMonthlySavingsUsd) *
                                100,
                            ),
                          )
                        : 0;
                    return (
                      <div key={bar.label} className="chart-row">
                        <div className="chart-row-meta">
                          <span className="chart-label-with-dot">
                            <span className={`chart-color-dot ${bar.dotCls}`} />
                            {bar.label}
                          </span>
                          <strong>
                            ${formatMoney(bar.amount)}/mo ({shareOfSavings}%)
                          </strong>
                        </div>
                        <div className="chart-track chart-track-lg">
                          <div
                            className={`chart-fill ${bar.cls}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="committed-separate-box">
                  <div>
                    <span className="assumed-badge">
                      SEPARATE ASSUMED DISCOUNT (20%)
                    </span>
                    <strong>
                      Committed Capacity Assumption: −$
                      {formatMoney(
                        analysis.leverTotals.committedCapacityAssumedUsd,
                      )}
                      /mo
                    </strong>
                    <p>
                      Assumed 20% discount applied to remaining post-routing
                      spend ($
                      {formatMoney(analysis.optimizedCombinedMonthlyCostUsd)} → $
                      {formatMoney(analysis.postCommittedCapacityMonthlyCostUsd)}
                      /mo), kept separate from list-price savings.
                    </p>
                  </div>
                </div>
              </section>
            </div>

            {/* High Volume / Low Volume Notices */}
            {analysis.surfaceMeterlineBanner && (
              <section
                className="meterline-banner"
                aria-label="Enterprise committed capacity tier"
              >
                <div>
                  <span className="meterline-tag">
                    HIGH-VOLUME SAVINGS TIER (&gt;$1,000/MO)
                  </span>
                  <h2>High-Spend Committed-Capacity Potential</h2>
                  <p>
                    Your workloads show{" "}
                    <strong>
                      ${formatMoney(analysis.potentialMonthlySavingsUsd)}/month
                    </strong>{" "}
                    in list-price optimizations, plus an assumed 20% committed
                    capacity discount (−$
                    {formatMoney(
                      analysis.leverTotals.committedCapacityAssumedUsd,
                    )}
                    /month).
                  </p>
                </div>
              </section>
            )}

            {analysis.offerPriceAlertSignup && (
              <section
                className="efficient-alert-banner"
                aria-label="Price change alert signup"
              >
                <div className="efficient-copy">
                  <span className="page-eyebrow">COST-EFFICIENT SETUP</span>
                  <h2>
                    {analysis.potentialMonthlySavingsUsd < 1
                      ? "Your current setup is already cost-efficient."
                      : `Modest savings available ($${formatMoney(analysis.potentialMonthlySavingsUsd)}/mo).`}
                  </h2>
                  <p>
                    Under your quality requirements, major list-price reductions
                    are limited. Sign up for TokenIQ price-change alerts when
                    providers cut rates in your tier.
                  </p>
                </div>

                <form className="alert-signup-form" onSubmit={handleAlertSubmit}>
                  <label htmlFor="price-alert-email" className="visually-hidden">
                    Email for price-change alerts
                  </label>
                  <input
                    id="price-alert-email"
                    type="email"
                    value={alertEmail}
                    onChange={(e) => {
                      setAlertEmail(e.target.value);
                      if (alertError) setAlertError(null);
                    }}
                    placeholder="you@company.com"
                  />
                  <button type="submit" className="btn-cyan-outline">
                    Notify Me
                  </button>
                </form>
                {alertError && (
                  <p className="field-error" role="alert">
                    {alertError}
                  </p>
                )}
                {alertSaved && (
                  <p className="notice-inline-success" role="status">
                    Subscribed! Your alert address was recorded for this session.
                  </p>
                )}
              </section>
            )}

            {/* E. Bottom Full-Width Purple Gradient Savings Banner */}
            <section
              className="purple-savings-banner"
              aria-label="Annual savings report action"
            >
              <div className="purple-banner-left">
                <div>
                  <span className="purple-banner-eyebrow">
                    OPTIMIZATION SUMMARY
                  </span>
                  <h2>
                    Save up to ${formatMoney(analysis.potentialAnnualSavingsUsd)}{" "}
                    per year
                  </h2>
                  <p>
                    {isSingleWorkload
                      ? `Based on your ${singleWorkloadName} workload (${combinedSavingsPct}% estimated monthly cost reduction).`
                      : `Combined annual projection across your ${analysis.totalWorkloads} submitted workloads (${combinedSavingsPct}% overall reduction).`}
                  </p>
                </div>
              </div>

              {!isReportMode && (
                <button
                  type="button"
                  className="purple-report-btn"
                  onClick={handleSaveToReport}
                >
                  Save &amp; Share Report →
                </button>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
