
import { useMemo, useState } from "react";
import type { Workload } from "../types/workload";
import {
  analyzeAllWorkloads,
  buildCombinedRecommendedTrio,
} from "../utils/costEngine";
import {
  buildTokenIqReportPdfBytes,
  downloadTokenIqPdf,
  uint8ArrayToBase64,
} from "../utils/pdfReportGenerator";
import { type AppRoute } from "../utils/router";
import { sendReportEmailApi } from "../utils/tokeniqApi";

interface ReportPageProps {
  workloads?: Workload[];
  onNavigate: (route: AppRoute) => void;
}

interface ReportFormValues {
  fullName: string;
  mobileNumber: string;
  companyName: string;
}

interface ReportFormErrors {
  fullName?: string;
  mobileNumber?: string;
}

const RECIPIENT_EMAIL_REGEX =
  /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function validateContactFields(
  values: ReportFormValues,
): ReportFormErrors {
  const errs: ReportFormErrors = {};
  const trimmedName = values.fullName.trim();

  if (!trimmedName) {
    errs.fullName = "Full Name is required.";
  } else if (
    trimmedName.length < 2 ||
    !/[A-Za-z]/.test(trimmedName)
  ) {
    errs.fullName = "Please enter a valid full name.";
  }

  const mobile = values.mobileNumber;

  if (!mobile) {
    errs.mobileNumber = "Mobile Number is required.";
  } else if (!/^\d{10}$/.test(mobile)) {
    errs.mobileNumber =
      "Mobile Number must be exactly 10 numeric digits (no spaces, letters, or special characters).";
  }

  return errs;
}

