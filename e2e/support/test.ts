import { expect, test as base } from "@playwright/test";
import { mockSearchApi, type ApiLog } from "./search-mock";

// Every E2E test gets the search mock installed before it navigates, and fails
// if the page made an API call the mock does not cover.
export const test = base.extend<{ api: ApiLog }>({
  api: [
    async ({ page }, use) => {
      const log = await mockSearchApi(page);
      await use(log);
      expect(log.unexpected, "API calls outside the mock").toEqual([]);
    },
    // auto: installed for every test, even one that never reads the log.
    { auto: true },
  ],
});

export { expect };
