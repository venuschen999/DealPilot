import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

// Reads the generated client's view of prisma/schema.prisma, so these tests
// check the schema itself without needing a database.
const { models, enums } = Prisma.dmmf.datamodel;

function model(name: string) {
  const found = models.find((m) => m.name === name);
  if (!found) throw new Error(`model ${name} is missing from the schema`);
  return found;
}

function field(modelName: string, fieldName: string) {
  const found = model(modelName).fields.find((f) => f.name === fieldName);
  if (!found) throw new Error(`${modelName}.${fieldName} is missing`);
  return found;
}

function enumValues(name: string) {
  return enums.find((e) => e.name === name)?.values.map((v) => v.name);
}

describe("#13 AC1: application tables", () => {
  it("#13 AC1: defines the Platform, FlagStatus, FlagReason and Resolution enums", () => {
    expect(enumValues("Platform")).toEqual([
      "AMAZON",
      "EBAY",
      "WALMART",
      "BEST_BUY",
      "TARGET",
      "OTHER",
    ]);
    expect(enumValues("FlagStatus")).toEqual(["OPEN", "RESOLVED"]);
    expect(enumValues("FlagReason")).toEqual([
      "DIFFERENT_PRODUCT",
      "WRONG_COLOR_OR_SIZE",
      "WRONG_PRICE",
      "OTHER",
    ]);
    expect(enumValues("Resolution")).toEqual([
      "RELABEL_SIMILAR",
      "REMOVE_FROM_SEARCH",
      "BLOCK_EVERYWHERE",
      "DISMISSED",
    ]);
  });

  it("#13 AC1: WishlistItem stores a listing snapshot, unique per user and url", () => {
    expect(model("WishlistItem").uniqueFields).toEqual([["userId", "url"]]);
    expect(field("WishlistItem", "platform").type).toBe("Platform");
    expect(field("WishlistItem", "priceAtSave")).toMatchObject({
      type: "Decimal",
      isRequired: true,
      nativeType: ["Decimal", ["10", "2"]],
    });
    expect(field("WishlistItem", "priceNow")).toMatchObject({
      type: "Decimal",
      isRequired: false,
      nativeType: ["Decimal", ["10", "2"]],
    });
    expect(field("WishlistItem", "imageUrl").isRequired).toBe(false);
    expect(field("WishlistItem", "snapshot").type).toBe("Json");
    expect(field("WishlistItem", "savedAt").hasDefaultValue).toBe(true);
  });

  it("#13 AC1: SearchHistory records a query with its attributes", () => {
    expect(field("SearchHistory", "userId").type).toBe("String");
    expect(field("SearchHistory", "query").type).toBe("String");
    expect(field("SearchHistory", "attributes").type).toBe("Json");
    expect(field("SearchHistory", "createdAt").hasDefaultValue).toBe(true);
  });

  it("#13 AC1: SearchCache is keyed by a unique queryHash and expires", () => {
    expect(field("SearchCache", "queryHash").isId).toBe(true);
    expect(field("SearchCache", "payload").type).toBe("Json");
    expect(field("SearchCache", "expiresAt")).toMatchObject({
      type: "DateTime",
      isRequired: true,
    });
  });

  it("#13 AC1: SourceConfig has one row per platform, enabled by default", () => {
    expect(field("SourceConfig", "platform")).toMatchObject({
      type: "Platform",
      isId: true,
    });
    expect(field("SourceConfig", "enabled")).toMatchObject({
      type: "Boolean",
      default: true,
    });
    expect(field("SourceConfig", "updatedBy").isRequired).toBe(false);
    expect(field("SourceConfig", "updatedAt").isUpdatedAt).toBe(true);
  });

  it("#13 AC1: ApiUsage counts calls and cost per source and day", () => {
    expect(model("ApiUsage").uniqueFields).toEqual([["source", "date"]]);
    expect(field("ApiUsage", "date").nativeType).toEqual(["Date", []]);
    expect(field("ApiUsage", "calls")).toMatchObject({
      type: "Int",
      default: 0,
    });
    expect(field("ApiUsage", "estCostUsd")).toMatchObject({
      type: "Decimal",
      default: 0,
      nativeType: ["Decimal", ["10", "4"]],
    });
  });

  it("#13 AC1: MatchFlag is OPEN by default and records the admin's resolution", () => {
    expect(field("MatchFlag", "reason")).toMatchObject({
      type: "FlagReason",
      isRequired: true,
    });
    expect(field("MatchFlag", "status")).toMatchObject({
      type: "FlagStatus",
      default: "OPEN",
    });
    for (const name of ["listingUrl", "query", "queryHash"]) {
      expect(field("MatchFlag", name)).toMatchObject({
        type: "String",
        isRequired: true,
      });
    }
    expect(field("MatchFlag", "listing").type).toBe("Json");
    expect(field("MatchFlag", "attributes").type).toBe("Json");
    expect(field("MatchFlag", "resolution")).toMatchObject({
      type: "Resolution",
      isRequired: false,
    });
    for (const name of ["note", "adminNote", "resolvedBy", "resolvedAt"]) {
      expect(field("MatchFlag", name).isRequired).toBe(false);
    }
  });

  it("#13 AC1: ListingOverride is unique per listing and search, null meaning every search", () => {
    expect(model("ListingOverride").uniqueFields).toEqual([
      ["listingUrl", "queryHash"],
    ]);
    expect(field("ListingOverride", "queryHash").isRequired).toBe(false);
    expect(field("ListingOverride", "action")).toMatchObject({
      type: "Resolution",
      isRequired: true,
    });
    expect(field("ListingOverride", "createdBy").isRequired).toBe(true);
  });
});

describe("#13 AC2: User.defaultWeights and cascade on user delete", () => {
  it("#13 AC2: User.defaultWeights is optional JSON", () => {
    expect(field("User", "defaultWeights")).toMatchObject({
      type: "Json",
      isRequired: false,
    });
  });

  it.each([
    ["WishlistItem", "wishlist"],
    ["SearchHistory", "searches"],
    ["MatchFlag", "flags"],
  ])(
    "#13 AC2: deleting a User deletes their %s rows",
    (modelName, userListField) => {
      expect(field(modelName, "user")).toMatchObject({
        type: "User",
        isRequired: true,
        relationFromFields: ["userId"],
        relationToFields: ["id"],
        relationOnDelete: "Cascade",
      });
      expect(field("User", userListField)).toMatchObject({
        type: modelName,
        isList: true,
      });
    },
  );
});
