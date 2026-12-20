# Draft: Indigenous place names for the Glacier Rush maps (issue #284)

**Status: DRAFT for human review. Nothing here is approved to ship.** Prepared 2026-12-20 from published sources the researcher actually opened. It is kept here so reviewers can read it; no name in it is used by the game.

Rule followed throughout: a name appears only if an opened source prints it. Spellings are copied as the source gives them (including its diacritics), not normalised. Where a source gives only an English translation of an Indigenous name, the feature is listed under "No sourced name found", not in the table.

## 1. How to read the table

- **Confidence**
  - **High**: published by a tribal body, or by NPS presenting tribal text. *Provisional for every High row below*: the one NPS page behind them introduces its names as "St. Mary Visitor Center Exhibits from the Tribes" but does not itself state that the tribes reviewed the wording. No High row comes from a tribal website, because I could not open any tribal page that lists names (see section 6).
  - **Medium**: reputable secondary source, or a source whose provenance I could not fully establish.
  - **Low**: a single old or popular source. Every Schultz (1926) row is Low, per the brief.
- **Source key** (full citations in section 7)
  - **NPS-T** = NPS Teachers, "What's In A Name?" lesson, updated 15 Sep 2023.
  - **NPS-A** = NPS, *Through The Years In Glacier National Park: An Administrative History*, Appendix A, "Historic Place Names".
  - **SCH** = Schultz, *Signposts of Adventure* (1926). I read the Internet Archive scan's OCR text, not page images. OCR may have mangled diacritics and apostrophes, and in places m/n and a/o. Each SCH name below needs checking against a page image before use.
- Feature names are the game's labels. "In game" gives the gazetteer rank from `park.bin` (rank 1 is most prominent) or the course name in `src/descents.js`.

## 2. Candidate names

### 2a. Blackfeet (Amskapi Piikani / Blackfoot)

