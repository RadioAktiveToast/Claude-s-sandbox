// Integrity checks for the Digital society case-study bank (src/bank/ds-cases.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const raw = readFileSync(join(root, "src/bank/ds-cases.json"), "utf8");
const bank = JSON.parse(raw);
const topicsFile = JSON.parse(readFileSync(join(root, "src/data/topics.json"), "utf8"));
const topicIds = new Set(topicsFile["ds-sl"].topics.map((t) => t.id));

const NOTICE = "Claude-written fictional scenario, not real data";
const TERMS = {
  p2: [
    ["Identify", "State", "Outline"],
    ["Explain", "Analyse", "Suggest"],
    ["Compare and contrast", "Compare", "Contrast"],
    ["Evaluate", "Discuss", "To what extent", "Examine", "Recommend"],
  ],
  p1: [
    ["Identify", "Describe", "Outline", "State", "Define"],
    ["Explain", "Analyse", "Distinguish", "Suggest"],
    ["Evaluate", "Discuss", "To what extent", "Examine", "Justify"],
  ],
};
const SHAPE = {
  p2: { marks: [2, 4, 6, 12], labels: ["1", "2", "3", "4"], total: 24, sources: 4 },
  p1: { marks: [6, 6, 8], labels: ["(a)", "(b)", "(c)"], total: 20, sources: 1 },
};
const filled = (v) => typeof v === "string" && v.trim().length > 0;
const words = (s) => s.trim().split(/\s+/).length;

test("bank is an array of at least 20 sets, 10 or more of each paper", () => {
  assert.ok(Array.isArray(bank));
  assert.ok(bank.length >= 20);
  assert.ok(bank.filter((s) => s.paper === "p1").length >= 10);
  assert.ok(bank.filter((s) => s.paper === "p2").length >= 10);
  assert.ok(bank.every((s) => s.paper === "p1" || s.paper === "p2"));
});

test("ids are unique and run DS01, DS02, ...", () => {
  bank.forEach((s, i) => assert.equal(s.id, "DS" + String(i + 1).padStart(2, "0")));
  assert.equal(new Set(bank.map((s) => s.id)).size, bank.length);
});

test("titles are unique (no repeated scenario)", () => {
  assert.equal(new Set(bank.map((s) => s.title)).size, bank.length);
});

test("top-level schema fields are present and non-empty", () => {
  for (const s of bank) {
    assert.equal(s.kind, "case", s.id);
    for (const k of ["id", "title", "sourceUrl", "rights"]) assert.ok(filled(s[k]), `${s.id} ${k}`);
    assert.equal(s.questionsWrittenBy, "Claude", s.id);
    assert.ok(["unverified", "confirmed"].includes(s.structureCheck?.status), s.id);
    assert.ok(filled(s.structureCheck.note), s.id);
    assert.ok(Array.isArray(s.topics) && s.topics.length >= 2, s.id);
    assert.ok(Array.isArray(s.sources) && Array.isArray(s.questions), s.id);
  }
});

test("each set has the right shape, marks, and command terms for its paper", () => {
  for (const s of bank) {
    const sh = SHAPE[s.paper];
    assert.equal(s.sources.length, sh.sources, s.id);
    assert.deepEqual(s.questions.map((q) => q.marks), sh.marks, s.id);
    assert.deepEqual(s.questions.map((q) => q.label), sh.labels, s.id);
    assert.equal(s.totalMarks, sh.total, s.id);
    assert.equal(s.questions.reduce((a, q) => a + q.marks, 0), s.totalMarks, s.id);
    s.questions.forEach((q, i) => {
      assert.ok(filled(q.text), `${s.id} q${q.label} text`);
      assert.ok(TERMS[s.paper][i].includes(q.commandTerm), `${s.id} q${q.label} term ${q.commandTerm}`);
      assert.ok(q.text.toLowerCase().includes(q.commandTerm.toLowerCase()), `${s.id} q${q.label} uses its term`);
    });
  }
});

test("Paper 2 sets: sources A to D, at least one table, questions point at sources", () => {
  for (const s of bank.filter((x) => x.paper === "p2")) {
    assert.deepEqual(s.sources.map((x) => x.label), ["Source A", "Source B", "Source C", "Source D"], s.id);
    assert.ok(s.sources.some((x) => x.kind === "table"), s.id);
    assert.ok(s.sources.some((x) => x.kind === "text"), s.id);
    for (const x of s.sources.filter((y) => y.kind === "table")) {
      assert.ok(x.text.split("\n").filter((l) => l.includes(" | ")).length >= 4, `${s.id} ${x.label} rows`);
    }
    assert.match(s.questions[0].text, /Source [A-D]/, s.id);
    assert.match(s.questions[1].text, /Source [A-D]/, s.id);
    assert.match(s.questions[2].text, /Source [A-D] and Source [A-D]/, s.id);
    assert.match(s.questions[3].text, /all the sources and your own knowledge/, s.id);
  }
});

test("source fields, notices, and lengths", () => {
  for (const s of bank) {
    for (const x of s.sources) {
      const where = `${s.id} ${x.label}`;
      assert.ok(filled(x.label) && filled(x.text), where);
      assert.ok(["text", "table"].includes(x.kind), where);
      assert.ok(["fictional", "us-gov", "open-license"].includes(x.origin), where);
      if (x.origin === "fictional") {
        assert.equal(x.notice, NOTICE, where);
        if (x.kind === "text") {
          const [lo, hi] = s.paper === "p2" ? [80, 160] : [60, 120];
          const n = words(x.text);
          assert.ok(n >= lo && n <= hi, `${where} has ${n} words`);
        }
      } else {
        assert.ok(filled(x.attribution), where);
        assert.match(x.url, /^https:\/\//, where);
        assert.ok(words(x.text) < 150, where);
        if (x.origin === "us-gov") assert.match(x.url, /^https:\/\/[^/]*\.(gov|mil)(\/|$)/, where);
      }
    }
    if (s.sources.every((x) => x.origin === "fictional")) assert.match(s.sourceUrl, /^Written for this bank, \d{4}-\d{2}-\d{2}$/, s.id);
  }
  assert.ok(bank.filter((s) => s.sources.some((x) => x.origin === "us-gov")).length <= 4);
});

test("topics exist in topics.json for ds-sl; each set has a content area and a context", () => {
  for (const s of bank) {
    for (const t of s.topics) assert.ok(topicIds.has(t), `${s.id} topic ${t}`);
    assert.ok(s.topics.some((t) => t.startsWith("3.")), s.id);
    assert.ok(s.topics.some((t) => t.startsWith("4.")), s.id);
  }
});

test("all seven content areas, contexts, and concepts are covered", () => {
  const used = new Set(bank.flatMap((s) => s.topics));
  for (const g of ["2", "3", "4"]) for (let i = 1; i <= 7; i++) assert.ok(used.has(`${g}.${i}`), `missing ${g}.${i}`);
});

test("no em dash, no double hyphen, no leaked-answer strings, no claim to be official", () => {
  assert.ok(!raw.includes("—"), "em dash");
  assert.ok(!raw.includes("--"), "double hyphen");
  const low = raw.toLowerCase();
  for (const b of ["model answer", "sample answer", "markscheme:", "award ", "points to include", "answers may include"]) {
    assert.ok(!low.includes(b), `banned string: ${b}`);
  }
  for (const s of bank) {
    for (const k of Object.keys(s)) assert.ok(!/answer|hint|markscheme|rubric/i.test(k), `${s.id} key ${k}`);
    for (const q of s.questions) assert.deepEqual(Object.keys(q).sort(), ["commandTerm", "label", "marks", "text"], s.id);
  }
});