export function ReportPage({
  workloads = [],
}: ReportPageProps) {
  const [form, setForm] = useState<ReportFormValues>({
    fullName: "",
    mobileNumber: "",
    companyName: "",
  });

  const [errors, setErrors] = useState<ReportFormErrors>({});
  const [mobileInputHint, setMobileInputHint] =
    useState<string | null>(null);

  const [pdfSuccessMsg, setPdfSuccessMsg] =
    useState<string | null>(null);
  const [pdfErrorMsg, setPdfErrorMsg] =
    useState<string | null>(null);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSuccessMsg, setEmailSuccessMsg] =
    useState<string | null>(null);
  const [emailDeliveryError, setEmailDeliveryError] =
    useState<string | null>(null);

  const analysis = useMemo(
    () => analyzeAllWorkloads(workloads),
    [workloads],
  );

  const recommendedTrio = useMemo(
    () => buildCombinedRecommendedTrio(workloads),
    [workloads],
  );

  function handleMobileChange(raw: string) {
    const hasDisallowedChars = /\D/.test(raw);
    const digitsOnly = raw.replace(/\D/g, "").slice(0, 10);

    setForm((prev) => ({
      ...prev,
      mobileNumber: digitsOnly,
    }));

    if (hasDisallowedChars) {
      setMobileInputHint(
        "Only numeric digits (0–9) are allowed for Mobile Number.",
      );
    } else {
      setMobileInputHint(null);
    }

    if (
      errors.mobileNumber &&
      /^\d{10}$/.test(digitsOnly)
    ) {
      setErrors((prev) => ({
        ...prev,
        mobileNumber: undefined,
      }));
    }
  }

  function validateBeforeAction(): boolean {
    const nextErrors = validateContactFields(form);
    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  }

  function handleSaveReport() {
    setPdfSuccessMsg(null);
    setPdfErrorMsg(null);

    if (workloads.length === 0) {
      setPdfErrorMsg(
        "No workload analysis available. Configure your workloads first.",
      );
      return;
    }

    if (!validateBeforeAction()) {
      return;
    }

    const result = downloadTokenIqPdf(
      {
        contact: {
          fullName: form.fullName.trim(),
          mobileNumber: form.mobileNumber,
          companyName: form.companyName.trim(),
        },
        workloads,
        analysis,
        recommendedTrio,
      },
      "TokenIQ_Report.pdf",
    );

    if (!result.ok) {
      setPdfErrorMsg(
        result.error ??
          "Failed to generate and download TokenIQ_Report.pdf.",
      );
      return;
    }

    setPdfSuccessMsg(
      "TokenIQ_Report.pdf has been generated and downloaded to your computer.",
    );
  }

  function handleOpenShareModal() {
    setPdfSuccessMsg(null);
    setPdfErrorMsg(null);
    setEmailSuccessMsg(null);
    setEmailDeliveryError(null);
    setEmailError(null);

    if (workloads.length === 0) {
      setPdfErrorMsg(
        "No workload analysis available to share. Configure your workloads first.",
      );
      return;
    }

    if (!validateBeforeAction()) {
      return;
    }

    setShareModalOpen(true);
  }

  async function handleSendReportEmail(
    e: React.FormEvent<HTMLFormElement>,
  ) {
    e.preventDefault();

    setEmailSuccessMsg(null);
    setEmailDeliveryError(null);

    const trimmedEmail = recipientEmail.trim();

    if (!trimmedEmail) {
      setEmailError(
        "Recipient email address is required.",
      );
      return;
    }

    if (!RECIPIENT_EMAIL_REGEX.test(trimmedEmail)) {
      setEmailError(
        "Please enter a valid recipient email address.",
      );
      return;
    }

    setEmailError(null);

    if (!validateBeforeAction()) {
      setShareModalOpen(false);
      return;
    }

    setIsSendingEmail(true);

    try {
      const pdfBytes = buildTokenIqReportPdfBytes({
        contact: {
          fullName: form.fullName.trim(),
          mobileNumber: form.mobileNumber,
          companyName: form.companyName.trim(),
        },
        workloads,
        analysis,
        recommendedTrio,
      });

      const pdfBase64 = uint8ArrayToBase64(pdfBytes);

      const response = await sendReportEmailApi({
        recipientEmail: trimmedEmail,
        contact: {
          fullName: form.fullName.trim(),
          mobileNumber: form.mobileNumber,
          companyName: form.companyName.trim(),
        },
        pdfBase64,
        fileName: "TokenIQ_Report.pdf",
        summary: {
          currentMonthlyCostUsd:
            analysis.currentCombinedMonthlyCostUsd,
          optimizedMonthlyCostUsd:
            analysis.optimizedCombinedMonthlyCostUsd,
          monthlySavingsUsd:
            analysis.potentialMonthlySavingsUsd,
          annualSavingsUsd:
            analysis.potentialAnnualSavingsUsd,
        },
      });

      setEmailSuccessMsg(
        `Report sent successfully to ${trimmedEmail} via ${response.provider}!`,
      );

      setRecipientEmail("");
    } catch (err) {
      setEmailDeliveryError(
        err instanceof Error
          ? err.message
          : "Unable to send the PDF report to the entered email address.",
      );
    } finally {
      setIsSendingEmail(false);
    }
  }

  return (
    <div className="page-shell report-page-shell">

      {/* Contact Information Only */}

      {workloads.length > 0 && (
        <div className="page-container analyze-page-container report-contact-section-wrap">

          <section
            className="report-contact-bottom-card"
            aria-labelledby="report-contact-heading"
          >

            {/* Header */}

            <div className="report-contact-header">

              <div>
                <span className="page-eyebrow">
                  SAVE OR SHARE REPORT
                </span>

                

               
              </div>

              

            </div>

            {/* Messages */}

            {pdfErrorMsg && (
              <div
                className="error-summary-banner"
                role="alert"
              >
                {pdfErrorMsg}
              </div>
            )}

            {pdfSuccessMsg && (
              <div
                className="success-summary-banner"
                role="status"
              >
                {pdfSuccessMsg}
              </div>
            )}

            {/* Contact Form */}

            <div className="report-contact-grid">

              <div className="field-group">
                <label htmlFor="report-fullname">
                  Full Name *
                </label>

                <input
                  id="report-fullname"
                  type="text"
                  value={form.fullName}
                  onChange={(e) => {
                    setForm((prev) => ({
                      ...prev,
                      fullName: e.target.value,
                    }));

                    if (errors.fullName) {
                      setErrors((prev) => ({
                        ...prev,
                        fullName: undefined,
                      }));
                    }
                  }}
                  placeholder="Enter your full name"
                  aria-invalid={Boolean(errors.fullName)}
                  required
                />

                {errors.fullName && (
                  <span className="field-error" role="alert">
                    {errors.fullName}
                  </span>
                )}
              </div>

              <div className="field-group">
                <label htmlFor="report-mobile">
                  Mobile Number * (10 digits)
                </label>

                <input
                  id="report-mobile"
                  type="tel"
                  inputMode="numeric"
                  pattern="\d{10}"
                  maxLength={10}
                  value={form.mobileNumber}
                  onChange={(e) =>
                    handleMobileChange(e.target.value)
                  }
                  placeholder="e.g. 9876543210"
                  aria-invalid={Boolean(errors.mobileNumber)}
                  required
                />

                {errors.mobileNumber && (
                  <span className="field-error" role="alert">
                    {errors.mobileNumber}
                  </span>
                )}

                {!errors.mobileNumber && mobileInputHint && (
                  <span className="field-hint-warn">
                    {mobileInputHint}
                  </span>
                )}
              </div>

              <div className="field-group">
                <label htmlFor="report-company">
                  Company Name (Optional)
                </label>

                <input
                  id="report-company"
                  type="text"
                  value={form.companyName}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      companyName: e.target.value,
                    }))
                  }
                  placeholder="Enter company name"
                />
              </div>

            </div>

            {/* Action Buttons */}

            <div className="report-action-buttons report-bottom-actions">

              <button
                type="button"
                className="btn-electric"
                onClick={handleSaveReport}
              >
                Save Report (Download PDF)
              </button>

              <button
                type="button"
                className="btn-cyan-outline"
                onClick={handleOpenShareModal}
              >
                Share Report (Email PDF)
              </button>

            </div>

          </section>
        </div>
      )}

      {/* Recipient Email Modal */}

      {shareModalOpen && (
        <div
          className="dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-heading"
        >

          <div className="confirm-dialog share-email-modal">

            <div className="share-modal-top">
              <h3 id="share-modal-heading">
                Share Report via Email
              </h3>

              <button
                type="button"
                className="sidepanel-close-btn"
                onClick={() => setShareModalOpen(false)}
                aria-label="Close Share Report dialog"
                disabled={isSendingEmail}
              >
                ✕
              </button>
            </div>

            <p>
              Enter the recipient&apos;s email address to send
              the complete TokenIQ PDF report (
              <strong>TokenIQ_Report.pdf</strong>) as an attachment.
            </p>

            {emailDeliveryError && (
              <div
                className="error-summary-banner"
                role="alert"
              >
                {emailDeliveryError}
              </div>
            )}

            {emailSuccessMsg && (
              <div
                className="success-summary-banner"
                role="status"
              >
                {emailSuccessMsg}
              </div>
            )}

            <form
              onSubmit={(e) => void handleSendReportEmail(e)}
              noValidate
              className="share-email-form"
            >

              <div className="field-group">
                <label htmlFor="share-recipient-email">
                  Recipient Email Address *
                </label>

                <input
                  id="share-recipient-email"
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => {
                    setRecipientEmail(e.target.value);

                    if (emailError) {
                      setEmailError(null);
                    }
                  }}
                  placeholder="recipient@company.com"
                  aria-invalid={Boolean(emailError)}
                  disabled={isSendingEmail}
                  required
                />

                {emailError && (
                  <span className="field-error" role="alert">
                    {emailError}
                  </span>
                )}
              </div>

              <div className="dialog-actions">

                <button
                  type="button"
                  className="btn-subtle"
                  onClick={() => setShareModalOpen(false)}
                  disabled={isSendingEmail}
                >
                  Close
                </button>

                <button
                  type="submit"
                  className="btn-electric"
                  disabled={isSendingEmail}
                >
                  {isSendingEmail
                    ? "Sending Report..."
                    : "Send Report"}
                </button>

              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