| # | Official name (in game) | Name as written in source | Language / nation | English gloss as source gives it | Source | Source type | Conf. | Notes on disagreement |
|---|---|---|---|---|---|---|---|---|
| B1 | Chief Mountain (peak, rank 3) | **Ninastako** | Blackfeet | "the mountain that stands apart" | NPS-T | NPS interpretive page, text from St. Mary Visitor Center tribal exhibits | High (provisional) | Gloss conflicts with other sources, see B2. Spelling varies: Ninastako (NPS-T), Nínaiistáko (B2), Ninaistako (NPS Crown of the Continent PDF title, per Wikipedia). |
| B2 | Chief Mountain | **Nínaiistáko**; photo caption in the article reads "Nínaiistáko" in "Siksikáí'powahsin" | Blackfoot (Siksikáí'powahsin is the source's word for the language) | None in the article. Wikipedia says only that the Blackfeet name was rendered as "Great Chief". | Frantz, *Blackfoot Dictionary of Stems, Roots, and Affixes* (1995) p. 135, as cited by Wikipedia "Chief Mountain" (I did not open Frantz). Spelling also seen in Olsgaard, "Guardians of Ninnahstako", UM Native News (2023), where the article's own spelling is "Ninnahstako". | Academic dictionary (via Wikipedia); student journalism | Medium | The "Great Chief" gloss and "stands apart" gloss differ. NPS-A has "The Mountain-of-the-Chief", from "Old Chief". Four spellings in circulation (Ninastako, Nínaiistáko, Ninnahstako, Nina Isttiki in SCH). |
| B3 | Going-to-the-Sun Mountain (peak, rank 1) | **Natos' Ai'tupo Istiki** (OCR) | Blackfeet, per Schultz | "Sun Going-to Mountain" | SCH #65 | Historical work by an outsider | Low | Schultz says he proposed this name himself in 1885 with Tail-Feathers-Coming-over-the-Hill, so it is **not a traditional name**. Wikipedia, citing Hanna (1986), dates the naming to 1887-88. NPS says Schultz "told various versions of naming". |
| B4 | Going-to-the-Sun Mountain | **Nitai' Ispi Istiki** (OCR) | Blackfeet, per Schultz | "Lone High Mountain", which Schultz calls "the original name" | SCH #65 | Historical work | Low | Single source. Also see "Matahpi" in section 3. |
| B5 | Two Medicine (valley; course; river) | **Na'toki Okan' Isisak'ta** (OCR) | Blackfeet, per Schultz | "Two Medicine Lodges River" ("Two Vision Lodges River" if translated strictly) | SCH #13 | Historical work | Low | Schultz writes that the early name of the river "is not remembered" and that this name came from the Pikuni and Blood Okan' (Sun Dance) held in the valley. So it describes the English name, not an older place name. Only the river is named. I found no name for Two Medicine Lake. |
| B6 | Rising Wolf Mountain (peak, rank 3; course "Rising Wolf") | **Mahkwi' I'pwoatsin Istiki** (OCR) | Blackfeet, per Schultz | "Wolf Rising Mountain" | SCH #16 | Historical work | Low | Wikipedia gives "Mah-kwi-i-po-ats-sin" ("The way the wolf gets up") and, in its lead, "Mah-kwi-i-po-ats-ists", citing a SummitPost page I did not open. The mountain is named for Hugh Monroe's Blackfeet name. |
| B7 | Sinopah Mountain (peak, rank 3) | **Sinopah'ki Istéki** (OCR) | Blackfeet, per Schultz | "Fox Woman Mountain"; "Sinopah' is the name for the little swift or kit fox of the plains" | SCH #17; NPS-A (Sinopah: "kit fox" in Blackfeet) | Historical work; NPS admin history | Low | The two sources agree on "kit fox". NPS-A also says Sinopah was Hugh Monroe's wife's name. |
| B8 | Running Eagle Falls (rank 3) | **Pi'tamakan Awhtthkwi'** (OCR, probably garbled) | Blackfeet, per Schultz | "Running Eagle Falls" | SCH #15; NPS-A (Pitamakan Pass: "Running Eagle" is a warrior woman) | Historical work; NPS admin history | Low | The OCR of the second word looks corrupt. Check the page image. The warrior woman's story may be culturally sensitive; see section 4. |
| B9 | Marias Pass (pass, rank 1) | **Pi'tamakan Oksokwi'** (OCR) | Blackfeet, per Schultz | "Running Eagle's Trail" | SCH #2 | Historical work | Low | NPS-A says "the Blackfeet called it the 'Big Gap'" (English only). Salish called it "Eneas Pass" (English only). Kootenai: see K4. Three different names for one pass. |
| B10 | Triple Divide Peak (rank 1) | **Nioks'kai Itiktai Istiki** (OCR) | Blackfeet, per Schultz | "Three Rivers Mountain" | SCH #27 | Historical work | Low | Single source. |
| B11 | Mount Cleveland (rank 1) | **Nap'i Istiki** (OCR) | Blackfeet, per Schultz | "Old Man Mountain" | SCH #135 | Historical work | Low | Schultz writes "Our council decided that this, the highest mountain in the Park, should bear the name of ... Old Man". This was a **1910s naming decision**, not a traditional name. The figure Napi is also sacred. |
| B12 | St. Mary Lake (upper) (rank 1) | **Ahmi'tohts Pih'tomiksikimi** (OCR) | Blackfeet, per Schultz | "Upper Lake-Inside" | SCH #71 | Historical work | Low | NPS-A: the Piegan called the St. Mary lakes "Walled-in Lakes" (English only), and the outlet "Mo-Ko-Un" or "Belly River". The two glosses ("Inside" vs "Walled-in") differ. |
| B13 | Lower St. Mary Lake | **Pinahp' Pih'tomiksikimi** (OCR) | Blackfeet, per Schultz | "Lower Lake-Inside" | SCH #76 | Historical work | Low | As B12. |
| B14 | Logan Pass (pass, rank 1; course) | **Mistim' Oksokwi'** (OCR) | Blackfeet, per Schultz | "Ancient Road" | SCH #63 | Historical work | Low | Schultz says "Legend has it" the pass was used by west-side tribes. I did not find a tribal source. |
| B15 | Swiftcurrent Creek (feeds Many Glacier area; Swiftcurrent Lake rank 3) | **Ik'sikwoyi Iye'tiktai** (OCR) | Blackfeet, per Schultz | "Swift Running Creek" | SCH #78 | Historical work | Low | NPS-A says the English name follows "the Indian name, 'Swift Flowing River'" (language not stated). The lake and the Many Glacier area have no name I could source. |
| B16 | Belly River / Mokowanis (Mokowanis Lake and River, rank 3) | **Mokowanis** | Blackfeet | "Big Belly Buttes" (NPS-A) | NPS-A | NPS administrative history | Medium | Single NPS page, no author or consultation stated. Salish has a separate name, S2. |
| B17 | Upper Waterton Lake (rank 2); "Waterton" | **Paahtoomahksikimi** | Blackfoot (Kainai/Canadian orthography) | "A lake built by water from ice" | Bruised Head, Lunstrum & Stevens, "Chasing colonization back...", *Frontiers in Human Dynamics* 6 (2024), interview with Dr. Mike Bruised Head (Ninna Piiksii) | Peer-reviewed interview with a Blackfoot scholar | Medium | The article itself spells it *Paahtoomahksikimi*; his dissertation title and reference list use *Paahtomahksikimi*. It names the **Canadian park area**, and the game labels the lake that straddles the border. |
| B18 | Upper Waterton Lake | **Kutenai O'miksikimi** (OCR) | Blackfeet, per Schultz | "Kutenai Lake" | SCH #138 | Historical work | Low | Schultz says "Waterton Lake is the name recently given it by the Canadian Government". This is the name of a lake, not an Indigenous toponym as such, and conflicts with B17. |

