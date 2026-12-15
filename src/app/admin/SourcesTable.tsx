"use client";

import { useState } from "react";
import type { SourceRow } from "@/lib/admin/sources";
import { platformLabel } from "@/lib/format/listing-text";
import type { SelectablePlatform } from "@/lib/search/platforms";
import {
  BODY_ROW,
  DISABLED_PILL,
  ENABLED_PILL,
  HEAD_ROW,
  TABLE_BOX,
} from "./styles";

const COLUMNS = "grid-cols-[1fr_1fr_auto]";

async function saveSwitch(platform: SelectablePlatform, enabled: boolean) {
  const res = await fetch(`/api/admin/sources/${platform}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  if (!res.ok) throw new Error(`status ${res.status}`);
}

// The row changes only once the server has saved it, so what the admin sees
// is always what /api/search applies.
export function SourcesTable({ rows: initial }: { rows: SourceRow[] }) {
  const [rows, setRows] = useState(initial);
  const [saving, setSaving] = useState<SelectablePlatform | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle({ platform, enabled }: SourceRow) {
    if (saving) return;
    setSaving(platform);
    setError(null);
    try {
      await saveSwitch(platform, !enabled);
      setRows((rs) =>
        rs.map((r) =>
          r.platform === platform ? { ...r, enabled: !enabled } : r,
        ),
      );
    } catch {
      setError(`Couldn't update ${platformLabel(platform, "")}. Try again.`);
    } finally {
      setSaving(null);
    }
  }

  return (
    <>
      {error && (
        <p role="alert" className="mx-6 mt-3 text-[15px] text-deal">
          {error}
        </p>
      )}
      <div role="table" aria-label="Platform sources" className={TABLE_BOX}>
        <div role="row" className={`${HEAD_ROW} ${COLUMNS}`}>
          <span role="columnheader">Platform</span>
          <span role="columnheader">Status</span>
          <span role="columnheader">On/off</span>
        </div>
        {rows.map((row) => (
          <SourceRowView
            key={row.platform}
            row={row}
            disabled={saving !== null}
            onToggle={() => toggle(row)}
          />
        ))}
      </div>
    </>
  );
}

type RowProps = { row: SourceRow; disabled: boolean; onToggle: () => void };

function SourceRowView({ row, disabled, onToggle }: RowProps) {
  const name = platformLabel(row.platform, "");
  return (
    <div role="row" className={`${BODY_ROW} ${COLUMNS}`}>
      <span role="cell" className="font-semibold text-ink">
        {name}
      </span>
      <span role="cell">
        <span className={row.enabled ? ENABLED_PILL : DISABLED_PILL}>
          {row.enabled ? "Enabled" : "Disabled"}
        </span>
      </span>
      <span role="cell">
        <Switch
          label={`${name} source`}
          checked={row.enabled}
          disabled={disabled}
          onToggle={onToggle}
        />
      </span>
    </div>
  );
}

type SwitchProps = {
  label: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
};

function Switch({ label, checked, disabled, onToggle }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      // aria-disabled, not disabled: a natively disabled button drops keyboard
      // focus to <body>. The table ignores taps while a save is in flight.
      aria-disabled={disabled || undefined}
      onClick={onToggle}
      className="flex h-11 w-14 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-disabled:cursor-wait aria-disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${checked ? "justify-end bg-primary" : "justify-start bg-border-strong"}`}
      >
        <span className="h-6 w-6 rounded-full bg-surface shadow" />
      </span>
    </button>
  );
}
