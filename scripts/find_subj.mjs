// Which words of an episode are verbs in the subjunctive: Leyendas keeps a subjunctive streak on them
// (a line with one, answered with it right, adds one; got wrong, it ends the streak), with its own dice.
// Writes transcript.json `subj`: { "<segment index>": [word index, ...] }, word indices into segment.words,
// and `subjWords`, the same words as written, so a later edit of a line can be noticed.
//   node scripts/find_subj.mjs media/<id> [--force]
// Uses the API if ANTHROPIC_API_KEY is set, otherwise the Claude Code CLI (`claude -p`), like find_names.mjs.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import Anthropic from "@anthropic-ai/sdk";

const dir = process.argv[2];
if (!dir) { console.error("usage: node scripts/find_subj.mjs media/<id> [--force]"); process.exit(1); }
const file = path.join(dir, "transcript.json");
const T = JSON.parse(fs.readFileSync(file, "utf8"));
if (T.subj && !process.argv.includes("--force")) { console.log(`${dir}: already tagged (${Object.values(T.subj).flat().length} words)`); process.exit(0); }
if (/-en$/.test(path.basename(dir)) || (T.lang && T.lang !== "es")) { console.log(`${dir}: not Spanish, skipped`); process.exit(0); }

const system = `You tag Spanish verbs in the subjunctive mood, for a listening trainer that keeps a streak on them.

You get numbered lines of one episode's transcript (spoken Spanish, mostly Latin American dubbing or speech). Each word carries its index in brackets: "12: Quiero[0] que[1] vengas[2]". Use the whole episode as context.

Tag every word that is a verb form in the subjunctive, of any type:
- present (vengas, sea, haya, tengamos), imperfect in -ra or -se (fuera, tuviese, quisiera, pudiera), future subjunctive (fuere)
- the auxiliary of compound tenses: haya / hubiera / hubiese (tag the auxiliary only, not the participle)
- commands that use the subjunctive form: usted / ustedes commands (venga usted, siéntense, no se preocupe), negative tú/vosotros commands (no vayas, no lo hagas), and nosotros commands (vámonos, hagamos), including with pronouns attached (dígame, hágalo)
- after ojalá, para que, aunque (hypothetical), como si, etc.; quisiera / pudiera / debiera used for politeness count too

Do not tag:
- indicative or other forms that look alike: "fuera" meaning outside, "este" without accent as a demonstrative, "sé", "como"; decide from the sentence
- frozen fillers and interjections that no longer work as verbs: "o sea", "¡vaya!", "¡venga!" (come on), "digamos" (let's say, as a filler), "es decir"
- infinitives, participles, gerunds and affirmative tú commands (ven, haz, dime)

Reply with only a JSON object mapping line numbers to arrays of word indices, listing only lines with at least one: {"12": [2], "40": [5, 9]}. If there are none, reply {}.`;

const lines = T.segments.map((s, si) => [si, (s.words || []).map((w, i) => `${w.w}[${i}]`).join(" ")]).filter(([, t]) => t);
const CHUNK = 150, PAR = 3;
const chunks = [];
for (let i = 0; i < lines.length; i += CHUNK) chunks.push(lines.slice(i, i + CHUNK));

function viaCli(input) {
  return new Promise((resolve, reject) => {
    const args = ["-p", "--output-format", "json", "--system-prompt", system, "--tools", "",
      "--strict-mcp-config", "--no-session-persistence", "--model", "claude-opus-5-5", "--effort", "medium"];
    const p = spawn(process.env.CLAUDE_BIN || "claude", args, { cwd: os.tmpdir(), stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (code) => {
      try { const r = JSON.parse(out); if (r.is_error) return reject(new Error(r.result)); resolve(r.result); }
      catch { reject(new Error(`claude -p exited ${code}: ${(err || out).slice(0, 300)}`)); }
    });
    p.stdin.end(input);
  });
}
async function viaApi(input) {
  const msg = await new Anthropic().messages.stream({
    model: "claude-opus-5-5", max_tokens: 16000, thinking: { type: "adaptive" }, output_config: { effort: "medium" },
    system, messages: [{ role: "user", content: input }],
  }).finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("Claude declined");
  return msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}
async function tag(chunk, k) {
  const input = chunk.map(([si, t]) => `${si}: ${t}`).join("\n");
  for (let attempt = 1; ; attempt++) {
    try {
      const text = process.env.ANTHROPIC_API_KEY ? await viaApi(input) : await viaCli(input);
      const m = text.match(/\{[\s\S]*\}/);
      if (!m) throw new Error("no JSON in reply");
      console.log(`${dir}: part ${k + 1}/${chunks.length} done`);
      return JSON.parse(m[0]);
    } catch (e) {
      if (attempt >= 3) throw e;
      console.log(`${dir}: part ${k + 1} failed (${e.message.slice(0, 120)}), again`);
    }
  }
}

const results = new Array(chunks.length);
let next = 0;
await Promise.all(Array.from({ length: Math.min(PAR, chunks.length) }, async () => {
  while (next < chunks.length) { const k = next++; results[k] = await tag(chunks[k], k); }
}));

const subj = {}, subjWords = {};
for (const r of results) for (const [key, idx] of Object.entries(r)) {
  const si = +key, words = T.segments[si]?.words;
  if (!words) continue;
  const ok = [...new Set((Array.isArray(idx) ? idx : []).map(Number))].filter((i) => Number.isInteger(i) && words[i]).sort((a, b) => a - b);
  if (!ok.length) continue;
  subj[si] = ok;
  subjWords[si] = ok.map((i) => words[i].w);
}
// re-read, in case the transcript was edited while Claude worked
const T2 = JSON.parse(fs.readFileSync(file, "utf8"));
T2.subj = subj; T2.subjWords = subjWords;
fs.writeFileSync(file, JSON.stringify(T2));
const all = Object.values(subjWords).flat();
console.log(`${dir}: ${all.length} subjunctive words in ${Object.keys(subj).length} lines: ${all.slice(0, 40).join(", ")}${all.length > 40 ? "…" : ""}`);
