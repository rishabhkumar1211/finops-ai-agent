// Builds dist/finops-desk-skill.zip with SKILL.md at the zip root (Agensi / SKILL.md standard).
// Checks before zipping: frontmatter parses, has name + description, name matches the folder,
// only documented frontmatter keys are used, scripts are executable, package is under 50 MB.
import fs from "node:fs";
import path from "node:path";
import archiver from "archiver";

const SKILL = "finops-desk";
const src = path.resolve("skill", SKILL);
const outDir = path.resolve("dist");
const outFile = path.join(outDir, `${SKILL}-skill.zip`);
const MAX_BYTES = 50 * 1024 * 1024;
// Fields documented in the SKILL.md format reference (agensi.io/learn/skill-md-format-reference).
const ALLOWED = new Set(["name", "description", "when_to_use", "argument-hint", "arguments", "allowed-tools",
  "context", "model", "effort", "disable-model-invocation", "hooks"]);

const fail = (msg) => { console.error(`package-skill: ${msg}`); process.exit(1); };

const skillMd = path.join(src, "SKILL.md");
if (!fs.existsSync(skillMd)) fail(`${path.relative(".", skillMd)} not found`);
const fm = fs.readFileSync(skillMd, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/);
if (!fm) fail("SKILL.md must start with a --- frontmatter block");

const fields = {};
for (const line of fm[1].split(/\r?\n/)) {
  if (!line.trim() || /^\s/.test(line)) continue; // blank or nested line
  const m = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
  if (!m) fail(`frontmatter line is not "key: value": ${line}`);
  const [, key, value] = m;
  if (!ALLOWED.has(key)) fail(`frontmatter key "${key}" is not in the SKILL.md format; put it in the Agensi listing instead`);
  const quoted = /^(["']).*\1$/.test(value);
  if (!quoted && /: |\s#/.test(value)) fail(`frontmatter "${key}" contains ": " or " #"; wrap the value in double quotes`);
  fields[key] = quoted ? value.slice(1, -1) : value;
}
if (!fields.name || !fields.description) fail("frontmatter needs name and description");
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fields.name)) fail(`name "${fields.name}" must be lowercase letters, numbers and hyphens`);
if (fields.name !== SKILL) fail(`name "${fields.name}" must match the folder name "${SKILL}"`);

// Scripts must be executable on Linux/Mac; the zip keeps file modes.
const scriptsDir = path.join(src, "scripts");
if (fs.existsSync(scriptsDir)) for (const f of fs.readdirSync(scriptsDir)) fs.chmodSync(path.join(scriptsDir, f), 0o755);

fs.mkdirSync(outDir, { recursive: true });
const zip = archiver("zip", { zlib: { level: 9 } });
const done = new Promise((resolve, reject) => {
  const stream = fs.createWriteStream(outFile).on("close", resolve).on("error", reject);
  zip.on("error", reject).pipe(stream);
});
zip.glob("**/*", { cwd: src, ignore: ["**/.DS_Store", "**/node_modules/**"] });
await zip.finalize();
await done;

const size = fs.statSync(outFile).size;
if (size > MAX_BYTES) fail(`zip is ${size} bytes; Agensi's limit is 50 MB`);
console.log(`Wrote ${path.relative(".", outFile)} (${(size / 1024).toFixed(1)} KB)`);
