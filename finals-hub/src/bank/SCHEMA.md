# Prompt bank schema

Three JSON files, each a plain array of items. The build inlines them into `dist/finals-hub.html`.
To add an item: append an object with a new unique `id`, run `node build.mjs`, then `node --test tests/`.

Rules for every item
- No model answers, sample responses, or answer hints anywhere.
- Every question was written by Claude and is shown with the label "Claude-written". Never call it an official IB question.
- Text may contain only plain characters: no em dashes (U+2014) in Claude-written text (questions, stimuli, notes). Quoted public-domain text keeps its original punctuation.

## `english-poems.json` and `english-prose.json`

```json
{
  "id": "EP01",                      // EP01.. for poems, ER01.. for prose
  "kind": "poem",                    // "poem" | "prose"
  "form": "Poetry",                  // "Poetry" | "Prose fiction" | "Prose non-fiction"
  "title": "Title of the poem or passage",
  "author": "Full Name",
  "authorBorn": 1830,
  "authorDied": 1886,                // must be 1945 or earlier
  "firstPublished": 1890,            // must be before 1930
  "workTitle": "Book the text comes from",
  "excerptNote": "Complete poem" ,   // or e.g. "Chapter 2, opening paragraphs; excerpt"
  "text": "Verbatim text. \n for line breaks, \n\n between stanzas or paragraphs.",
  "sourceUrl": "https://www.gutenberg.org/ebooks/12345",
  "rights": "One line: why this is public domain in the US and Spain.",
  "guidingQuestions": ["One question", "Optional second question"],   // 1 or 2
  "questionsWrittenBy": "Claude",
  "structureCheck": { "status": "unverified", "note": "How the item matches official Paper 1 practice (length, one guiding question on a central technical or formal aspect)." }
}
```
Length: poems 14 to 45 lines; prose 450 to 700 words. Written originally in English (no translations).
`structureCheck.status` is `"confirmed"` only when checked against an official IB document that was actually opened; otherwise `"unverified"`.

## `ds-cases.json`

Two shapes of set, matching the two exam papers (see `src/data/assessment.json`):
- `"paper": "p2"`: four sources (A to D) and four questions worth 2, 4, 6, and 12 marks (24 total, 75 minutes).
- `"paper": "p1"`: one short stimulus and one question with parts (a) 6, (b) 6, (c) 8 marks (20 total; two of these make a 90 minute Paper 1).

```json
{
  "id": "DS01",
  "kind": "case",
  "paper": "p2",                     // "p1" | "p2"
  "title": "Short neutral title",
  "topics": ["3.1", "4.4"],          // topic ids from src/data/topics.json for ds-sl (content 3.x, contexts 4.x, concepts 2.x)
  "sources": [
    {
      "label": "Source A",
      "kind": "text",                // "text" | "table"
      "origin": "fictional",         // "fictional" | "us-gov" | "open-license"
      "text": "The stimulus text. Tables as plain text rows.",
      "notice": "Claude-written fictional scenario, not real data",   // exact string, required when origin is "fictional"
      "attribution": "",             // required when origin is "us-gov" or "open-license"
      "url": ""                      // required when origin is "us-gov" or "open-license"
    }
  ],
  "questions": [
    { "label": "1", "commandTerm": "Identify", "text": "Question text.", "marks": 2 }
  ],
  "totalMarks": 24,
  "sourceUrl": "",                   // main source URL, or "Written for this bank, 2026-11-16" when every source is fictional
  "rights": "One line rights note.",
  "questionsWrittenBy": "Claude",
  "structureCheck": { "status": "unverified", "note": "Which official structure the set copies and how it was checked." }
}
```
