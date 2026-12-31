# Architecture — agb-shared-contracts

## What this is

A static, versioned set of language-agnostic contracts published as one npm package,
`@ramalingesha/shared-contracts` (version 2.42.0), to GitHub Packages. It holds JSON Schema files,
JSON data tables, an error-code registry, one small runtime file (`dashboard/index.js`), generated TypeScript `.d.ts` files and examples. There
is no runtime service, database or API. Node consumers `npm install` it; Python consumers fetch the
raw JSON over HTTPS. Services validate against the schemas themselves.

The point is one source of truth: several Python and Node services and apps agree on the same error
codes, response envelope, Knowledge read surface, Studio job model and parent dashboard / progress events, and "did the contract change?"
is a diffable CHANGELOG question.

## What the package contains

| Area                                   | Files                                                                                 | Own version field           |
| -------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------- |
| Error registry                         | `error-codes.json` (22 codes in AUTH, VAL, DB, SYS, BIZ)                              | yes, equals package version |
| Response envelope                      | `api-response-schema.json`                                                            | yes, equals package version |
| Knowledge Platform read surface        | `knowledge-api.schema.json`, `types/knowledge-api/`                                   | yes, `0.1.0` today          |
| Content Studio                         | `schemas/studio/`, `examples/studio/`, `types/studio/`                                | no (package version)        |
| Parent dashboard and guardian profiles | `schemas/dashboard/`, `examples/dashboard/`, `types/dashboard/`, `dashboard/index.js` | no (package version)        |

## Knowledge contract (`knowledge-api.schema.json`)

Top-level types: `DiscoverIndex` (featured, collections, knowledge), `CollectionSummary`,
`KnowledgeSummary`, `Knowledge`, `ExplanationSummary`, `ExplanationContent`, `Narration`, `BuddyBank`, `ExamPrep`.
The schema descriptions cite Confluence design items (G and D numbers, for example D31, D28, D35, D36,
D40, D41); they are not the D61 to D69 decisions in the parent repo.

Core enums (all verified in the schema):

- **LanguageCode:** `en`, `kn`, `hi`, `ta`, `te`.
- **StyleId:** `simple`, `favorite-teacher`, `professional`, `friend`, `textbook`. Redefined in 2.0.0
  (AGB-649, breaking); applies to master content only. The `friend` style may carry a Study Jam payload.
  `textbook` (2.32.0) is the book's own wording, made only by a college template.
- **ExplanationForm:** `text`, `presentation`, `video`, `audio`.
- **ExplanationOrigin:** `master`, `derived`, `contributed`. Only `master` may be style-derived. Set per
  Explanation, not per Knowledge. Master content always exists for a Knowledge.
- **Anchoring:** `full`, `sectioned`, `whole`: how an Explanation maps onto the master structure, so
  reading position survives a switch. `Block.sectionId` supports `sectioned`.
- **Visibility:** `private`, `circle`, `public`.
- **VariantStatus:** `ready`, `generating`, `unavailable`. `ExplanationContent` and `Narration` carry
  `status`; `generating` comes with `retryAfterSeconds` (client polls), `unavailable` with `fallback`
  (nearest available combination). Adapters and mocks must be able to return all three.
- **MediaRef:** `kind` is `image`, `audio`, `video` or `slide`; plus `url`, `mimeType`, `durationSeconds`,
  `width`, `height`, `bytes`, `captions`, `quality` (`RenditionQuality`: `phone`, `tablet`, `desktop`).
  It is an indirection over the media layer so a client never knows the provider. `url` is a
  `uri-reference` since 2.1.0, so a static corpus can use relative paths.
- **BlockType:** `heading`, `paragraph`, `list`, `listItem`, `quote`, `image`, `table`, `divider`,
  `reference`, `example`, `callout`, `qa`, `takeaways`, `code`, `activity` (2.22.0).
- Block modifiers: `CalloutVariant` (`did-you-know`, `book-note`, `mix-up`, `another-way`, `example`,
  `summary`, `pattern`), `QaKind` (`check`, `explain-back`, `mcq`, `odd-one-out`, `fill-blank`,
  `true-false`, `short`, `long`, `activity`, `personal`, `number`), `Audience` (`learner`, `parent`, `trainer`),
  `Depth` (`core`, `deep`). Text is plain; inline code is a backtick span (2.3.0).
- **Number entry (2.41.0):** a `qa` block with kind `number` must carry `numberAnswer` (`NumberAnswer`:
  `value`, optional `accepted`, `unit`, `wrongHints`). `answer` stays the model answer in words.
- **Learning stages (2.42.0, not published):** `LearningStages` is a separate authored document per chapter and
  language (recall questions, rewind concepts with a block id, apply `Activity` items).
