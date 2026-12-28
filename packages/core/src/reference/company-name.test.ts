import { describe, expect, it } from "vitest";
import { shortCompanyName } from "./company-name";

describe("shortCompanyName", () => {
  it.each([
    ["Micron Technology, Inc.", "Micron Technology"],
    ["NVIDIA Corporation", "NVIDIA"],
    ["Alphabet Inc. Class A", "Alphabet"],
    ["Tencent Holdings Ltd.", "Tencent"],
    ["ASML Holding N.V.", "ASML"],
    ["台积电", "台积电"],
    ["Meta Platforms", "Meta Platforms"],
    ["3M Company", "3M Company"],
    ["Costco", "Costco"],
  ])("shortens %s", (name, short) => {
    expect(shortCompanyName(name)).toBe(short);
  });
});
