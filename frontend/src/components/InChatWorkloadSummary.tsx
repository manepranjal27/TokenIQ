import { useState } from "react";
import {
  getModelById,
  getModelsByProvider,
  getProviderById,
  MODEL_CATALOG,
  MODEL_TIER_LABELS,
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "../data/modelCatalog";
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadDraft,
} from "../types/workload";
import {
  draftsToValidatedWorkloads,
  getMissingDraftFields,
  validateDraft,
} from "../utils/workloadAssistantEngine";

interface InChatWorkloadSummaryProps {
  drafts: WorkloadDraft[];
  confirmed: boolean;
  confirmedNotice: string | null;
  onUpdateDraft: (id: string, patch: Partial<WorkloadDraft>) => void;
  onRemoveDraft: (id: string) => void;
  onConfirm: () => boolean;
}

export function InChatWorkloadSummary({
  drafts,
  confirmed,
  confirmedNotice,
  onUpdateDraft,
  onRemoveDraft,
  onConfirm,
}: InChatWorkloadSummaryProps) {
  const [editingIds, setEditingIds] = useState<Record<string, boolean>>({});
  const [showValidation, setShowValidation] = useState(false);

  if (drafts.length === 0) return null;

  const check = draftsToValidatedWorkloads(drafts);

  function toggleEdit(id: string) {
    setEditingIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleNumericChange(
    id: string,
    field:
      | "requestsPerMonth"
      | "averageInputTokens"
      | "averageOutputTokens"
      | "repeatedPrefixPercentage"
      | "batchPercentage",
    raw: string,
  ) {
    const trimmed = raw.trim();
    if (trimmed === "") {
      onUpdateDraft(id, { [field]: null });
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      onUpdateDraft(id, { [field]: parsed });
    }
  }

  function handleConfirmClick() {
    setShowValidation(true);
    onConfirm();
  }

  return (
    <div
      className="inchat-summary-box"
      aria-label="Extracted workloads in conversation"
    >
      <div className="inchat-summary-head">
        <span>Extracted Workloads ({drafts.length})</span>
        {confirmed ? (
          <span className="inchat-status-pill confirmed">Confirmed &amp; Saved</span>
        ) : check.valid ? (
          <span className="inchat-status-pill ready">Ready to Confirm</span>
        ) : (
          <span className="inchat-status-pill incomplete">Needs Details</span>
        )}
      </div>

      <div className="inchat-drafts-list">
        {drafts.map((draft, idx) => {
          const isEditing = Boolean(editingIds[draft.id]);
          const errors = validateDraft(draft);
          const missing = getMissingDraftFields(draft);
          const provider = draft.provider
            ? getProviderById(draft.provider)
            : null;
          const models = draft.provider
            ? getModelsByProvider(draft.provider)
            : [];
          const model =
            draft.provider && draft.model
              ? getModelById(draft.provider, draft.model)
              : null;

          const taskLabel =
            TASK_TYPE_OPTIONS.find((t) => t.value === draft.taskType)?.label ??
            "Missing";
          const qualityLabel =
            QUALITY_REQUIREMENT_OPTIONS.find(
              (q) => q.value === draft.qualityRequirement,
            )?.label ?? "Missing";

          return (
            <div key={draft.id} className="inchat-draft-item">
              <div className="inchat-draft-top">
                <strong>
                  Workload #{idx + 1} · {provider?.name ?? "Provider?"} ·{" "}
                  {model?.name ??
                    (draft.unrecognizedModel
                      ? `${draft.unrecognizedModel} (Select verified)`
                      : "Model?")}
                </strong>
                <div className="inchat-draft-actions">
                  <button
                    type="button"
                    className="inchat-text-btn"
                    onClick={() => toggleEdit(draft.id)}
                  >
                    {isEditing ? "Done" : "Edit"}
                  </button>
                  <button
                    type="button"
                    className="inchat-text-btn danger"
                    onClick={() => onRemoveDraft(draft.id)}
                  >
                    Remove
                  </button>
                </div>
              </div>

              {!isEditing ? (
                <div className="inchat-specs-grid">
                  <span>
                    <b>Requests:</b>{" "}
                    {draft.requestsPerMonth !== null
                      ? draft.requestsPerMonth.toLocaleString()
                      : "Missing"}
                  </span>
                  <span>
                    <b>Input:</b>{" "}
                    {draft.averageInputTokens !== null
                      ? `${draft.averageInputTokens.toLocaleString()} tok`
                      : "Missing"}
                  </span>
                  <span>
                    <b>Output:</b>{" "}
                    {draft.averageOutputTokens !== null
                      ? `${draft.averageOutputTokens.toLocaleString()} tok`
                      : "Missing"}
                  </span>
                  <span>
                    <b>Task:</b> {taskLabel}
                    {draft.inferredFields?.includes("taskType") && (
                      <em className="inferred-tag"> (Inferred)</em>
                    )}
                  </span>
                  <span>
                    <b>Quality:</b> {qualityLabel}
                    {draft.inferredFields?.includes("qualityRequirement") && (
                      <em className="inferred-tag"> (Inferred)</em>
                    )}
                  </span>
                  <span>
                    <b>Prefix / Batch:</b>{" "}
                    {draft.repeatedPrefixPercentage !== null
                      ? `${draft.repeatedPrefixPercentage}%`
                      : "?"}{" "}
                    /{" "}
                    {draft.batchPercentage !== null
                      ? `${draft.batchPercentage}%`
                      : "?"}
                  </span>
                </div>
              ) : (
                <div className="inchat-edit-grid">
                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-prov`}>Provider</label>
                    <select
                      id={`chat-${draft.id}-prov`}
                      value={draft.provider ?? ""}
                      onChange={(e) => {
                        const nextProv = (e.target.value ||
                          null) as ProviderId | null;
                        onUpdateDraft(draft.id, {
                          provider: nextProv,
                          model: nextProv
                            ? (getModelsByProvider(nextProv)[0]?.id ?? null)
                            : null,
                          unrecognizedModel: null,
                        });
                      }}
                    >
                      <option value="">Select provider...</option>
                      {MODEL_CATALOG.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-model`}>Model</label>
                    <select
                      id={`chat-${draft.id}-model`}
                      value={draft.model ?? ""}
                      disabled={!draft.provider}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          model: e.target.value || null,
                          unrecognizedModel: null,
                        })
                      }
                    >
                      <option value="">Select model...</option>
                      {models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({MODEL_TIER_LABELS[m.tier]})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-req`}>
                      Requests / Month
                    </label>
                    <input
                      id={`chat-${draft.id}-req`}
                      type="number"
                      value={draft.requestsPerMonth ?? ""}
                      onChange={(e) =>
                        handleNumericChange(
                          draft.id,
                          "requestsPerMonth",
                          e.target.value,
                        )
                      }
                    />
                  </div>

                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-in`}>
                      Avg Input Tokens
                    </label>
                    <input
                      id={`chat-${draft.id}-in`}
                      type="number"
                      value={draft.averageInputTokens ?? ""}
                      onChange={(e) =>
                        handleNumericChange(
                          draft.id,
                          "averageInputTokens",
                          e.target.value,
                        )
                      }
                    />
                  </div>

                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-out`}>
                      Avg Output Tokens
                    </label>
                    <input
                      id={`chat-${draft.id}-out`}
                      type="number"
                      value={draft.averageOutputTokens ?? ""}
                      onChange={(e) =>
                        handleNumericChange(
                          draft.id,
                          "averageOutputTokens",
                          e.target.value,
                        )
                      }
                    />
                  </div>

                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-task`}>Task Type</label>
                    <select
                      id={`chat-${draft.id}-task`}
                      value={draft.taskType ?? ""}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          taskType: (e.target.value || null) as TaskType | null,
                        })
                      }
                    >
                      <option value="">Select task...</option>
                      {TASK_TYPE_OPTIONS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-qual`}>Quality</label>
                    <select
                      id={`chat-${draft.id}-qual`}
                      value={draft.qualityRequirement ?? ""}
                      onChange={(e) =>
                        onUpdateDraft(draft.id, {
                          qualityRequirement: (e.target.value ||
                            null) as QualityRequirement | null,
                        })
                      }
                    >
                      <option value="">Select quality...</option>
                      {QUALITY_REQUIREMENT_OPTIONS.map((q) => (
                        <option key={q.value} value={q.value}>
                          {q.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-pre`}>
                      Repeated Prefix (%)
                    </label>
                    <input
                      id={`chat-${draft.id}-pre`}
                      type="number"
                      step="any"
                      value={draft.repeatedPrefixPercentage ?? ""}
                      onChange={(e) =>
                        handleNumericChange(
                          draft.id,
                          "repeatedPrefixPercentage",
                          e.target.value,
                        )
                      }
                    />
                  </div>

                  <div className="field-group">
                    <label htmlFor={`chat-${draft.id}-bat`}>
                      Wait up to 24h (%)
                    </label>
                    <input
                      id={`chat-${draft.id}-bat`}
                      type="number"
                      step="any"
                      value={draft.batchPercentage ?? ""}
                      onChange={(e) =>
                        handleNumericChange(
                          draft.id,
                          "batchPercentage",
                          e.target.value,
                        )
                      }
                    />
                  </div>
                </div>
              )}

              {showValidation && Object.keys(errors).length > 0 && (
                <p className="inchat-error-line">{Object.values(errors)[0]}</p>
              )}

              {!showValidation && missing.length > 0 && (
                <p className="inchat-hint-line">
                  Still needed: {missing.length} field
                  {missing.length === 1 ? "" : "s"}.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {showValidation && !check.valid && (
        <p className="inchat-error-banner" role="alert">
          Complete or fix all highlighted workload fields before confirming.
        </p>
      )}

      {confirmed && confirmedNotice && (
        <p className="inchat-confirmed-banner" role="status">
          {confirmedNotice}
        </p>
      )}

      {!confirmed && (
        <div className="inchat-confirm-row">
          <button
            type="button"
            className="primary-btn inchat-confirm-btn"
            onClick={handleConfirmClick}
          >
            Confirm &amp; Analyze Costs
          </button>
        </div>
      )}
    </div>
  );
}
