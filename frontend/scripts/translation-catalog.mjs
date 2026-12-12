import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

// Extract only static UI copy. Never collect runtime values, user text or credentials.
const messages = new Set();
const attributes = new Set([
  "title",
  "subtitle",
  "eyebrow",
  "label",
  "placeholder",
  "accessibilityLabel",
  "accessibilityHint",
  "confirm",
]);
function add(value) {
  const text = value.replace(/\s+/g, " ").trim();
  if (
    /[A-Za-z]{2}/.test(text) &&
    !["mm", "CinnAI", "Google", "YYYY-MM-DD", "CONFIDENCE"].includes(text)
  )
    messages.add(text);
}
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scan(file);
      continue;
    }
    if (!/\.tsx?$/.test(file)) continue;
    const source = ts.createSourceFile(
      file,
      fs.readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    function visit(node) {
      if (ts.isJsxText(node)) add(node.text);
      if (
        ts.isJsxAttribute(node) &&
        attributes.has(node.name.getText(source)) &&
        node.initializer &&
        ts.isStringLiteral(node.initializer)
      )
        add(node.initializer.text);
      if (
        ts.isCallExpression(node) &&
        ["t", "translate"].includes(node.expression.getText(source)) &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0])
      )
        add(node.arguments[0].text);
      // Include existing fallback messages, including computed labels and errors.
      if (
        file.endsWith(path.join("localization", "translations.ts")) &&
        ts.isVariableDeclaration(node) &&
        node.name.getText(source) === "translations"
      ) {
        for (const field of node.initializer.properties) add(field.name.text);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
}
scan("src");
const output = "../backend/app/cloud/ui_messages.json";
const data = JSON.stringify([...messages].sort(), null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (fs.readFileSync(output, "utf8").replace(/\r\n/g, "\n") !== data)
    throw new Error(
      "Run npm run translations:extract and commit the updated English catalogue.",
    );
} else fs.writeFileSync(output, data);
console.log(messages.size, "English UI messages");
