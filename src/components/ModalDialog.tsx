"use client";

import { useEffect, useRef } from "react";

// Native modal <dialog>: showModal() moves focus inside, makes the page behind
// it inert and turns Escape into a cancel event, so no focus-trap code is
// needed. Mount it to open it; the parent unmounts it to close it.
export function ModalDialog({
  labelledBy,
  onClose,
  className = "",
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault(); // the parent decides; it unmounts the dialog
        onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto rounded-card bg-surface p-6 text-ink backdrop:bg-ink/50 ${className}`}
    >
      {children}
    </dialog>
  );
}
