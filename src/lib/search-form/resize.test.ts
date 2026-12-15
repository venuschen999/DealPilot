import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_EDGE, fitWithin } from "./resize";

describe("fitWithin", () => {
  it("#16 AC2: scales the long side down to 1568 px", () => {
    expect(MAX_UPLOAD_EDGE).toBe(1568);
    expect(fitWithin(4032, 3024)).toEqual({ width: 1568, height: 1176 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1176, height: 1568 });
  });

  it("#16 AC2: keeps the aspect ratio, rounding to whole pixels", () => {
    expect(fitWithin(5000, 1)).toEqual({ width: 1568, height: 1 });
    expect(fitWithin(3000, 1999)).toEqual({ width: 1568, height: 1045 });
  });

  it("#16 AC2: never upscales a small image", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1568, 1568)).toEqual({ width: 1568, height: 1568 });
  });
});
