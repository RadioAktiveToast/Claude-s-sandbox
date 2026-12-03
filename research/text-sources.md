# Text sourcing rules: public domain in the US and Spain

All URLs accessed 2026-11-16 (fetched with curl, HTTP 200 unless stated). Candidates are in `text-candidates.json`.

## 1. United States

- Works first published **before 1931** are in the public domain as of 1 January 2026 ("Before 1931 ... In the public domain due to copyright expiration"). On 1 January 2027 this becomes "before 1932". Source: Cornell University Library, *Copyright Term and the Public Domain in the United States* (Hirtle chart, "current as of 1 January 2026"), https://guides.library.cornell.edu/copyright/publicdomain.
- The student's "first published before 1930" is one year stricter than needed, so it is safe for the US.

## 2. Spain

- General term: life + 70 years (art. 26 TRLPI), counted from 1 January of the year after death (art. 30).
- **Authors who died before 7 December 1987**: Disposición transitoria cuarta of the TRLPI (Real Decreto Legislativo 1/1996) says their exploitation rights "tendrán la duración prevista en la Ley de 10 de enero de 1879". Article 6 of that 1879 law gives **80 years after death**. Sources: https://www.boe.es/buscar/act.php?id=BOE-A-1996-8930 and https://www.boe.es/buscar/doc.php?id=BOE-A-1879-40001.
- Counting conservatively from 1 January after death:
  - **During 2026: safe if the author died in 1945 or earlier.**
  - **During 2027: safe if the author died in 1946 or earlier.**
  - Authors who died 1946-1949 stay protected in Spain until 1 January 2027-2030.
- **The draft rule ("author died before 1950") is NOT strict enough for Spain.** It would wrongly admit, for example, Willa Cather (d. 1947), Claude McKay (d. 1948) and Sarojini Naidu (d. 1949), and from the US-only side Robert Frost (d. 1963) or W. E. B. Du Bois (d. 1963), whose pre-1931 books are on Project Gutenberg.
- Public-domain works must still respect authorship and integrity (art. 41): name the author and mark cuts with [...].

## 3. Safe working rule

Use a text only if ALL hold:
1. written originally in English (no translator involved);
2. first published before 1930;
3. **every** author, and any editor whose words or arrangement you copy, died in **1945 or earlier**;
4. you copy only the old text, not anything a modern hand added.

Record: author, dates, title, first-publication year, Gutenberg ID and URL, date accessed, and "Public domain in the US (published before 1931) and Spain (author d. <year>; 80 years p.m.a., TRLPI DT 4ª)".

## 4. Translations

A translation is a separate protected work: TRLPI art. 11.1º (derivative works: "traducciones y adaptaciones"); 17 U.S.C. § 101 defines a translation as a "derivative work" (https://www.copyright.gov/title17/92chap1.html). So a translated text is usable only if the **translator** also meets the rule (died 1945 or earlier; translation published before 1930). The same logic covers annotations, revisions and modernised editions (art. 11.2º). The brief avoids the issue by excluding translations.

## 5. US government works and CC BY

- 17 U.S.C. § 105: no US copyright in "any work of the United States Government", defined in § 101 as a work "prepared by an officer or employee of the United States Government as part of that person's official duties" (same URL).
- Not covered: text written by contractors or grantees; third-party photos, charts, logos and quotations inside a government document; works of **state and local** governments; agency seals and logos.
- **Spain caveat:** § 105 removes US copyright only. US agencies generally reserve the position that their works may be protected abroad (I did not verify this from a primary source today). For Spain, keep each stimulus quote under 200 words and attributed, which fits the quotation limit in art. 32 TRLPI, or prefer CC BY sources.
- Attribution: "Source: [agency], *[title]* ([year]), [URL]. US Government work." Do not imply endorsement.
- **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/legalcode.en, section 3(a)): reuse is allowed, including adaptation, if you name the creator as requested, keep the copyright and licence notice, link to the source and the licence where practical, and say whether you changed the material. No extra restrictions may be added, and no endorsement implied. Our World in Data states its own content is CC BY; the European Commission legal notice (https://commission.europa.eu/legal-notice_en) licenses EU-owned content CC BY 4.0. Third-party material on those pages is excluded.

## 6. Traps

- **Modern material inside Gutenberg files.** Found today: Irving Howe's introduction (d. 1993) in *Winesburg, Ohio* (416); Siegfried Sassoon's introduction (d. 1967) in Owen's *Poems* (1034); Edmund Blunden's editing (d. 1974) in Clare (8672); H. J. C. Grierson's apparatus (d. 1960) in Donne (48688); Montague Summers (d. 1948) in Behn (29854); Gordon Bottomley (d. 1948) in Rosenberg (66889).
- **Anthologies** mix safe and unsafe authors (for example *The Book of American Negro Poetry*, 11986).
- **Dickinson**: only the 1890s edited texts are free; the 1955 and 1998 scholarly texts are not.
- **Posthumous first publication** (Hopkins 1918, Owen 1920, Mansfield 1923, Pepys): fine here, since all appeared before 1930, but record the real first-publication year.
- **Gutenberg's own header and licence** are not part of the work, and "public domain in the USA" on Gutenberg says nothing about Spain.
- **Self-translation** (most Tagore) counts as translation; his *Nationalism* lectures were written in English.
- **Not CC BY**: Wikipedia (BY-SA), UNESCO (BY-SA IGO), ITU reports (BY-NC-SA).
- **Living web pages** (FDA, OWID, European Commission, NTIA): save the wording and date.
- **Unverified today**: gao.gov, cisa.gov, bls.gov and hhs.gov returned 403 and ftc.gov 404 to automated fetches; those five entries are marked `verifiedFetch: false`.
