export type Language = "en" | "si" | "ta";
type Target = Exclude<Language, "en">;
export type MessageValues = Record<string, string | number>;
export const languages = [
  { code: "en", name: "English" },
  { code: "si", name: "සිංහල" },
  { code: "ta", name: "தமிழ்" },
] as const;
export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "si" || value === "ta";
}
export const localeFor = (language: Language) =>
  ({ en: "en-LK", si: "si-LK", ta: "ta-LK" })[language];

type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, data: string): Promise<void>;
};
type RequestLabels = (language: Target, texts: string[]) => Promise<unknown>;
const label = /^[A-Za-z .,!?'"’“”():;…/–—&%+#-]{2,240}$/;
const script = { si: /[\u0D80-\u0DFF]/, ta: /[\u0B80-\u0BFF]/ };

function createQueue(
  language: Target,
  storage: Storage,
  request: RequestLabels,
  refresh: () => void,
) {
  const key = "@cinnai/ui-v2/" + language;
  const cache = new Map<string, string>();
  const pending = new Set<string>();
  const retry = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let restored = false;
  let closed = false;

  function accept(source: string, value: unknown) {
    if (
      typeof value !== "string" ||
      !script[language].test(value) ||
      /[<>{}0-9]/.test(value) ||
      value.length > 960
    )
      return false;
    cache.set(source, value);
    if (cache.size > 2000) cache.delete(cache.keys().next().value!);
    return true;
  }

  async function drain() {
    if (!restored) {
      restored = true;
      try {
        const saved = JSON.parse((await storage.getItem(key)) || "{}");
        for (const [source, value] of Object.entries(saved)) accept(source, value);
        if (!closed && cache.size) refresh();
      } catch {
        /* Missing or damaged local data can be fetched again. */
      }
    }
    while (!closed && pending.size) {
      const batch = Array.from(pending).slice(0, 32);
      const missing = batch.filter((s) => !cache.has(s));
      let changed = false;
      try {
        if (missing.length) {
          const data = await request(language, missing);
          if (closed) return;
          if (data && typeof data === "object") {
            for (const s of missing) {
              if (accept(s, (data as Record<string, unknown>)[s])) changed = true;
            }
          }
        }
      } catch {
        /* Keep English on screen while offline. */
      }
      for (const s of batch) {
        pending.delete(s);
        if (!cache.has(s)) retry.set(s, Date.now() + 60000);
      }
      if (changed && !closed) {
        refresh();
        try {
          await storage.setItem(key, JSON.stringify(Object.fromEntries(cache)));
        } catch {
          /* The in-memory cache remains available. */
        }
      }
    }
  }

  function flush(): Promise<void> {
    if (running) return running;
    running = drain().finally(() => {
      running = undefined;
    });
    return running;
  }
  return {
    flush,
    close() {
      closed = true;
      clearTimeout(timer);
    },
    read(source: string) {
      const hit = cache.get(source);
      if (hit) return hit;
      if (!pending.has(source) && (retry.get(source) ?? 0) <= Date.now()) {
        retry.delete(source);
        pending.add(source);
        // Coalesce visible labels from the same render into one request.
        if (!timer)
          timer = setTimeout(() => {
            timer = undefined;
            void flush();
          }, 40);
      }
      return source;
    },
  };
}

let queues: Record<Target, ReturnType<typeof createQueue>> | undefined;
export function startTranslations(
  storage: Storage,
  request: RequestLabels,
  refresh: () => void,
) {
  const active = {
    si: createQueue("si", storage, request, refresh),
    ta: createQueue("ta", storage, request, refresh),
  };
  queues = active;
  return () => {
    active.si.close();
    active.ta.close();
    if (queues === active) queues = undefined;
  };
}

/** Wait for new labels before generating a non-reactive PDF. */
export async function flushTranslations(language: Language) {
  if (language !== "en") await queues?.[language].flush();
}

// Keep identifiers, grade codes, measurements and template arguments on device.
const protectedParts =
  /(\{\w+\}|\b(?:CinnAI|Alba|C5 Special|[CMH]\d|ADC|ESP32|Google|Wi-Fi|mm|kg|cm|PDF|CSV|API|English|YYYY-MM-DD)\b|\d+(?:[.,]\d+)?%?)/gi;
export function translate(
  text: string,
  language: Language,
  values: MessageValues = {},
): string {
  if (
    language === "en" ||
    !queues ||
    /[@<>\\]|:\/\/|[\u0B80-\u0BFF\u0D80-\u0DFF]/.test(text) ||
    /\b[a-f0-9]{8,}\b/i.test(text)
  )
    return interpolate(text, values);
  const queue = queues[language];
  const parts = text.split(protectedParts);
  const result = parts
    .map((part, index) => {
      if (index % 2) return part;
      const source = part.trim().replace(/\s+/g, " ");
      if (!label.test(source) || !/[A-Za-z]{2}/.test(source)) return part;
      return part.replace(/\S[\s\S]*\S/, () => queue.read(source));
    })
    .join("");
  return interpolate(result, values);
}
function interpolate(text: string, values: MessageValues) {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : match,
  );
}