### 2b. Kootenai / Ktunaxa–Ksanka

| # | Official name | Name as written | Language / nation | Gloss as source gives it | Source | Source type | Conf. | Notes |
|---|---|---|---|---|---|---|---|---|
| K1 | Apgar (locality, rank 2), at the foot of Lake McDonald | **Ya·kiⱡ Haqwiⱡnamki** | Kootenai | "the place where they dance", "a site of important winter dances"; the page says this is where Apgar Campground is now | NPS-T | NPS interpretive page, tribal exhibit text | High (provisional) | The feature is the Apgar Campground area, not the whole lake. NPS-T does not give a Kootenai name for Lake McDonald itself. |
| K2 | Avalanche Lake (rank 3) | **Sina ʾA·kⱡam̓ ʾA·kuq̓nuk** | Kootenai | No translation. "Named after a Kootenai family who traditionally camped in the area" | NPS-T | As K1 | High (provisional) | |
| K3 | Lake McDonald (lake, rank 1; course) | **Yakolawilmamki Ahk6ók'nik** (OCR; the OCR of the preceding entry reads "Yakolawilnamki", so m/n is uncertain) | Kootenai, per Schultz | "Sacred Dancing Lake" | SCH #76 in the west-side list (the OCR entry numbers in that list restart, so confirm on the page image) | Historical work | Low | NPS "A Brief History of the West Side" repeats the gloss ("translates as 'Sacred Dancing'") without any Kootenai text. A search-result snippet, which I could not open, says an NPS history disputes the idea that Kootenai festivals happened here and says Schultz assumed it; **unverified**. Compare the "dance" stem in K1. |
| K4 | Marias Pass | **Ya·qank̓uki kpaqȼnana** | Kootenai (Ktunaxa orthography) | None given | "Ktunaxa- Place Names" (short list), hosted on aqamnikschool.com | Handout, no author; says "Referenced from the Blue Book" | Medium | I could not identify the "Blue Book" or the author. PDF text extraction gives spaces inside some words (e.g. "q̓ nuk"); I removed them here only where clearly a combining-mark artefact. Check the PDF. |
| K5 | North Fork Flathead River (rank 2) | **Kqaskanmituk** | Kootenai (Ktunaxa orthography) | None given | Same handout | As K4 | Medium | Schultz also lists "Kahtim'ahkat Ahkin'mitok. Wolftail River. North Fork." for the same river (OCR; entry number not confirmed). Different name. |
| K6 | Kintla Lake (rank 2) / Kintla Peak | **Kintla Ahkok'nik** (OCR) | Kootenai, per Schultz | "Sack Lake" | SCH (west-side "Sack Lake" entry, number from OCR uncertain); NPS-A: "the word 'Kintla' means 'sack'" (Kootenai) | Historical work; NPS admin history | Low | The two sources agree on the meaning. |
| K7 | Hidden Lake (course; lake rank 2) | **K'sa wotakaiu'kwa Ahk6k'nik** (OCR) | Kootenai, per Schultz | "Bear Hat Lake" | SCH, west-side list | Historical work | Low | Single source. |
| K8 | Mount Brown (peak, rank 3; course) | **Kahkinkaiu'kwa Ahkowokalet'** (OCR) | Kootenai, per Schultz | "Wolf Hat Mountain" | SCH, west-side list (entry number not confirmed in OCR) | Historical work | Low | Single source. |
| K9 | Glacier National Park as a whole (not a map label today) | **Ya·qawiswit̓xuki** | Not stated in my extract. The orthography and speaker (Vernon Finley, in the NPS film *One of Our Homelands*) suggest Kootenai; **unverified** | "the place where there's a lot of ice" | NPS, "How Glacier Got Its Name" (updated 15 Jan 2025) | NPS article quoting a film | Medium | Could be used as a park-level credit line rather than a map label. |

