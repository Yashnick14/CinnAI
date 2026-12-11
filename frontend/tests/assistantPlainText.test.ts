import { expect, it } from "vitest";
import { assistantPlainText } from "../src/utils/assistantPlainText";
it("removes bold and escaped emphasis from assistant answers", () => {
  expect(assistantPlainText("**Application Result** ***M4***")).toBe(
    "Application Result M4",
  );
  expect(
    assistantPlainText(String.raw`\*\*Application Result\*\* \*\*\*M4\*\*\*`),
  ).toBe("Application Result M4");
  expect(assistantPlainText("This is *important*.")).toBe("This is important.");
});
it("preserves arithmetic and gives list items plain bullets", () => {
  expect(assistantPlainText("26.4 * 2 = 52.8\n* Keep dry\n* Avoid mould")).toBe(
    "26.4 * 2 = 52.8\n• Keep dry\n• Avoid mould",
  );
});
