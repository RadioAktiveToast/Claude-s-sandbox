# Bank verification (2026-11-20)

## Rights rule (primary sources fetched)
- US: Cornell chart (current as of 1 Jan 2026): first published before 1931 is public domain; 17 USC 304 gives 95 years (copyright.gov). From 1 Jan 2027: before 1932.
- Spain: TRLPI art. 26 life+70, counted from 1 January after death (art. 30); DT 4a applies the 1879 law to authors dead before 7 Dec 1987; its art. 6 gives 80 years (BOE).
- **Safe cutoff: author died 1945 or earlier** (free from 1 Jan 2026); 1946 from 1 Jan 2027. The builders' rule (died 1945 or earlier, published before 1930) is correct, slightly stricter than the US needs. Bank maxima: death 1941, publication 1925. Lawrence (d. 1930, 1923) passes both rules.

## English items (30)
gutenberg.org returned 503; I used the pglaf mirror (same ebook numbers). Contiguous whitespace-normalized match: 26 exact. EP03 differs only in first-word case (disclosed); ER09, ER12, ER13 only by removed italic underscores (undisclosed). Line and word counts in range; all original English.
`*` = rights fine, but the structureCheck label needs fixing (Failure 1).

| id | author | died | pub | verdict | evidence |
|---|---|---|---|---|---|
| EP01 | Herbert | 1633 | 1633 | OK* | Palgrave (d.1897) text; 2 questions, note says one |
| EP02 | Bradstreet | 1672 | 1678 | OK | Campbell quote; matches Wikisource 1678 spelling |
| EP03 | Wheatley | 1784 | 1773 | OK | 1773 book; first-word case change disclosed |
| EP04 | Wordsworth | 1850 | 1807 | OK | 1807 vol. 1, exact |
| EP05 | E. Bronte | 1848 | 1846 | OK | 1846 volume, exact |
| EP06 | Whitman | 1892 | 1865 | OK | Drum-Taps poem, later LoG text, disclosed |
| EP07 | Arnold | 1888 | 1867 | OK* | 1891 works; 2 questions, note says one |
| EP08 | Dutt | 1877 | 1882 | OK | 1885 ebook; Gosse memoir outside excerpt; sources say 1881 or 1882 |
| EP09 | Levy | 1889 | 1889 | OK | 1889 book, exact |
| EP10 | Dickinson | 1886 | 1890 | OK* | 1890 Todd/Higginson text (matches Wikipedia table); editors d.1911, 1932; 2 questions, note says one |
| EP11 | Dunbar | 1906 | 1899 | OK | 1899 confirmed (Wikipedia); 1913 collected text |
| EP12 | Yeats | 1939 | 1917 | OK | 1919 Macmillan text; Cuala 1917 |
| EP13 | E. Thomas | 1917 | 1917 | OK | Poems, Oct 1917, exact |
| EP14 | J. W. Johnson | 1938 | 1917 | OK | 1917 book, exact |
| EP15 | D. H. Lawrence | 1930 | 1923 | OK | Passes builders' and safe rule; 1923 Seltzer text |
| ER01 | Defoe | 1731 | 1722 | OK | exact |
| ER02 | Swift | 1745 | 1729 | OK | exact |
| ER03 | Wollstonecraft | 1797 | 1796 | OK | Cassell 1889; H. M. intro outside excerpt |
| ER04 | Austen | 1817 | 1817 | OK | Dec 1817 flagged in note |
| ER05 | Dickens | 1870 | 1852 | OK | serial 1852, exact |
| ER06 | Lincoln | 1865 | 1865 | OK* | complete; 696 words; 2 questions |
| ER07 | Schreiner | 1920 | 1883 | OK | exact |
| ER08 | Twain | 1910 | 1883 | OK | exact |
| ER09 | Lawson | 1922 | 1892 | OK* | italics markers removed; 2 questions |
| ER10 | Chopin | 1904 | 1893 | OK | Vogue 1893; exact |
| ER11 | Zitkala-Sa | 1938 | 1900 | OK | text from 1921 book, not 1900 magazine |
| ER12 | Sui Sin Far | 1914 | 1909 | OK | italics markers removed |
| ER13 | Joyce | 1941 | 1914 | OK* | italics markers removed; 2 questions |
| ER14 | Mansfield | 1923 | 1920 | OK | 1922 book text; 1920 magazine |
| ER15 | Woolf | 1941 | 1925 | OK | ebook is a 1960s Harcourt printing; words identical to Gutenberg Australia |

No item is DOUBTFUL or PROBLEM for rights.

## Digital Societies (20)
- All 20 sets: every source fictional with the exact notice; no us-gov or open-license sources. Marks and command terms match ib-assessment.json (P2 2/4/6/12, four sources; P1 6/6/8). No em dashes or answer fields; each question shows a Claude-written badge.
- Searches of 4 distinctive sentences and about 20 brand names found no copied text and no real brands; no real people named.
- DS08 closely mirrors Aadhaar and DS12 the 2020 exam-grading algorithm; both labelled fictional.

## Failures
1. **Medium**: structureCheck labels are wrong. EP01, EP07, EP10 say "One open guiding question" but have two. ER06, ER09, ER13 also have two questions yet claim Paper 1 style; research says one per passage. Fix notes or cut to one.
2. **Medium**: question wording gives away the reading. DS Q2 or (b) stems state the conclusion: DS01 (consent), DS02 (earnings), DS04 (unequal), DS05, DS07 (mixed), DS08 (inequality), DS09 (positive and negative), DS12 (bias). English: EP14 "division into two parts", EP10 "structure of a journey", EP02 "single extended metaphor", EP01 "dramatized scene", ER08 "contrast between ways of describing the river", also EP07, ER07, ER15.
3. **Medium**: DS03 Source B note ("sealed cases and glued batteries") answers Q2 outright.
4. **Low**: DS structureCheck says "Checked against search extracts of official IB documents (...specimen papers)". Reword to "web-search snippets only; no IB document opened". No claim of an opened IB document anywhere in src, README or app text.
5. **Low**: ER09, ER12, ER13 italic markers removed without disclosure. Prose excerpts that cut mid-work carry no [...] in the text (Spain art. 14/41 integrity). Add a note or markers.
6. **Low**: ER rights lines omit the 80-year rule citation that EP lines carry. EP08 year (1881 or 1882) and ER11 text-edition year should be stated.

## Could not check
- No IB document opened; ib-assessment.json "verified" rests on search snippets.
- Web searches were weak; no hits is not proof.
- Not compared with first-print originals (Palgrave's Herbert, 1919 Yeats, 1921 Zitkala-Sa vs 1900).
- Not legal advice; Spanish treatment of posthumous editors not researched beyond the statute text.
