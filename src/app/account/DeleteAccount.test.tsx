// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { polyfillDialog } from "../../../tests/helpers/dialog";
import { DeleteAccount } from "./DeleteAccount";

beforeAll(polyfillDialog);
afterEach(cleanup);

const openDialog = async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Delete account" }));
  return {
    user,
    dialog: screen.getByRole("dialog", { name: "Delete your account?" }),
  };
};

describe("DeleteAccount (#27 AC3)", () => {
  it("#27 AC3: says what deleting removes before anything happens", async () => {
    const action = vi.fn();
    render(<DeleteAccount email="you@example.com" action={action} />);
    const { dialog } = await openDialog();
    const text = dialog.textContent ?? "";
    for (const item of [
      "wishlist",
      "search history",
      "saved weights",
      "reports",
    ]) {
      expect(text).toContain(item);
    }
    expect(text).toContain("you@example.com");
    expect(text).toContain("can't be undone");
    expect(action).not.toHaveBeenCalled();
  });

  it("#27 AC3: Cancel closes the dialog without deleting", async () => {
    const action = vi.fn();
    render(<DeleteAccount email="you@example.com" action={action} />);
    const { user, dialog } = await openDialog();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("#27 AC3: confirming submits the delete action", async () => {
    const action = vi.fn();
    render(<DeleteAccount email="you@example.com" action={action} />);
    const { user, dialog } = await openDialog();
    await user.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    );
    expect(action).toHaveBeenCalledTimes(1);
  });
});