### 2c. Salish–Pend d'Oreille / Séliš–Ql̓ispé

| # | Official name | Name as written | Language / nation | Gloss | Source | Source type | Conf. | Notes |
|---|---|---|---|---|---|---|---|---|
| S1 | Flathead River and its forks and branches (North Fork rank 2, Middle Fork rank 2) | **Ntx̣wétkw** | Salish | "The River" | NPS-T | NPS page, tribal exhibit text | High (provisional) | Not a name for the North Fork alone. Compare K5. |
| S2 | Belly River (stream, rank 2) | **Olín Sew̓ɫkws** | Salish | "literally, 'Waters of the Digestive Tract,' referring to bison" | NPS-T | As S1 | High (provisional) | Blackfeet "Mokowanis" (B16) is a "belly" name too. |

**Row counts: 29 rows. By nation: Blackfeet 18 (B1–B18), Kootenai 9 (K1–K9), Salish 2 (S1–S2).**
**By confidence: High 5 (B1, K1, K2, S1, S2; all provisional); Medium 6 (B2, B16, B17, K4, K5, K9); Low 18.** (Low = B3–B15, B18 = 14 Blackfeet, plus K3, K6, K7, K8 = 4 Kootenai.)

## 3. No sourced name found

For these features I opened sources but found no Indigenous-language name. Some have an English gloss only, listed so reviewers do not need to repeat the search.

| Feature | What I found |
|---|---|
| Continental Divide / "Backbone of the World" | NPS "A Brief History of the East Side" says the Blackfeet called the Rocky Mountains "The Backbone of the World" (English only). Schultz uses the English phrase, and his #1 is the entry *Makakin'si Istiiki*, "Backbone Mountain", which is a single peak, not the range. No Blackfoot term for the range found. |
| Chief Mountain (Salish) | NPS-T: "Chief of the Sharp-edged Mountains" (English only). Salish text not given. |
| Chief Mountain (Kootenai) | Schultz says Kutenais also hold it sacred; no name given. |
| Marias Pass (Salish) | NPS-A: "Eneas Pass" (English only). |
| Going-to-the-Sun (Piikani, from a tribal source) | NPS-A has an entry for Matahpi Peak: "Face Mountain", "the old Blackfeet name for Going-to-the-Sun Mountain". The spelling "Matahpi" is the peak's English-map name, not a printed Blackfoot toponym for the mountain. Wikipedia gives a very long English "Face of Sour Spirit..." gloss, which I did not verify. |
| St. Mary Lake (Kootenai) | NPS-A: "Old Woman Lakes" (English only). |
| Two Medicine (lake, Lower and Upper) | No name found. |
| Many Glacier | No name found. |
| Bowman Lake | The Schultz OCR places "Bowman Lake" near "Akokala Ahkók'ntik. Rotten Lake", but the entry layout is broken and "Rotten Lake" is elsewhere also equated with Akokala/Indian Lake. Could not tell which name goes with Bowman. |
| Lake McDonald (Salish) | Search results mention the Séliš-Ql̓ispé Ethnogeography Project (1,500+ names) but I could not open any list. |
| Dancing Lady Mountain (rank 3) | Wikipedia (opened) says the name is "derived from a Blackfoot-language name" (citing Monmonier 2008) and that it was formerly "Squaw Mountain" (citing Yenne 2006). No date and no Blackfoot spelling in the page. A SummitPost snippet in my search results reported a Blackfeet name "Íkalo, small lady" from Holterman; I did not open that page, so I give no spelling. I found **no USGS/BGN decision document**. |
| Running Eagle Falls, Sinopah, Heavy Runner Mountain, Waterton River, Mount Stimson, Kintla Peak etc. | Only Schultz or NPS-A glosses as above; nothing from a tribal source. |
| St. Mary Visitor Center, Many Glacier Hotel, Lake McDonald Lodge | Modern facilities; no names expected. |

## 4. Cautions for the maintainer

