// Builds dist/finops-desk-skill.zip with SKILL.md at the zip root (Agensi / SKILL.md standard).
import fs from "node:fs";
import path from "node:path";
import archiver from "archiver";

const src = path.resolve("skill/finops-desk");
const outDir = path.resolve("dist");
const outFile = path.join(outDir, "finops-desk-skill.zip");

if (!fs.existsSync(path.join(src, "SKILL.md"))) throw new Error("skill/finops-desk/SKILL.md not found");
const head = fs.readFileSync(path.join(src, "SKILL.md"), "utf8");
const fm = head.match(/^---\r?\n([\s\S]*?)\r?\n---/);
if (!fm || !/^name:\s*\S+/m.test(fm[1]) || !/^description:\s*\S+/m.test(fm[1])) throw new Error("SKILL.md needs frontmatter with name and description");

fs.mkdirSync(outDir, { recursive: true });
const zip = archiver("zip", { zlib: { level: 9 } });
zip.pipe(fs.createWriteStream(outFile));
zip.glob("**/*", { cwd: src, ignore: ["**/.DS_Store", "**/node_modules/**"] });
await zip.finalize();
console.log(`Wrote ${path.relative(".", outFile)}`);
