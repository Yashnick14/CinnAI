import { expect, it, vi } from "vitest";
import {
  translate,
  startTranslations,
  flushTranslations,
} from "../src/localization/translate";

it("batches visible labels, separates languages and restores cached translations offline", async () => {
  const saved = new Map<string, string>();
  const storage = {
    getItem: async (k: string) => saved.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      saved.set(k, v);
    },
  };
  const request = vi.fn(async (lang: string, labels: string[]) =>
    Object.fromEntries(
      labels.map((s) => [s, lang === "si" ? "තෙතමනය මනින්න" : "ஈரப்பதத்தை அளவிடவும்"]),
    ),
  );
  const stop = startTranslations(storage, request, vi.fn());
  expect(translate("Capture Moisture", "en")).toBe("Capture Moisture");
  for (const text of ["Capture Moisture", "Capture Moisture", "Recapture Moisture"])
    translate(text, "si");
  await flushTranslations("si");
  expect(request).toHaveBeenCalledExactlyOnceWith("si", [
    "Capture Moisture",
    "Recapture Moisture",
  ]);
  expect(translate("Capture Moisture", "si")).toBe("තෙතමනය මනින්න");
  translate("Capture Moisture", "ta");
  await flushTranslations("ta");
  expect(translate("Capture Moisture", "ta")).toBe("ஈரப்பதத்தை அளவிடவும்");
  stop();
  const offline = vi.fn().mockRejectedValue(new Error("offline"));
  const end = startTranslations(storage, offline, vi.fn());
  translate("Capture Moisture", "si");
  await flushTranslations("si");
  expect(translate("Capture Moisture", "si")).toBe("තෙතමනය මනින්න");
  expect(offline).not.toHaveBeenCalled();
  translate("Unknown", "si");
  await flushTranslations("si");
  expect(translate("Unknown", "si")).toBe("Unknown");
  end();
});
