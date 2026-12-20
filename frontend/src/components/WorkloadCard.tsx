
import {
  getModelById,
  getModelsByProvider,
  MODEL_CATALOG,
  MODEL_TIER_LABELS,
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "../data/modelCatalog";

import type {
  NumericWorkloadField,
  ProviderId,
  QualityRequirement,
  TaskType,
  Workload,
  WorkloadEditableField,
  WorkloadFieldErrors,
} from "../types/workload";

import { getControlElementId } from "../utils/workloadValidation";

interface WorkloadCardProps {
  workload: Workload;
  index: number;
  totalWorkloads: number;
  errors: WorkloadFieldErrors;
  touchedFields: Partial<Record<WorkloadEditableField, boolean>>;
  showAllErrors: boolean;
  rawNumericInputs: Partial<Record<NumericWorkloadField, string>>;
  onChangeName: (workloadId: string, name: string) => void;
  onChangeField: <K extends WorkloadEditableField>(
    workloadId: string,
    field: K,
    value: Workload[K],
  ) => void;
  onChangeProvider: (workloadId: string, provider: ProviderId) => void;
  onChangeNumericField: (
    workloadId: string,
    field: NumericWorkloadField,
    rawValue: string,
  ) => void;
  onBlurField: (workloadId: string, field: WorkloadEditableField) => void;
  onRemove: (workloadId: string) => void;
}

export function WorkloadCard({
  workload,
  index,
  totalWorkloads,
  errors,
  touchedFields,
  showAllErrors,
  rawNumericInputs,
  onChangeField,
  onChangeProvider,
  onChangeNumericField,
  onBlurField,
  onRemove,
}: WorkloadCardProps) {
  const availableModels = getModelsByProvider(workload.provider);
  const selectedModel = getModelById(workload.provider, workload.model);

  const isFieldErrorVisible = (field: WorkloadEditableField): boolean =>
    Boolean(errors[field] && (showAllErrors || touchedFields[field]));

  const getNumericDisplayValue = (field: NumericWorkloadField): string => {
    const raw = rawNumericInputs[field];

    if (raw !== undefined) return raw;

    // Keep numeric inputs visually empty initially on manual creation.
    if (
      field === "requestsPerMonth" ||
      field === "averageInputTokens" ||
      field === "averageOutputTokens" ||
      field === "repeatedPrefixPercentage" ||
      field === "batchPercentage"
    ) {
      return "";
    }

    return Number.isFinite(workload[field])
      ? String(workload[field])
      : "";
  };

  const canRemove = totalWorkloads > 1;

  return (
    <fieldset
      className="simple-workload-card"
      aria-labelledby={`workload-title-${workload.id}`}
    >
      <legend className="visually-hidden">
        Workload {index + 1}
      </legend>

      {/* CARD HEADER */}
<div className="simple-card-header">
  <div className="simple-card-title">
    <span
      className="simple-card-num"
      id={`workload-title-${workload.id}`}
    >
      Workload #{index + 1}
    </span>
  </div>

  <button
    type="button"
    className="simple-remove-btn"
    onClick={() => onRemove(workload.id)}
    disabled={!canRemove}
    title={
      canRemove
        ? `Remove Workload #${index + 1}`
        : "At least one workload is required"
    }
  >
    Remove
  </button>
</div>


      {/* PROVIDER AND MODEL */}
      <div className="simple-grid-2">
        <div className="field-group">
          <label htmlFor={getControlElementId(workload.id, "provider")}>
            Provider
          </label>

          <select
            id={getControlElementId(workload.id, "provider")}
            value={workload.provider}
            onChange={(e) =>
              onChangeProvider(workload.id, e.target.value as ProviderId)
            }
            onBlur={() => onBlurField(workload.id, "provider")}
            aria-invalid={isFieldErrorVisible("provider") ? "true" : "false"}
            required
          >
            {MODEL_CATALOG.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          {isFieldErrorVisible("provider") && (
            <p className="field-error">{errors.provider}</p>
          )}
        </div>

        <div className="field-group">
          <label htmlFor={getControlElementId(workload.id, "model")}>
            Model {selectedModel ? `(${MODEL_TIER_LABELS[selectedModel.tier]})` : ""}
          </label>

          <select
            id={getControlElementId(workload.id, "model")}
            value={workload.model}
            onChange={(e) =>
              onChangeField(workload.id, "model", e.target.value)
            }
            onBlur={() => onBlurField(workload.id, "model")}
            aria-invalid={isFieldErrorVisible("model") ? "true" : "false"}
            required
          >
            {availableModels.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} — {MODEL_TIER_LABELS[item.tier]}
              </option>
            ))}
          </select>

          {isFieldErrorVisible("model") && (
            <p className="field-error">{errors.model}</p>
          )}
        </div>
      </div>

      {/* REQUESTS AND TOKENS */}
      <div className="simple-grid-3">
        <div className="field-group">
          <label htmlFor={getControlElementId(workload.id, "requestsPerMonth")}>
            Requests / Month
          </label>

          <input
            id={getControlElementId(workload.id, "requestsPerMonth")}
            type="number"
            inputMode="numeric"
            step={1}
            placeholder="e.g. 100000"
            value={getNumericDisplayValue("requestsPerMonth")}
            onChange={(e) =>
              onChangeNumericField(
                workload.id,
                "requestsPerMonth",
                e.target.value,
              )
            }
            onBlur={() => onBlurField(workload.id, "requestsPerMonth")}
            aria-invalid={
              isFieldErrorVisible("requestsPerMonth") ? "true" : "false"
            }
            required
          />

          {isFieldErrorVisible("requestsPerMonth") && (
            <p className="field-error">{errors.requestsPerMonth}</p>
          )}
        </div>

        <div className="field-group">
          <label htmlFor={getControlElementId(workload.id, "averageInputTokens")}>
            Avg Input Tokens
          </label>

          <input
            id={getControlElementId(workload.id, "averageInputTokens")}
            type="number"
            inputMode="numeric"
            step={1}
            placeholder="e.g. 800"
            value={getNumericDisplayValue("averageInputTokens")}
            onChange={(e) =>
              onChangeNumericField(
                workload.id,
                "averageInputTokens",
                e.target.value,
              )
            }
            onBlur={() => onBlurField(workload.id, "averageInputTokens")}
            aria-invalid={
              isFieldErrorVisible("averageInputTokens") ? "true" : "false"
            }
            required
          />

          {isFieldErrorVisible("averageInputTokens") && (
            <p className="field-error">{errors.averageInputTokens}</p>
          )}
        </div>

        <div className="field-group">
          <label htmlFor={getControlElementId(workload.id, "averageOutputTokens")}>
            Avg Output Tokens
          </label>

          <input
            id={getControlElementId(workload.id, "averageOutputTokens")}
            type="number"
            inputMode="numeric"
            step={1}
            placeholder="e.g. 300"
            value={getNumericDisplayValue("averageOutputTokens")}
            onChange={(e) =>
              onChangeNumericField(
                workload.id,
                "averageOutputTokens",
                e.target.value,
              )
            }
            onBlur={() => onBlurField(workload.id, "averageOutputTokens")}
            aria-invalid={
              isFieldErrorVisible("averageOutputTokens") ? "true" : "false"
            }
            required
          />

          {isFieldErrorVisible("averageOutputTokens") && (
            <p className="field-error">{errors.averageOutputTokens}</p>
          )}
        </div>
      </div>

      {/* TASK TYPE AND QUALITY */}
      <div className="simple-grid-2">
        <div className="field-group">
          <label htmlFor={getControlElementId(workload.id, "taskType")}>
            Task Type
          </label>

          <select
            id={getControlElementId(workload.id, "taskType")}
            value={workload.taskType}
            onChange={(e) =>
              onChangeField(workload.id, "taskType", e.target.value as TaskType)
            }
            onBlur={() => onBlurField(workload.id, "taskType")}
            aria-invalid={isFieldErrorVisible("taskType") ? "true" : "false"}
            required
          >
            {TASK_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {isFieldErrorVisible("taskType") && (
            <p className="field-error">{errors.taskType}</p>
          )}
        </div>

        <div className="field-group">
          <label htmlFor={getControlElementId(workload.id, "qualityRequirement")}>
            Quality Requirement
          </label>

          <select
            id={getControlElementId(workload.id, "qualityRequirement")}
            value={workload.qualityRequirement}
            onChange={(e) =>
              onChangeField(
                workload.id,
                "qualityRequirement",
                e.target.value as QualityRequirement,
              )
            }
            onBlur={() => onBlurField(workload.id, "qualityRequirement")}
            aria-invalid={
              isFieldErrorVisible("qualityRequirement") ? "true" : "false"
            }
            required
          >
            {QUALITY_REQUIREMENT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {isFieldErrorVisible("qualityRequirement") && (
            <p className="field-error">{errors.qualityRequirement}</p>
          )}
        </div>
      </div>

      {/* CACHING AND BATCHING */}
      <div className="simple-grid-2">
        <div className="field-group">
          <div className="label-with-tooltip">
            <label
              htmlFor={getControlElementId(
                workload.id,
                "repeatedPrefixPercentage",
              )}
            >
              Repeated Input Prefix (%) (Optional)
            </label>

            <span
              className="info-badge"
              title="Share of input tokens that stay identical across requests (e.g., system instructions) and can benefit from prompt caching."
              aria-label="Prompt caching prefix info"
            >
              ?
            </span>
          </div>

          <input
            id={getControlElementId(workload.id, "repeatedPrefixPercentage")}
            type="number"
            inputMode="decimal"
            step="any"
            placeholder="0 to 100 (optional)"
            value={getNumericDisplayValue("repeatedPrefixPercentage")}
            onChange={(e) =>
              onChangeNumericField(
                workload.id,
                "repeatedPrefixPercentage",
                e.target.value,
              )
            }
            onBlur={() => onBlurField(workload.id, "repeatedPrefixPercentage")}
            aria-invalid={
              isFieldErrorVisible("repeatedPrefixPercentage") ? "true" : "false"
            }
          />

          {isFieldErrorVisible("repeatedPrefixPercentage") && (
            <p className="field-error">{errors.repeatedPrefixPercentage}</p>
          )}
        </div>

        <div className="field-group">
          <div className="label-with-tooltip">
            <label htmlFor={getControlElementId(workload.id, "batchPercentage")}>
              Requests Waiting Up to 24h (%) (Optional)
            </label>

            <span
              className="info-badge"
              title="Share of non-urgent requests that can run asynchronously in a 24-hour batch queue for lower pricing."
              aria-label="24-hour batch queue info"
            >
              ?
            </span>
          </div>

          <input
            id={getControlElementId(workload.id, "batchPercentage")}
            type="number"
            inputMode="decimal"
            step="any"
            placeholder="0 to 100 (optional)"
            value={getNumericDisplayValue("batchPercentage")}
            onChange={(e) =>
              onChangeNumericField(
                workload.id,
                "batchPercentage",
                e.target.value,
              )
            }
            onBlur={() => onBlurField(workload.id, "batchPercentage")}
            aria-invalid={
              isFieldErrorVisible("batchPercentage") ? "true" : "false"
            }
          />

          {isFieldErrorVisible("batchPercentage") && (
            <p className="field-error">{errors.batchPercentage}</p>
          )}
        </div>
      </div>
    </fieldset>
  );
}