- **College lessons:** `part` and `added` on a block (2.32.0). `ExamPrep` (2.33.0) is the published
  `exam-prep.json`: a revision sheet and one topic answered at 1, 2, 3 and 5 marks.
- **Availability:** owner-allowed `languages` and `styles` on `Knowledge` and `ExplanationSummary`; absent
  or empty means all. `CatalogRef` links a Knowledge to a user-management BookChapter id (`chapterId`).
- **Narration:** per (Explanation, style, language, voice); block-level `marks` drive highlight-and-follow
  (a mark with `part: "answer"` is the answer of a `qa` block). `VoiceSummary.sample` is a MediaRef.
- **Buddy:** `BuddyBank` with `BuddyTerm` and `BuddyQuestion`, served only by the Buddy service.
- **Study Jam (2.6.0):** `ExplanationContent.studyJam` (`StudyJam`) only with `style: "friend"`. Two
  speakers (`tara`, `kavi`), sections with pictures, exchanges, summary and challenges; five activity
  types (choice, order, fix, teach, practice). `ExplanationSummary.styleVariants` limits a style to listed
  languages. Id uniqueness is checked by the content build, not by JSON Schema.

## Content Studio contracts (`schemas/studio/`)

Releases after 2.18.0 include: 2.24.0 the `pictures` progress step, 2.28.0 translation in the Studio (the `translation-*` schemas), 2.30.0 the `updating` flag, 2.31.0 progress details on a stage, 2.32.0 college lessons (audience preset `college-and-adult`), 2.34.0 `openQuestions` in the coverage report, and 2.41.0 `number` in the practice list. See `CHANGELOG.md` for the rest.

Later Studio releases, all additive: 2.14.0 status-check codes, 2.15.0 `runner-settings.claudeCommand`, 2.16.0 `run` and `lesson-view` (the lesson that stays open), 2.17.0 `review-comment`, `comment-*` and approve shapes (review by comments), 2.18.0 `facet-change-request`, `take-down-*`, `change-open-result`, `import-*` and `job-item.totalSections`. The next paragraph is the history up to 2.13.0.

Added in 2.7.0 (AGB-889) and extended in 2.8.0 (AGB-894/895/896) 2.9.0 (AGB-898/899/900) 2.10.0 (AGB-888, `runner-settings.sessionTimeoutMinutes`) 2.11.0 (AGB-908/909/910, generation items and Gate 2) 2.12.0 (AGB-922/923/924, job status, plan and notifications) and 2.13.0 (AGB-888 Phase 6a, creator journey: job spec v2, lesson and facet, audience presets, Studio error list). JSON Schema draft-07 is the source.

- **Job and stage:** `job` (sources, circle, class, subject, book, template, rebuildMode, languages,
  state, parentJob, item, and the optional `catalog` reference); `stage` (status, producer, attempt,
  inputs, outputs, error, provenance, optional `checks` and `previousCommit`).
- **StageId:** `inventory`, `master`, `generate`, `slides`, `narration-script`, `audio`, `translation`,
  `publish`. `stage-io.json` lists inputs and outputs per stage; `generate` runs once per item
  (`lesson`, `study-jam`, `buddy-bank`, `glossary`, `objects`, `pictures`).
- **Review:** `review` (state and history), `review-record`, and `review-transitions.json`. States are
  `draft`, `in-review`, `changes-requested`, `approved`, `locked`; `locked` is terminal.
- **Producer:** kinds are `manual`, `claude-session`, `rules`, `fake` (tests), or `api:`, `voice:`,
  `parse:` plus a provider name. Providers and review roles are configuration (`studio-config`), not
  enums, so adding one needs no schema change.
- **Templates:** one `template` schema with a `kind` (`lesson`, `narration-style`, `slide`,
  `voice-emotion`, `picture-kit`); a published `id@version` is immutable.
- **Config and runner:** `provider-profile` (tier `Free`, `Standard`, `Premium`, `Enterprise`),
  `media-store`, `runner-settings`, `studio-config`.
- **page-map (2.8.0):** the book pages each block came from.
- **inventory, pages, coverage-report, gate-index, picture-requests (2.9.0):** the source inventory, the page ledger, the inventory-to-master coverage report, the Gate 1 index and the picture requests for the drawn kits. The job also gains `sources[].layout`, `sourceLanguage` and `asIsItems`, and the Runner settings gain `intake` and `ocr`.
- **Store keys** are relative, forward-slash, pattern-checked; no schema holds an OS path.

## Parent dashboard contracts (`schemas/dashboard/`, 2.20.0 to 2.41.0)

