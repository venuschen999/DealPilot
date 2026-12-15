"use client";

import { useEffect, useRef, useState } from "react";
import { dropPending } from "./pending-action";
import { SavedBanner } from "./SavedBanner";

type Props = {
  pendingSave: string | null;
  pendingReport: string | null;
  // A guest's leftover action was never attempted, so there is nothing to say.
  signedIn: boolean;
};

// #51: an empty search can't finish a save= or report= that came back from
// sign-in. Leave the URL clean, as the ranked list does, and say why.
export function PendingNotFound({
  pendingSave,
  pendingReport,
  signedIn,
}: Props) {
  const [save, setSave] = useState(signedIn && pendingSave !== null);
  const [report, setReport] = useState(signedIn && pendingReport !== null);
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (pendingSave) dropPending("save");
    if (pendingReport) dropPending("report");
  }, [pendingSave, pendingReport]);

  return (
    <>
      {save && (
        <SavedBanner
          banner={{ kind: "missing" }}
          email={null}
          onDismiss={() => setSave(false)}
        />
      )}
      {report && (
        <SavedBanner
          banner={{ kind: "missing", action: "reported" }}
          email={null}
          onDismiss={() => setReport(false)}
        />
      )}
    </>
  );
}
