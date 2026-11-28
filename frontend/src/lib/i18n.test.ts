import { describe, expect, it } from "vitest";
import { t, uiLangOf } from "./i18n";
import { spokenForReader } from "../components/ui";

describe("i18n", () => {
  it("Tanglish uses the English interface", () => expect(uiLangOf("ta-en")).toBe("en"));
  it("has Tamil and Hindi strings for the primary action", () => {
    expect(t("startSpeaking", "ta")).toMatch(/[஀-௿]/);
    expect(t("startSpeaking", "hi")).toMatch(/[ऀ-ॿ]/);
  });
});
describe("screen-reader math", () => {
  it("reads symbols as words", () => expect(spokenForReader("2x + 4 = 10")).toBe("2x plus 4 equals 10"));
  it("reads minus sign", () => expect(spokenForReader("2x − 6")).toBe("2x minus 6"));
});
