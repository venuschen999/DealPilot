"use server";

import { cookies } from "next/headers";
import { signOut } from "@/auth";
import { requireUser } from "@/lib/auth/guards";
import { deleteAccount } from "@/lib/db/account";
import { prisma } from "@/lib/db/prisma";
import { SIGN_IN_EMAIL_COOKIE } from "../sign-in/sign-in-view";

// #27 AC3. The user id comes only from the session. Deleting the user also
// deletes the session row; signOut then just clears the cookie (the adapter
// treats an already-deleted session as success). No redirect here: the
// browser leaves with a full-page load (DeleteAccount), because a soft
// navigation keeps the previous route, email included, hidden in the page
// for Back (cacheComponents).
export async function deleteAccountAction() {
  const user = await requireUser("/account");
  await deleteAccount(prisma, user.id);
  // The address the sign-in page remembers would outlive the account.
  (await cookies()).delete({ name: SIGN_IN_EMAIL_COOKIE, path: "/sign-in" });
  try {
    await signOut({ redirect: false });
  } catch (err) {
    // The data is already gone and the session row with it, so the cookie
    // no longer signs anyone in. Telling the shopper "couldn't delete" now
    // would be false.
    console.warn(
      "sign-out after account deletion failed",
      err instanceof Error ? err.message : err,
    );
  }
}
