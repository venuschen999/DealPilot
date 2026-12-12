// Which columns of a compare row get the BEST tag (DESIGN §4.3). Pure: no I/O.
// Human decision (docs/plans/19-compare.md): every listing sharing the best
// value is marked; missing values never win; a row needs at least 2 present
// values that are not all equal, otherwise nothing stands out.

export type Better = "higher" | "lower";

export function bestIndexes(
  values: readonly (number | null)[],
  better: Better,
): number[] {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) return [];
  const best =
    better === "higher" ? Math.max(...present) : Math.min(...present);
  if (present.every((v) => v === best)) return [];
  return values.flatMap((v, i) => (v === best ? [i] : []));
}
