import { CheckIcon } from "@/components/icons";
import type { SaveBanner } from "./use-wishlist";

// DESIGN §4.2: the dismissible green banner after a save that waited for
// sign-in, or a plain note when that listing is no longer in the results.
export function SavedBanner({
  banner,
  email,
  onDismiss,
}: {
  banner: NonNullable<SaveBanner>;
  email: string | null;
  onDismiss: () => void;
}) {
  const text =
    banner.kind === "saved"
      ? `${email ? `Signed in as ${email}. ` : ""}${banner.title} was saved to your wishlist.`
      : `That product isn't in these results any more, so it wasn't ${banner.action ?? "saved"}.`;
  const tone =
    banner.kind === "saved"
      ? "border-match bg-match-soft text-match"
      : "border-border bg-surface text-muted";
  return (
    <div
      role="status"
      className={`mt-4 flex items-center gap-3 rounded-control border px-4 py-2 text-sm font-medium ${tone}`}
    >
      {banner.kind === "saved" && <CheckIcon className="size-4 shrink-0" />}
      <p className="flex-1">{text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="-my-1 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-lg hover:bg-surface"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
