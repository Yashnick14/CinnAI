import { expect, it, vi } from "vitest";
import {
  translate,
  startTranslations,
  flushTranslations,
} from "../src/localization/translate";
it("keeps parameters, measurements, grades and email addresses out of requests", async () => {
  const request = vi.fn(async () => ({ Welcome: "<b>ආයුබෝවන්</b>", Above: "ඉහළ" }));
  const stop = startTranslations(
    { getItem: async () => null, setItem: async () => {} },
    request,
    vi.fn(),
  );
  for (const label of [
    "Welcome {name}",
    "Above 14%",
    "user@example.com",
    "Alba",
    "M4",
    "C5 Special",
    "17.5 mm",
    "ADC 1750",
  ])
    translate(label, "si", { name: "User" });
  await flushTranslations("si");
  expect(request).toHaveBeenCalledExactlyOnceWith("si", ["Welcome", "Above"]);
  expect(translate("Welcome {name}", "si", { name: "User" })).toBe("Welcome User");
  expect(translate("Above 14%", "si")).toBe("ඉහළ 14%");
  stop();
});
