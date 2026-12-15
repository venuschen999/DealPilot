import type { Page } from "@playwright/test";

export const AURA = "AuraSound Q45 Wireless ANC Headphones";
export const VELLUM = "Vellum H7 Noise Cancelling Headphones";

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The toggle's name follows its visible label: "Compare {title}" when off,
// "Comparing {title}" when pressed (WCAG 2.5.3 Label in Name).
export const compareToggle = (page: Page, title: string) =>
  page.getByRole("button", {
    name: new RegExp(`^Compar(e|ing) ${escapeRegExp(title)}$`),
  });

// A Results card, by its exact title.
export const card = (page: Page, title: string) =>
  page.getByRole("article", { name: title, exact: true });
