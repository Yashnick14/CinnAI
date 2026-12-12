import { expect, it } from "vitest";
import { installCatalogue, translate } from "../src/localization/translate";

it("uses Azure copy ahead of offline labels without changing English or dynamic parameters", () => {
  expect(
    installCatalogue("si", {
      Welcome: "සාදරයෙන් පිළිගනිමු",
      "New label": "නව ලේබලය",
      "Above 14%": "වැරදි",
      "{name}": "වැරදි",
    }),
  ).toBe(true);
  expect(translate("Welcome", "si")).toBe("සාදරයෙන් පිළිගනිමු");
  expect(translate("New label", "si")).toBe("නව ලේබලය");
  expect(translate("Welcome", "en")).toBe("Welcome");
  expect(translate("Above 14%", "si")).toContain("14%");
  expect(translate("{name}", "si", { name: "User" })).toBe("User");
  expect(installCatalogue("ta", { Hello: "<script>தமிழ்</script>" })).toBe(false);
  expect(installCatalogue("ta", { Hello: "ආයුබෝවන්" })).toBe(false);
  expect(translate("New label", "ta")).toBe("New label");
});
