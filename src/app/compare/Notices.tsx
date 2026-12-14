import { PANEL } from "../results/styles";

// Why some ids in a compare link were not used (stale, duplicate, invalid,
// over the limit). Announced politely; nothing when every id was used.
export function Notices({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <div role="status" className={`${PANEL} mt-4 px-5 py-3 text-ink-2`}>
      <ul className={notes.length > 1 ? "list-disc pl-5" : ""}>
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