1. **Schultz (1926).** NPS itself says Schultz "was never one to let the truth get in the way of a good story" and "told various versions of naming". His own text shows that some of his "Blackfeet names" are **his or council-approved coinages**: Going-to-the-Sun (B3, he proposed it in 1885) and Old Man Mountain for Mount Cleveland (B11, "our council decided"). NPS-A says Ruhle in 1938–39 renamed features with "original Indian names or names that honored some particular Indian". The book's west-side section is his account of Kutenai informants' names, in his own romanisation. Treat every SCH row as "Schultz recorded this", not "the Blackfeet/Kootenai name".
2. **Orthography.** Blackfoot is spelled several ways: Schultz's 1926 romanisation, Frantz's dictionary spelling (Nínaiistáko), US tribal-community spellings, and the Canadian-Kainai spelling (Paahtoomahksikimi). Kootenai appears in two systems: the NPS-T forms (Ya·kiⱡ…) and the Ktunaxa handout (ʔ, ȼ). Salish has its own system. Do not mix systems within one name. Ask each nation which spelling to show.
3. **Overlapping names.** Three nations name the same places differently, and sometimes with different meanings (Marias Pass: three names; Belly River: two; Chief Mountain: three glosses). The game should show the nation beside each name, never a single "Indigenous name".
4. **Sensitivity.** Chief Mountain is described by NPS and the Blackfeet as sacred (vision quests); the Blackfeet tribe and NPS run a Chief Mountain Guardian program there. Some names carry stories (Running Eagle, Napi, Sun) that may not be meant for casual public use. A tribal reviewer should decide, name by name.
5. **Glosses.** Several glosses are English renderings of a name (for example "the mountain that stands apart" vs "Great Chief"); they may be interpretive. Show a gloss only if a nation approves it.
6. **Fonts.** The names above use characters most fonts lack. Unusual characters in the sources (Unicode code points): combining dot below U+0323 (x̣); combining comma above U+0313 (q̓, k̓, w̓, l̓, t̓); ɫ U+026B and Ɫ U+2C62; ⱡ U+2C61 (l with double bar); ȼ U+023C (c with stroke); ʔ U+0294 (glottal stop); ʾ U+02BE (modifier right half ring); ʷ U+02B7 (modifier w); middle dot · U+00B7 (a length mark in Kootenai); š U+0161; ł U+0142; acute accents on a, e, i, o, u (á é í ó ú). The names with combining marks must be stored in a consistent normalisation (NFC vs NFD), and the map font must position combining marks correctly. Plain "ASCII with apostrophes" renderings are a different spelling and not acceptable substitutes.
7. **Who should review (from what I found).**
   - Séliš-Ql̓ispé Culture Committee (SQCC), Confederated Salish and Kootenai Tribes: CSKT page lists it as based in the longhouse at St. Ignatius; current contact details are on cskt.org. Its Ethnogeography Project is described as having documented over 1,500 place names.
   - Kootenai Culture Committee (CSKT; NPS-T lists P.O. Box 278, Pablo, MT 59855).
   - Ktunaxa Nation Council (publishes place names on its website; the page I opened lists names only for Eureka, Kalispell, Libby, Missoula and Tobacco Plains).
   - Blackfeet: NPS-T lists "Blackfeet Community College, Cultural and Language Division" (Browning). The issue also names the Blackfeet Tribal Historic Preservation Office. I did not find a contact page for it. The UM article says the Blackfeet Fish & Wildlife Department runs the Chief Mountain Guardian position.
   - I did **not** find or verify an email or named individual for the Blackfeet side. Take contact details from the tribes' own sites.

## 5. Options for presentation (options only)

