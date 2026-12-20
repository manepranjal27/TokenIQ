
import { useMemo, useState } from "react";

import { getDefaultModelForProvider } from "../data/modelCatalog";

import type {
  NumericWorkloadField,
  ProviderId,
  Workload,
  WorkloadEditableField,
} from "../types/workload";

import { type AppRoute } from "../utils/router";

import {
  createDefaultWorkload,
  type RawNumericInputsMap,
  validateAllWorkloads,
} from "../utils/workloadValidation";

import { ResetConfirmDialog } from "./ResetConfirmDialog";
import { WorkloadCard } from "./WorkloadCard";

type TouchedMap = Record<
  string,
  Partial<Record<WorkloadEditableField, boolean>>
>;

function createEmptyRawNumericInputs() {
  return {
    requestsPerMonth: "",
    averageInputTokens: "",
    averageOutputTokens: "",
    repeatedPrefixPercentage: "",
    batchPercentage: "",
  };
}

interface WorkloadWorkspaceProps {
  onNavigate: (route: AppRoute) => void;
  onAnalyze: (workloads: Workload[]) => void;
}

export function WorkloadWorkspace({
  onAnalyze,
}: WorkloadWorkspaceProps) {
  const [initialWorkload] = useState<Workload>(() =>
    createDefaultWorkload({ source: "manual" }),
  );

  // Temporary workload state (strictly React memory, zero LocalStorage/SessionStorage)
  const [workloads, setWorkloads] = useState<Workload[]>(() => [
    initialWorkload,
  ]);

  const [rawNumericInputs, setRawNumericInputs] =
    useState<RawNumericInputsMap>(() => ({
      [initialWorkload.id]: createEmptyRawNumericInputs(),
    }));

  const [touchedMap, setTouchedMap] =
    useState<TouchedMap>({});

  const [showAllErrors, setShowAllErrors] =
    useState(false);

  const [isResetDialogOpen, setIsResetDialogOpen] =
    useState(false);

  const [submitNotice, setSubmitNotice] =
    useState<string | null>(null);

  // Validation
  const validation = useMemo(
    () => validateAllWorkloads(workloads, rawNumericInputs),
    [workloads, rawNumericInputs]
  );

  // ADD WORKLOAD
  function handleAddWorkload() {
    const next = createDefaultWorkload({ source: "manual" });
    setWorkloads((prev) => [...prev, next]);
    setRawNumericInputs((prev) => ({
      ...prev,
      [next.id]: createEmptyRawNumericInputs(),
    }));

    setSubmitNotice(null);
  }

  // REMOVE WORKLOAD
  function handleRemoveWorkload(id: string) {
    if (workloads.length <= 1) return;

    setWorkloads((prev) =>
      prev.filter((item) => item.id !== id)
    );

    setRawNumericInputs((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

    setTouchedMap((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

    setSubmitNotice(null);
  }

  // CHANGE PROVIDER
  function handleChangeProvider(
    workloadId: string,
    provider: ProviderId
  ) {
    const defaultModel = getDefaultModelForProvider(provider);

    setWorkloads((prev) =>
      prev.map((item) =>
        item.id === workloadId
          ? {
              ...item,
              provider,
              model: defaultModel,
            }
          : item
      )
    );

    setSubmitNotice(null);
  }

  // CHANGE NAME
  function handleChangeName(
    workloadId: string,
    name: string
  ) {
    setWorkloads((prev) =>
      prev.map((item) =>
        item.id === workloadId
          ? { ...item, name }
          : item
      )
    );
  }

  // CHANGE OTHER FIELDS
  function handleChangeField<K extends WorkloadEditableField>(
    workloadId: string,
    field: K,
    value: Workload[K]
  ) {
    setWorkloads((prev) =>
      prev.map((item) =>
        item.id === workloadId
          ? { ...item, [field]: value }
          : item
      )
    );

    setSubmitNotice(null);
  }

  // CHANGE NUMERIC FIELDS
  function handleChangeNumericField(
    workloadId: string,
    field: NumericWorkloadField,
    rawValue: string
  ) {
    setRawNumericInputs((prev) => ({
      ...prev,
      [workloadId]: {
        ...prev[workloadId],
        [field]: rawValue,
      },
    }));

    const trimmed = rawValue.trim();
    const parsed =
      trimmed === "" ? Number.NaN : Number(trimmed);

    setWorkloads((prev) =>
      prev.map((item) => {
        if (item.id !== workloadId) return item;

        if (trimmed === "" || !Number.isFinite(parsed)) {
          if (
            field === "repeatedPrefixPercentage" ||
            field === "batchPercentage"
          ) {
            return { ...item, [field]: 0 };
          }
          return item;
        }

        return {
          ...item,
          [field]: parsed,
        };
      }),
    );

    setSubmitNotice(null);
  }

  // BLUR VALIDATION
  function handleBlurField(
    workloadId: string,
    field: WorkloadEditableField
  ) {
    setTouchedMap((prev) => ({
      ...prev,
      [workloadId]: {
        ...prev[workloadId],
        [field]: true,
      },
    }));
  }

  // RESET WORKLOADS
  function handleConfirmReset() {
    const fresh = createDefaultWorkload({ source: "manual" });
    setWorkloads([fresh]);
    setRawNumericInputs({
      [fresh.id]: createEmptyRawNumericInputs(),
    });
    setTouchedMap({});
    setShowAllErrors(false);
    setIsResetDialogOpen(false);

    setSubmitNotice("Workloads cleared.");
  }

  // ANALYZE WORKLOADS
  function handleSaveWorkloads(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setShowAllErrors(true);

    const check = validateAllWorkloads(
      workloads,
      rawNumericInputs
    );

    if (!check.isValid) {
      setSubmitNotice(null);

      if (check.firstInvalidElementId) {
        const element = document.getElementById(
          check.firstInvalidElementId
        );

        if (element) {
          element.focus();

          element.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }
      }

      return;
    }

    const tagged: Workload[] = workloads.map((item) => ({
      ...item,
      ...(item.name?.trim()
        ? { name: item.name.trim() }
        : {}),
      source: item.source ?? "manual",
    }));

    setSubmitNotice(null);

    // Pass data to App React state only.
    // No Local Storage.
    // No Session Storage.
    // No backend saving.

    onAnalyze(tagged);
  }

  return (
    <div className="page-shell">
      <div className="page-container manual-page-container">

        {/* PAGE HEADING */}
        <div className="page-header-row">
          <div>
            <h1>Workload Configuration</h1>
          </div>
        </div>

        <form
          onSubmit={handleSaveWorkloads}
          noValidate
          aria-label="Workload configuration form"
        >

          {/* WORKLOAD CARDS */}
          <div className="simple-workload-list">
            {workloads.map((workload, index) => (
              <WorkloadCard
                key={workload.id}
                workload={workload}
                index={index}
                totalWorkloads={workloads.length}
                errors={validation.errors[workload.id] ?? {}}
                touchedFields={touchedMap[workload.id] ?? {}}
                showAllErrors={showAllErrors}
                rawNumericInputs={
                  rawNumericInputs[workload.id] ?? {}
                }
                onChangeName={handleChangeName}
                onChangeField={handleChangeField}
                onChangeProvider={handleChangeProvider}
                onChangeNumericField={handleChangeNumericField}
                onBlurField={handleBlurField}
                onRemove={handleRemoveWorkload}
              />
            ))}
          </div>

          {/* VALIDATION ERROR */}
          {showAllErrors && !validation.isValid && (
            <div
              className="error-summary-banner"
              role="alert"
            >
              Fix {validation.errorCount} highlighted{" "}
              {validation.errorCount === 1
                ? "field"
                : "fields"}{" "}
              before analyzing.
            </div>
          )}

          {/* SUCCESS MESSAGE */}
          {submitNotice && (
            <div
              className="success-summary-banner"
              role="status"
            >
              {submitNotice}
            </div>
          )}

          {/* ACTION BUTTONS */}
          <div className="simple-form-actions">

            <button
              type="button"
              className="btn-cyan-outline"
              onClick={handleAddWorkload}
            >
              + Add Another Workload
            </button>

            <button
              type="submit"
              className="btn-electric"
            >
              Analyze Workload
            </button>

          </div>
        </form>
      </div>

      {/* RESET DIALOG */}
      <ResetConfirmDialog
        isOpen={isResetDialogOpen}
        workloadCount={workloads.length}
        onCancel={() => setIsResetDialogOpen(false)}
        onConfirm={handleConfirmReset}
      />
    </div>
  );
}
