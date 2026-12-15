// @vitest-environment jsdom
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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

  it("#27 AC3: confirming submits the delete action, then leaves with a full-page load", async () => {
    const order: string[] = [];
    const action = vi.fn(async () => {
      order.push("action");
    });
    const leave = vi.fn(() => order.push("leave"));
    render(
      <DeleteAccount email="you@example.com" action={action} leave={leave} />,
    );
    const { user, dialog } = await openDialog();
    await user.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    );
    await waitFor(() => expect(order).toEqual(["action", "leave"]));
  });

  it("#27: a failed delete stays on the page and says so", async () => {
    const action = vi.fn(async () => {
      throw new Error("db down");
    });
    const leave = vi.fn();
    render(
      <DeleteAccount email="you@example.com" action={action} leave={leave} />,
    );
    const { user, dialog } = await openDialog();
    await user.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Couldn't delete your account",
    );
    expect(leave).not.toHaveBeenCalled();
  });

  it("#27: while deleting, Cancel and Escape can't close the dialog", async () => {
    const action = vi.fn(() => new Promise<void>(() => {})); // never settles
    render(
      <DeleteAccount email="you@example.com" action={action} leave={vi.fn()} />,
    );
    const { user, dialog } = await openDialog();
    await user.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    );
    const cancel = await within(dialog).findByRole("button", {
      name: "Cancel",
    });
    await waitFor(() =>
      expect((cancel as HTMLButtonElement).disabled).toBe(true),
    );
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(
      screen.getByRole("dialog", { name: "Delete your account?" }),
    ).toBeTruthy();
  });
});
