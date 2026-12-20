import { useEffect, useRef } from "react";

interface ResetConfirmDialogProps {
  isOpen: boolean;
  workloadCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetConfirmDialog({
  isOpen,
  workloadCount,
  onCancel,
  onConfirm,
}: ResetConfirmDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reset-dialog-title"
        aria-describedby="reset-dialog-desc"
      >
        <h3 id="reset-dialog-title">Reset saved workloads?</h3>
        <p id="reset-dialog-desc">
          This will permanently clear{" "}
          {workloadCount === 1
            ? "your configured workload"
            : `all ${workloadCount} configured workloads`}{" "}
          from browser storage and restore a single default workload line.
        </p>
        <div className="dialog-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="secondary-btn"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="danger-btn"
            onClick={onConfirm}
          >
            Confirm Reset
          </button>
        </div>
      </div>
    </div>
  );
}
