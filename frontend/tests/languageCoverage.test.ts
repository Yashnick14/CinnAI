import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
const catalogue = new Set<string>(
  JSON.parse(
    fs.readFileSync(path.resolve("../backend/app/cloud/ui_messages.json"), "utf8"),
  ),
);

it("covers literal screen copy, input placeholders and accessibility labels", () => {
  const missing = new Set<string>();
  const identifiers = new Set(["mm", "CinnAI", "Google", "YYYY-MM-DD", "CONFIDENCE"]);
  function check(value: string) {
    const text = value.replace(/\s+/g, " ").trim();
    if (/[A-Za-z]{2}/.test(text) && !identifiers.has(text) && !catalogue.has(text))
      missing.add(text);
  }
  function scan(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(file);
      else if (file.endsWith(".tsx")) {
        const source = ts.createSourceFile(
          file,
          fs.readFileSync(file, "utf8"),
          ts.ScriptTarget.Latest,
          true,
          ts.ScriptKind.TSX,
        );
        function visit(node: ts.Node) {
          if (ts.isJsxText(node)) check(node.text);
          if (
            ts.isJsxAttribute(node) &&
            [
              "title",
              "subtitle",
              "eyebrow",
              "label",
              "placeholder",
              "accessibilityLabel",
              "accessibilityHint",
            ].includes(node.name.getText(source)) &&
            node.initializer &&
            ts.isStringLiteral(node.initializer)
          )
            check(node.initializer.text);
          ts.forEachChild(node, visit);
        }
        visit(source);
      }
    }
  }
  scan(path.resolve("src/screens"));
  scan(path.resolve("src/components"));
  expect([...missing]).toEqual([]);
});
