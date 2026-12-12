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
  let searchCalls = 0;
  await page.route("**/api/search", async (route) => {
    searchCalls++;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(FIXTURE),
    });
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const out = {};
  // Capture-only override: content-visibility:auto blanks off-screen cards in full-page captures (#17 lesson).
  const capture = async (name) => {
    const h = await page.addStyleTag({
      content: "li{content-visibility:visible!important}",
    });
    await page.screenshot({ path: "docs/evidence/19/" + name, fullPage: true });
    await h.evaluate((n) => n.remove());
  };
  // 1. Empty state, direct navigation, no ids
  await page.goto("http://localhost:3000/compare");
  await page
    .getByRole("heading", { name: "No products selected yet" })
    .waitFor();
  out.emptyCalls = searchCalls;
  await page.screenshot({
    path: "docs/evidence/19/01-compare-empty-1440.png",
    fullPage: true,
  });
  // 2. Results, keyboard selection
  await page.goto(
    "http://localhost:3000/results?q=wireless+headphones&budget=200",
  );
  await page.getByRole("list", { name: "Ranked listings" }).waitFor();
  out.headerDisabled0 = await page
    .getByRole("button", { name: "Select at least 2" })
    .isDisabled();
  const t = (title) =>
    page.getByRole("button", { name: "Compare " + title, exact: true });
  await t("AuraSound Q45 Wireless ANC Headphones").focus();
  await page.keyboard.press("Enter");
  out.afterOne = {
    pressed: await t("AuraSound Q45 Wireless ANC Headphones").getAttribute(
      "aria-pressed",
    ),
    trayDisabled: await page
      .getByRole("button", { name: "Select at least 2 to compare" })
      .isDisabled(),
    url: page.url(),
  };
  await capture("02-results-one-selected-1440.png");
  for (const title of [
    "Vellum H7 Noise Cancelling Headphones",
    "Brio Lite ANC Over-Ear",
    "Vellum H7 Noise Cancelling Headphones (Open Box)",
  ]) {
    await t(title).focus();
    await page.keyboard.press("Space");
  }
  out.atFour = {
    novaDisabled: await t("Nova ANC Headphones").isDisabled(),
    tray: await page
      .getByRole("region", { name: "Compare tray" })
      .getByRole("heading")
      .textContent(),
    url: page.url(),
  };
  // toggle target sizes
  out.toggleBox = await t("Nova ANC Headphones").boundingBox();
  out.removeBox = await page
    .getByRole("button", {
      name: "Remove Brio Lite ANC Over-Ear from comparison",
    })
    .boundingBox();
  await capture("03-results-four-selected-1440.png");
  // keyboard removal
  await page
    .getByRole("button", {
      name: "Remove Vellum H7 Noise Cancelling Headphones (Open Box) from comparison",
    })
    .focus();
  await page.keyboard.press("Enter");
  await page
    .getByRole("button", {
      name: "Remove Brio Lite ANC Over-Ear from comparison",
    })
    .focus();
  await page.keyboard.press("Enter");
  out.afterRemove = {
    url: page.url(),
    focused: await page.evaluate(
      () => document.activeElement && document.activeElement.textContent,
    ),
  };
  // refresh keeps the selection
  await page.reload();
  await page.getByRole("list", { name: "Ranked listings" }).waitFor();
  out.afterReload = {
    aura: await t("AuraSound Q45 Wireless ANC Headphones").getAttribute(
      "aria-pressed",
    ),
    vellum: await t("Vellum H7 Noise Cancelling Headphones").getAttribute(
      "aria-pressed",
    ),
  };
  // add Kestrel? it's over budget at 200: not a card. Navigate to compare via tray link
  const href = await page
    .getByRole("link", { name: "Compare side by side" })
    .getAttribute("href");
  out.compareHref = href;
  const before = searchCalls;
  await page.getByRole("link", { name: "Compare side by side" }).click();
  await page.getByRole("table").waitFor();
  out.compare = {
    url: page.url(),
    h1: await page.getByRole("heading", { level: 1 }).textContent(),
    searchCallsForCompare: searchCalls - before,
    best: await page
      .locator("td")
      .evaluateAll((tds) =>
        tds
          .filter((td) => /BEST$/.test(td.textContent.trim()))
          .map(
            (td) =>
              td.closest("tr").querySelector("th").textContent +
              ": " +
              td.textContent,
          ),
      ),
  };
  await page.screenshot({
    path: "docs/evidence/19/04-compare-two-1440.png",
    fullPage: true,
  });
  // direct navigation with 3 incl over budget, + refresh
  await page.goto(
    "http://localhost:3000/compare?q=wireless+headphones&ids=aura-q45-amazon,vellum-h7-target,kestrel-studio-walmart&budget=200&w=30-45-25",
  );
  await page.getByRole("table").waitFor();
  await page.reload();
  await page.getByRole("table").waitFor();
  out.direct = {
    cols: await page.locator("thead h2").allTextContents(),
    tags: await page.locator("thead th span").allTextContents(),
    best: await page
      .locator("td")
      .evaluateAll((tds) =>
        tds
          .filter((td) => /BEST$/.test(td.textContent.trim()))
          .map(
            (td) =>
              td.closest("tr").querySelector("th").textContent +
              ": " +
              td.textContent,
          ),
      ),
    deal: await page
      .locator("tr", {
        has: page.getByRole("rowheader", { name: "Deal score" }),
      })
      .locator("td")
      .allTextContents(),
  };
  await page.screenshot({
    path: "docs/evidence/19/05-compare-three-direct-1440.png",
    fullPage: true,
  });
  // messy ids
  await page.goto(
    "http://localhost:3000/compare?q=wireless+headphones&ids=aura-q45-amazon,gone,aura-q45-amazon,vellum-h7-target,kestrel-studio-walmart,brio-lite-amazon,nova-anc-other",
  );
  await page.getByRole("table").waitFor();
  out.notices = await page.getByRole("status").locator("li").allTextContents();
  await page.screenshot({
    path: "docs/evidence/19/06-compare-notices-1440.png",
    fullPage: true,
  });
  // back link
  await page.getByRole("link", { name: "Back to results" }).click();
  await page.getByRole("list", { name: "Ranked listings" }).waitFor();
  out.back = {
    url: page.url(),
    pressed: await page
      .getByRole("button", { name: /^Compare /, pressed: true })
      .count(),
  };
  return out;
};
