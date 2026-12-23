// Runs actionlint (compiled to WebAssembly) over every checked-in workflow.
// Keeps CI YAML honest without downloading a Go binary.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createLinter } from "actionlint";

const dir = ".github/workflows";
const files = (await readdir(dir)).filter(
  (name) => name.endsWith(".yml") || name.endsWith(".yaml"),
);

if (files.length === 0) {
  console.log("actionlint: no workflows found");
  process.exit(0);
}

const linter = await createLinter();
const problems = [];
for (const name of files) {
  const path = join(dir, name);
  problems.push(...linter(await readFile(path, "utf8"), path));
}

if (problems.length > 0) {
  for (const problem of problems) {
    console.error(
      `${problem.file}:${problem.line}:${problem.column}: ${problem.message} [${problem.kind}]`,
    );
  }
  process.exit(1);
}

console.log(`actionlint: ${files.length} workflow(s) checked`);