Added in 2.20.0 (AGB-1084, for the guardian profiles AGB-904 and the progress service AGB-1067), extended in 2.21.0 (AGB-1096) and 2.22.0 (AGB-1099). All later additions are optional, so earlier documents still validate.

- **Token claims** (`token-claims.schema.json`): optional `profile` (`adult` | `student`), `guardian` and `consent_v`; a token without them is an adult token (`profileOf`, `isStudentToken` in `dashboard/index.js`).
- **Guardian API** (`guardian.schema.json`): `StudentProfile`, create, update and list shapes, `ProfileConsent`, `GiveConsentRequest`, PIN set and verify, `SwitchStudentResponse`, `SwitchToParentResponse`, data export and erase results, the claim shapes, and `GuardianAgeBand` (`under13` | `13to17`, see `guardianAgeBandOf`). Since 2.39.0 `ageBand` on the profile shapes is that two-band value; a finer `ageGroup` is reserved; `ParentGateVerifyResult` is the canonical verify answer.
- **Learning events** (`learning-event.schema.json`): `LearningEvent`, a union discriminated by `kind` with a `detail` per kind; 19 kinds since 2.29.0 (`activity-done` is for the parent actor only; `note-category` and `saved-idea`, added in 2.29.0, are student actor only and learner-only: a guardian never receives them, nor a `categoryId`; only the plain-text `categoryLabel` on a note). At most `BATCH_MAX` (50) events per intake request.
- **Teacher note** (`teacher-note.schema.json`, 2.40.0, AGB-1318): `TeacherNote` and its list, create, save, marks, consent and report requests, `TeacherNoteLimits` (effective plan limits and usage), `TeacherNoteLimitDetail`, the Circle admin review shapes, the internal billing `TeacherNoteUsageSnapshot` and the UMS `EffectiveLimitsRequest`/`EffectiveLimitsResponse`; nine `TEACHER_NOTE_*` error codes. Audio is always `provenance: human-recording` (no AI watermark).
- **Class view** (`class-view.schema.json`, 2.38.0, AGB-1080): the teacher's closed class answer (`ClassViewResponse`: fixed three bands, six causes in fixed order, counts rounded down to multiples of 5), the internal signed `ClassSummaryRequest`/`ClassSummaryResponse` between user-management and the progress service, and the parent per-Circle consent shapes. Counts only; no child id, name or note can appear (a test pins every key).
- **Progress API** (`progress-api.schema.json`): event intake with a per-event result of `accepted`, `duplicate` or `error`, positions, changes, notes, pending reviews and the review rhythm. **Reads** (`progress-reads.schema.json`, 2.21.0): `MapResponse`, `TopicResponse`, `HomeResponse`, `MyLearningResponse`, `ExportResponse`.
- **Errors** (`dashboard-errors.json`): a separate file like `studio-errors.json`; each code carries its HTTP status.
- **Content side of 2.22.0** (in `knowledge-api.schema.json`): the `activity` block, `mixUpMatches`, `newCase` and `tests` on `qa` blocks, `Knowledge.buildsOn` and `Knowledge.sections` (`SectionSummary`). Nothing enforces them yet; deployment order is contracts, progress service, then app and content (see `CHANGELOG.md` 2.22.0).

## Versioning policy

- Package version is the release train: MINOR for additions (new optional fields, new files), MAJOR for
  changing or removing a field, type or enum member (2.0.0 was the one breaking release, the StyleId set).
- `error-codes.json` and `api-response-schema.json` must equal the package version (`scripts/check-versions.js`,
  also enforced in CI).
- `knowledge-api.schema.json` has an independent `version`, currently `0.1.0`, while the package is
  2.41.0. This is a known gap tracked in AGB-902; the parent decision log records "align the K3 schema
  version with the package version" as D67. It is not covered by the equality check.
- Every schema change needs a `CHANGELOG.md` entry (checked in the pre-push hook), and no error code may
  be removed.
- Current version: `package.json` is 2.41.0. On 29 Dec 2026 the GitHub Packages registry listed 2.41.0 as
  the newest published version, with no 2.40.0 (its content is inside 2.41.0).
