import { describe, expect, it, vi } from "vitest";
import { translations } from "../src/localization/translations";
import { translate, isLanguage } from "../src/localization/translate";
import {
  LANGUAGE_STORAGE_KEY,
  loadLanguagePreference,
  saveLanguagePreference,
} from "../src/localization/preferences";
import {
  qualityReportHtml,
  reportRange,
  summarizeQuality,
} from "../src/services/qualityReport";
import { emptyReportSettings } from "../src/services/reportSettings";

// Keep localization tests independent of Firebase/network initialization.
vi.mock("../src/services/reportSettings", () => ({
  emptyReportSettings: {
    company_name: "",
    address: "",
    phone: "",
    email: "",
    website: "",
    registration_number: "",
    logo_data_url: null,
    show_logo: true,
    show_company_name: true,
    show_address: true,
    show_phone: true,
    show_email: true,
    include_non_export_quality: false,
  },
}));

describe("language messages", () => {
  it("has Sinhala and Tamil text for every catalogue message with matching placeholders", () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const [source, values] of Object.entries(translations)) {
      expect(values.si, source).toMatch(/[\u0D80-\u0DFF]/);
      expect(values.ta, source).toMatch(/[\u0B80-\u0BFF]/);
      expect(placeholders(values.si), source).toEqual(placeholders(source));
      expect(placeholders(values.ta), source).toEqual(placeholders(source));
      expect(values.si + values.ta, source).not.toContain("\uFFFD");
    }
  });
  it("preserves grade codes, measurements, unknown messages and interpolated user content", () => {
    for (const language of ["en", "si", "ta"] as const) {
      for (const value of [
        "Alba",
        "C5 Special",
        "M4",
        "17.5 mm",
        "26.4 mm",
        "ADC 1750",
        "user@example.com",
        "An unknown server detail",
      ])
        expect(translate(value, language)).toBe(value);
      expect(translate("{name}", language, { name: "Home" })).toBe("Home");
    }
    expect(translate("  Welcome\n", "si")).toBe("  ආයුබෝවන්\n");
  });
  it("translates numeric cooldowns without changing the wait duration", () => {
    expect(
      translate("Too many attempts. Please wait 47 seconds before trying again.", "ta"),
    ).toContain("47");
    expect(
      translate("Too many attempts. Please wait 47 seconds before trying again.", "ta"),
    ).not.toContain("seconds");
    expect(
      translate(
        "Confirm sensor placement, then hold it steady for {count} new readings with the same sensor status.",
        "si",
        { count: 3 },
      ),
    ).toContain("3");
  });
  it("preserves distinct moisture results and accepts only supported codes", () => {
    for (const language of ["si", "ta"] as const) {
      const values = ["14% or below", "Above 14%", "Unavailable", "UNTOUCHED"].map(
        (text) => translate(text, language),
      );
      expect(new Set(values).size).toBe(4);
      expect(values[0]).toContain("14%");
      expect(values[1]).toContain("14%");
    }
    expect(["en", "si", "ta"].every(isLanguage)).toBe(true);
    expect([null, "", "fr", "SI", {}].some(isLanguage)).toBe(false);
  });
});

describe("saved language preference", () => {
  it("restores a selection on relaunch without storing account information", async () => {
    let stored: string | null = null;
    const storage = {
      getItem: vi.fn(async () => stored),
      setItem: vi.fn(async (_key: string, value: string) => {
        stored = value;
      }),
    };
    expect(await loadLanguagePreference(storage)).toBeNull();
    await saveLanguagePreference(storage, "ta");
    expect(storage.setItem).toHaveBeenCalledWith(LANGUAGE_STORAGE_KEY, "ta");
    expect(await loadLanguagePreference(storage)).toBe("ta");
    await saveLanguagePreference(storage, "si");
    expect(await loadLanguagePreference(storage)).toBe("si");
  });
  it("handles corrupt/read-failed storage and surfaces save failures", async () => {
    const storage = {
      getItem: vi.fn(async () => "corrupt"),
      setItem: vi.fn(async () => {
        throw new Error("full");
      }),
    };
    expect(await loadLanguagePreference(storage)).toBeNull();
    storage.getItem.mockRejectedValueOnce(new Error("denied"));
    expect(await loadLanguagePreference(storage)).toBeNull();
    await expect(saveLanguagePreference(storage, "si")).rejects.toThrow("full");
  });
});

it.each(["si", "ta"] as const)(
  "localizes the %s PDF without modifying company details or report calculations",
  (language) => {
    const now = new Date(2026, 11, 8, 12);
    const range = reportRange("day", now, "", "", language);
    const before = summarizeQuality([], range, now);
    const html = qualityReportHtml(
      [],
      range,
      "Yashnick <admin>",
      now,
      { ...emptyReportSettings, company_name: "Home", address: "12 <Street>" },
      language,
    );
    expect(html).toContain(`lang="${language}"`);
    expect(html).toContain(translate("Quality report", language));
    expect(html).toContain(translate("Non-comply", language));
    expect(html).toContain("<span>Home</span>");
    expect(html).toContain("12 &lt;Street&gt;");
    expect(html).toContain("Yashnick &lt;admin&gt;");
    expect(html).not.toContain("<admin>");
    expect(summarizeQuality([], range, now)).toEqual(before);
  },
);