1. **Second line under the official name** on the place card (#297) and the map readout, in smaller type, with the nation as a tag: "Ninastako (Blackfeet)".
2. **Opt-in setting** ("Show Indigenous place names") that is off by default until approved, so the base map is unchanged.
3. **Attribution line** on the card or credits: "Name from the National Park Service / Blackfeet Nation. Spellings are the source's." One shared credit line fits the short credit-line decision recorded in #302.
4. **Park-level credit** using K9 ("Ya·qawiswit̓xuki") on the title or credits screen if the Ktunaxa/Kootenai reviewers agree, rather than as a map label.
5. **Ship in phases**: only High rows first; nothing from Schultz until a reviewer confirms it. If reviewers decline a name, remove it, do not translate it.
6. Display only: no effect on races, golden heats, or the lattice.

## 6. What I could not verify or open

- **No tribal website list of names was opened.** The Ktunaxa "Ktunaxa place names" map page (`ktunaxa.org/about/map/`) returned a verification screen; `ktunaxa.org/?p=4732` loaded but names nothing in Glacier. A CSKT page (`cskt.org/?p=7231`) returned 404 to my fetch (its text came to me only as a search snippet). I could not open the WSU Plateau Portal collection "Salish-Pend d'Oreille Place Names in the Flathead River Corridor" (403).
- **"People Before the Park"** (Thompson et al., 2015), cited in issue #284, could not be found online in any form I could open. I took no names from it.
- **Frantz (1995)** and Wikipedia's other cited books (Hanna 1986, Monmonier 2008, Yenne 2006, Holterman) were not opened. Their content appears here only as reported by Wikipedia pages I did open, or not at all.
- **NPS "Chief Mountain" PDF** (Crown of the Continent Research Learning Center, 2006, "Ninaistako (Chief Mountain)"): the original and web.archive copy would not load, so I rely on Wikipedia's citation of it for the spelling only.
- **NPS "Man in Glacier"** (the NPS history chapters I tried returned only the Park History index page): the statement that Kootenai festivals may not have occurred at Lake McDonald comes only from a search snippet. Treat as unverified.
- **NPS "Introduction to Native American Units"** and the NPS Glacier tribes page: one returned 500; the other had no names.
- **USGS/BGN decisions** (Dancing Lady Mountain, etc.): I did not open the GNIS or BGN records. The Dancing Lady rename date is not established.
- **Blackfeet THPO and Piegan Institute pages**: nothing opened. All Blackfeet rows are from NPS, Schultz, Frantz (via Wikipedia), or a scholar's interview.
- **Schultz page images**: I read OCR only. Diacritics and some letters are probably wrong. Entry numbers are from the OCR.
- **Whether the NPS-T page text was reviewed by the tribes**: unconfirmed, hence "provisional" on High.
- Two WebFetch summaries (for NPS-A and the Ktunaxa PDF's spelling) pass through a summarising tool, so check the exact diacritics against the live page and the PDF at `ktunaxa-place-names-small-list.pdf` before any use.

## 7. Sources opened

- National Park Service, "What's In A Name?" (NPS Teachers lesson, updated 15 Sep 2023). https://www.nps.gov/teachers/classrooms/what-s-in-a-name.htm (names read via a summarising fetch; the direct download gave 503).
- National Park Service, *Through The Years In Glacier National Park: An Administrative History*, Appendix A "Historic Place Names" (page updated 15 Jan 2004). https://npshistory.com/publications/glac/adhi/appa.htm
- National Park Service, "A Brief History of the East Side of Glacier National Park" (updated 24 Feb 2015). https://www.nps.gov/glac/learn/education/east_side_history.htm
- National Park Service, "A Brief History of the West Side of Glacier National Park" (updated 24 Feb 2015). https://www.nps.gov/glac/learn/education/west_side_history.htm
- National Park Service, "How Glacier Got Its Name" (updated 15 Jan 2025). https://www.nps.gov/articles/000/how-glacier-got-its-name.htm
- James Willard Schultz, *Signposts of Adventure: Glacier National Park as the Indians Know It* (Boston: Houghton Mifflin, 1926), Internet Archive scan, identifier `signpostsofadven00schu` (OCR text opened at https://archive.org/download/signpostsofadven00schu/signpostsofadven00schu_djvu.txt).
- "Ktunaxa- Place Names" (short list), PDF on aqamnikschool.com, Word-created 21 Apr 2020, no author given. https://www.aqamnikschool.com/s/Ktunaxa-Place-Names-small-list.pdf
- Confederated Salish and Kootenai Tribes, "About SQCC & Longhouse" (Séliš-Ql̓ispé Culture Committee), https://cskt.org/?p=7135
- Ktunaxa Nation Council, "ʔamakʔis Ktunaxa" page, https://ktunaxa.org/?p=4732 (names only for non-Glacier towns)
- Bruised Head, M., Lunstrum, E., & Stevens, M., "Chasing colonization back: rethinking parks, returning place-names, and restoring buffalo medicine", *Frontiers in Human Dynamics* 6 (2024). https://www.frontiersin.org/articles/10.3389/fhumd.2024.1352329
- Olsgaard, C., "Guardians of Ninnahstako", University of Montana Native News (2023, undated). https://nativenews.jour.umt.edu/projects/?p=3216
- Wikipedia: "Chief Mountain", "Rising Wolf Mountain", "Going-to-the-Sun Mountain", "Dancing Lady Mountain" (secondary; used for citation trails and flagged as such).
- NPS Glacier tribes page, https://www.nps.gov/glac/learn/historyculture/tribes.htm (opened; contains no Native-language names).
