"use server";

import { signOut } from "@/auth";
import { requireUser } from "@/lib/auth/guards";
import { deleteAccount } from "@/lib/db/account";
import { prisma } from "@/lib/db/prisma";

// #27 AC3. The user id comes only from the session. Deleting the user also
// deletes the session row; signOut then just clears the cookie (the adapter
// treats an already-deleted session as success).
export async function deleteAccountAction() {
  const user = await requireUser("/account");
  await deleteAccount(prisma, user.id);
  await signOut({ redirectTo: "/account-deleted" });
}