- Release history: 2.41.0 number-entry practice questions (`QaKind` `number`, `NumberAnswer`; AGB-1442), 2.40.0 teacher note (`teacher-note.schema.json`; AGB-1318), 2.38.0 teacher class view (`class-view.schema.json`: closed `ClassViewResponse`, internal `ClassSummaryRequest`/`ClassSummaryResponse`, per-Circle consent shapes, `CLASS_VIEW_UNAVAILABLE`, `CLASS_TOO_LARGE`; AGB-1080), 2.37.0 parent enrols the child in a Circle (`CreateFamilyCodeRequest`, `FamilyCodeResponse`, `JoinCircleRequest`, `RemoveFromCircleRequest`, `StudentCircle`, `StudentCirclesResponse`; AGB-1244), 2.36.0 parent teacher-sharing setting (`shareWithTeachers`, `SetTeacherSharingRequest`, `TeacherAccessResponse`; AGB-1240), 2.35.0 Study Jam chapter audience `adult` (AGB-1228), 2.34.0 open questions in the coverage report (`openQuestions`; AGB-1210), 2.33.0 exam preparation file (`ExamPrep`; AGB-1206), 2.32.0 college lessons (audience preset `college-and-adult`, style `textbook`, `part` and `added` on a block, item family `unit`; AGB-1196), 2.31.0 honest progress on a Studio stage (`wait.message`, `position`, `ahead`, `etaMinutes`, `load`, `limit`, `lowDisk`; `actual.tokens`, `actual.tokensFresh`; AGB-1203), 2.30.0 `updating` flag on a lesson-view card mark (AGB-1195), 2.29.0 learner notes release 2 (`note-category` and `saved-idea` events, `categoryId` and `categoryLabel` on notes, status `capabilities`, the category and saved-idea reads, three per-event codes), 2.23.0 learner notes Phase A (quoteOffset, note audience, learner status, search, versions, self export, not-ready state, own consent and step-up types, erase body, step-up codes), 2.22.0 activity block, mix-up matching and the `activity-done` event, 2.21.0 progress read shapes and event follow-ups, 2.20.0 dashboard and guardian contracts, 2.19.0 `Narration.parts`, 2.18.0 change after publish and import, 2.17.0 review comments, 2.16.0 `run` and `lesson-view`, 2.15.x runner `claudeCommand`, 2.14.0 status-check error codes, 2.13.0 Studio creator journey (job spec v2, lesson, lesson-facet, audience presets, studio-errors), 2.12.0 Studio job status, plan before start, notifications (job-plan, runner-presence, notification, notification-prefs, stage progress/wait/estimate), 2.11.0 Studio generation items (template `generate`, job-item, item-keys, practice), 2.10.0 Runner session limit setting, 2.9.0 Studio upload to Gate 1, 2.8.0 Studio review screens, 2.7.0 Studio contracts, 2.6.0 Study Jam, 2.5.0 picture and
  table explanations, 2.4.0 voice samples and answer marks, 2.3.0 technical lessons, 2.2.0 MVP modules,
  2.1.0 `uri-reference`, 2.0.0 StyleId, 1.2.0 Knowledge schema, 1.1.0 CI pipeline, 1.0.0 error registry.

## Generation, validation, publishing

- `types/knowledge-api/`, `types/studio/` and `types/dashboard/` are generated by `json-schema-to-typescript` (plus the
  TypeScript compiler API for the topic split) and committed, never hand-edited. The freshness check
  fails on any diff or untracked generated file.
- `npm run validate` runs the four validators (error codes, knowledge schema, studio schemas, dashboard schemas); the Knowledge validator also checks
  `scripts/contract-samples.json`.
- CI runs only on push to `main` (path filtered); PR-only checks moved into the husky hooks (AGB-837).
- `publish.yml` runs on a `v*.*.*` tag: bump `package.json` (the tag must equal it), update `CHANGELOG.md`, merge, then tag. It validates, checks that the package, error-code and API-envelope versions agree, runs `npm publish` to GitHub Packages and creates a GitHub release from the CHANGELOG section. Publish contracts before the services and apps that need the new version.
- The `publish.yml` run for `v2.41.0` failed in `npm run validate`: its checkout does not fetch tags, and
  the dashboard validator compares against older tags. `validate.yml` uses `fetch-depth: 0` and passes.
  The registry has 2.41.0 all the same, so a red publish run does not prove a version is missing. Check the
  registry.

## Consumers

Named in this repo: gnanora-content (templates folder validation, content build), user-management
(BookChapter ids in `CatalogRef`), and the Buddy service (`BuddyBank`). Per the AGB-907 brief, also
consumed by gnanora-app, gnanora-studio, user-management-service, gnanora-content-access and the
content generators; those names do not appear in this repo's files (unverified here). The package is
mounted in the parent repo as `services/shared-contracts` and `UI/agb-shared-contracts`.

## Related

Parent repo `ramalingesha/ai_gnan_bandar`: Confluence-derived design in `docs/`, and decisions in
`docs/DECISIONS-AND-STATE.md`. Relevant entries: D66 (styles: Simple, Favourite teacher, Professional,
Friend leading to Study Jam), D67 (align the schema version with the package version), D61 (two content
modes: pre-generated library and Studio), and section 5 (Content Studio, epic AGB-888).

Last verified against main 6815c4d on 2026-12-29
