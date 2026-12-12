async (page) => {
  const FIXTURE = {
    _note:
      "Hand-written POST /api/search response in the provisional #17 contract (docs/plans/17-results-page.md). Sample data for tests and local browser checks only; never served by the app.",
    listings: [
      {
        id: "aura-q45-amazon",
        source: "google-shopping",
        platform: "AMAZON",
        storeName: "Amazon.com",
        title: "AuraSound Q45 Wireless ANC Headphones",
        price: 179.99,
        url: "https://www.amazon.com/dp/fixture-aura-q45",
        rating: 4.6,
        reviewCount: 12840,
        shipping: "Free shipping",
        returnDays: 30,
        imageUrl: "https://serpapi.com/images/fixture/1001.webp",
        gtin: null,
        brand: "AuraSound",
        model: "Q45",
        matchType: "EXACT",
      },
      {
        id: "brio-lite-amazon",
        source: "google-shopping",
        platform: "AMAZON",
        storeName: "Amazon.com",
        title: "Brio Lite ANC Over-Ear",
        price: 69.99,
        url: "https://www.amazon.com/dp/fixture-brio-lite",
        rating: 3.9,
        reviewCount: 21500,
        shipping: "Free shipping",
        returnDays: 30,
        imageUrl: null,
        gtin: null,
        brand: "Brio",
        model: "Lite",
        matchType: "SIMILAR",
      },
      {
        id: "vellum-h7-target",
        source: "google-shopping",
        platform: "TARGET",
        storeName: "Target",
        title: "Vellum H7 Noise Cancelling Headphones",
        price: 139.5,
        url: "https://www.target.com/p/fixture-vellum-h7",
        rating: 4.4,
        reviewCount: 6210,
        shipping: "$4.99 shipping",
        returnDays: 30,
        imageUrl: null,
        gtin: null,
        brand: "Vellum",
        model: "H7",
        matchType: "SIMILAR",
      },
      {
        id: "vellum-h7-openbox-bestbuy",
        source: "google-shopping",
        platform: "BEST_BUY",
        storeName: "Best Buy",
        title: "Vellum H7 Noise Cancelling Headphones (Open Box)",
        price: 149,
        url: "https://www.bestbuy.com/site/fixture-vellum-h7.p",
        rating: 4.4,
        reviewCount: 6210,
        shipping: "Free shipping",
        returnDays: 30,
        imageUrl: null,
        gtin: null,
        brand: "Vellum",
        model: "H7",
        matchType: "SIMILAR",
      },
      {
        id: "aura-q45-renewed-ebay",
        source: "google-shopping",
        platform: "EBAY",
        storeName: "eBay - techdeals",
        title: "AuraSound Q45 Wireless ANC (Renewed)",
        price: 128,
        url: "https://www.ebay.com/itm/fixture-aura-q45-renewed",
        rating: 4.1,
        reviewCount: 1930,
        shipping: "$6.99 shipping",
        returnDays: 14,
        imageUrl: null,
        gtin: null,
        brand: "AuraSound",
        model: "Q45",
        matchType: "EXACT",
      },
      {
        id: "kestrel-studio-walmart",
        source: "google-shopping",
        platform: "WALMART",
        storeName: "Walmart",
        title: "Kestrel Studio ANC Pro",
        price: 229,
        url: "https://www.walmart.com/ip/fixture-kestrel-studio",
        rating: 4.8,
        reviewCount: 3400,
        shipping: "Free shipping",
        returnDays: 90,
        imageUrl: null,
        gtin: null,
        brand: "Kestrel",
        model: "Studio",
        matchType: "SIMILAR",
      },
      {
        id: "nova-anc-other",
        source: "google-shopping",
        platform: "OTHER",
        storeName: "Nova Audio Store",
        title: "Nova ANC Headphones",
        price: 59,
        url: "https://nova-audio.example.com/products/fixture-anc",
        rating: null,
        reviewCount: null,
        shipping: null,
        returnDays: null,
        imageUrl: null,
        gtin: null,
        brand: null,
        model: null,
        matchType: "SIMILAR",
      },
    ],
    failedSources: [],
  };
  await page.unrouteAll();
  await page.route("**/api/search", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(FIXTURE),
    }),
  );
  const t = (title) =>
    page.getByRole("button", { name: "Compare " + title, exact: true });
  const capture = async (name) => {
    const h = await page.addStyleTag({
      content: "li{content-visibility:visible!important}",
    });
    await page.screenshot({ path: "docs/evidence/19/" + name, fullPage: true });
    await h.evaluate((n) => n.remove());
  };
  const run = async (width, suffix) => {
    await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
    const out = {};
    await page.goto(
      "http://localhost:3000/results?q=wireless+headphones&budget=200",
    );
    await page.getByRole("list", { name: "Ranked listings" }).waitFor();
    const t0 = Date.now();
    await t("AuraSound Q45 Wireless ANC Headphones").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(
      () =>
        document
          .querySelector(
            '[aria-label="Compare AuraSound Q45 Wireless ANC Headphones"]',
          )
          .getAttribute("aria-pressed") === "true",
    );
    out.firstToggleRenderMs = Date.now() - t0;
    out.oneSelected = {
      trayButtonDisabled: await page
        .getByRole("button", { name: "Select at least 2 to compare" })
        .isDisabled(),
      headerDisabled: await page
        .getByRole("button", { name: "Select at least 2", exact: true })
        .isDisabled(),
    };
    await capture("10-results-one-selected-" + suffix + ".png");
    for (const title of [
      "Vellum H7 Noise Cancelling Headphones",
      "Brio Lite ANC Over-Ear",
      "Vellum H7 Noise Cancelling Headphones (Open Box)",
    ]) {
      await t(title).focus();
      await page.keyboard.press("Space");
    }
    await page
      .getByRole("heading", { name: "4 selected for comparison" })
      .waitFor();
    out.atFour = {
      novaDisabled: await t("Nova ANC Headphones").isDisabled(),
      renewedDisabled: await t(
        "AuraSound Q45 Wireless ANC (Renewed)",
      ).isDisabled(),
      hint: await t("Nova ANC Headphones").evaluate(
        (b) =>
          document.getElementById(b.getAttribute("aria-describedby"))
            ?.textContent,
      ),
      url: page.url(),
      headerLink: await page
        .getByRole("link", { name: "Compare selected (4)" })
        .getAttribute("href"),
    };
    out.resultsDocScrollWithTray = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
    ]);
    // clicking a disabled 5th does nothing
    await t("Nova ANC Headphones").click({ force: true });
    out.afterFifthClickUrl = page.url();
    await capture("11-results-four-selected-" + suffix + ".png");
    await page
      .getByRole("button", {
        name: "Remove Brio Lite ANC Over-Ear from comparison",
      })
      .focus();
    await page.keyboard.press("Enter");
    await page
      .getByRole("heading", { name: "3 selected for comparison" })
      .waitFor();
    await page.waitForTimeout(100);
    out.afterKeyboardRemove = {
      url: page.url(),
      focused: await page.evaluate(
        () =>
          document.activeElement.tagName +
          ": " +
          document.activeElement.textContent,
      ),
      brioPressed: await t("Brio Lite ANC Over-Ear").getAttribute(
        "aria-pressed",
      ),
    };
    await page.reload();
    await page
      .getByRole("heading", { name: "3 selected for comparison" })
      .waitFor();
    out.afterReloadPressed = await page
      .locator('button[aria-pressed="true"]')
      .evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
    await page.getByRole("link", { name: "Compare side by side" }).click();
    await page.getByRole("table").waitFor();
    out.compareUrl = page.url();
    out.tableScroll = await page
      .locator("table")
      .evaluate((tb) => ({
        table: tb.scrollWidth,
        box: tb.parentElement.clientWidth,
        overflow: getComputedStyle(tb.parentElement).overflowX,
        docScroll: document.documentElement.scrollWidth,
        vw: innerWidth,
      }));
    await page.screenshot({
      path: "docs/evidence/19/12-compare-three-" + suffix + ".png",
      fullPage: true,
    });
    await page.getByRole("link", { name: "Back to results" }).click();
    await page
      .getByRole("heading", { name: "3 selected for comparison" })
      .waitFor();
    out.backUrl = page.url();
    await page.getByRole("button", { name: "Clear" }).click();
    await page.waitForFunction(
      () => !document.querySelector('[aria-label="Compare tray"]'),
    );
    out.afterClearUrl = page.url();
    await page.goto("http://localhost:3000/compare");
    await page
      .getByRole("heading", { name: "No products selected yet" })
      .waitFor();
    out.emptyDocScroll = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
    ]);
    await page.screenshot({
      path: "docs/evidence/19/13-compare-empty-" + suffix + ".png",
      fullPage: true,
    });
    return out;
  };
  return { desktop: await run(1440, "1440"), mobile: await run(390, "390") };
};
