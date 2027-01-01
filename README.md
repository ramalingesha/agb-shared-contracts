# @ramalingesha/shared-contracts

[![npm version](https://img.shields.io/github/package-json/v/ramalingesha/agb-shared-contracts)](https://github.com/ramalingesha/agb-shared-contracts/packages)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Shared contracts and language-agnostic data structures for the AGB microservices ecosystem.

## Overview

This package contains centralized contracts that ensure consistency across Python and Node.js services:

- **Error Code Registry**: Standardized error codes with HTTP status mappings across 5 categories (AUTH, VAL, DB, SYS, BIZ)
- **API Response Schema**: Standard success/error response envelopes
- **Knowledge API Contract**: Read-surface JSON Schema (plus generated TypeScript types) for the Gnanora Knowledge Platform
- **Data Contracts**: Shared type definitions and validation schemas

## Installation

### For Node.js/TypeScript Services

```bash
npm install @ramalingesha/shared-contracts
```

### GitHub Packages Authentication

Since this package is published to GitHub Packages, you need to authenticate:

1. Create a Personal Access Token (PAT) with `read:packages` scope
2. Add to your `~/.npmrc`:

```
//npm.pkg.github.com/:_authToken=YOUR_GITHUB_TOKEN
@ramalingesha:registry=https://npm.pkg.github.com
```

Or use `.npmrc` in your project:

```
@ramalingesha:registry=https://npm.pkg.github.com
```

### For Python Services

```bash
# Download the JSON files directly
curl -O https://raw.githubusercontent.com/ramalingesha/agb-shared-contracts/main/error-codes.json
curl -O https://raw.githubusercontent.com/ramalingesha/agb-shared-contracts/main/api-response-schema.json
```

## Usage

### Node.js/TypeScript

```typescript
import errorCodes from '@ramalingesha/shared-contracts/error-codes.json';
import apiSchema from '@ramalingesha/shared-contracts/api-response-schema.json';

// Access error codes
const authError = errorCodes.errorCodes.AUTH_001;
console.log(authError.message); // "Authentication token is missing"
console.log(authError.httpStatus); // 401

// Use in error handling
throw new ApiError(
  errorCodes.errorCodes.VAL_001.code,
  errorCodes.errorCodes.VAL_001.message,
  errorCodes.errorCodes.VAL_001.httpStatus
);
```

### Python

```python
import json

# Load error codes
with open('error-codes.json') as f:
    error_codes = json.load(f)['errorCodes']

# Access error codes
auth_error = error_codes['AUTH_001']
print(auth_error['message'])  # "Authentication token is missing"
print(auth_error['httpStatus'])  # 401

# Use in error handling
raise ApiError(
    code=error_codes['VAL_001']['code'],
    message=error_codes['VAL_001']['message'],
    http_status=error_codes['VAL_001']['httpStatus']
)
```

## Contents

### error-codes.json

Centralized error code registry used by both Python (`agb-shared-utils-py`) and Node.js (`@agb/shared-utils-js`) shared utilities.

**Error Code Format:** `PREFIX_XXX` where PREFIX indicates category
- **AUTH**: Authentication and authorization errors (AUTH_001 - AUTH_005)
- **VAL**: Validation and input errors (VAL_001 - VAL_004)
- **DB**: Database and data persistence errors (DB_001 - DB_005)
- **SYS**: System and infrastructure errors (SYS_001 - SYS_005)
- **BIZ**: Business logic and rule violations (BIZ_001 - BIZ_003)

**Structure:**
```json
{
  "AUTH_001": {
    "code": "AUTH_001",
    "message": "Authentication token is missing",
    "httpStatus": 401,
    "severity": "error",
    "category": "AUTH",
    "description": "The request does not contain a required authentication token"
  }
}
```

**Severity Levels:**
- `info`: Informational message, no action required
- `warning`: Warning condition, may require attention
- `error`: Error condition, requires immediate attention
- `critical`: Critical failure, system integrity at risk

**Versioning Strategy:**
- Follows semantic versioning (MAJOR.MINOR.PATCH)
- Error codes are **never removed**, only marked as deprecated
- Deprecated codes include `deprecatedAt` timestamp and `replacedBy` field
- MAJOR: Breaking changes in error structure
- MINOR: New error codes added
- PATCH: Message or documentation updates

### api-response-schema.json

JSON Schema defining standard API response format for all services.

**Success Response:**
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "timestamp": "2026-01-19T10:30:00Z",
    "requestId": "uuid",
    "pagination": { ... }
  }
}
```

**Error Response:**
```json
{
  "success": false,
  "error": {
    "code": "VAL_001",
    "message": "Request validation failed",
    "details": { ... },
    "timestamp": "2026-01-19T10:30:00Z",
    "requestId": "uuid",
    "path": "/api/v1/endpoint"
  }
}
```

### knowledge-api.schema.json

Read surface for the Gnanora Knowledge Platform — JSON Schema (draft-07), the
contract behind the mock adapter, the static-file adapter, and the eventual live
service. All three MUST satisfy this schema; responses are wrapped in the standard
envelope above (the schema's definitions describe the `data` payload only). Source of
truth: Confluence UPDS → Knowledge Platform → K3.

**Covers:** `DiscoverIndex`, `Knowledge`, `ExplanationSummary`, `ExplanationContent`,
`Block`, `Slide`, `Narration`, `MediaRef`, `StudyJam` (2.6.0, the Friend style as a two-friend conversation: optional `ExplanationContent.studyJam`, optional `ExplanationSummary.styleVariants`), and their supporting types
(`LanguageCode`, `StyleId`, `ExplanationForm`, `VariantStatus`, etc.).

**Variant status** (`VariantStatus`) is part of the contract, not an implementation
detail — every adapter must be able to return all three:
- `ready` — content present
- `generating` — content absent, `retryAfterSeconds` present; client polls
- `unavailable` — content absent, `fallback` present (nearest available combination)

**Consuming the raw schema** (e.g. for runtime `ajv` validation of fixtures/responses):

```javascript
const knowledgeApiSchema = require('@ramalingesha/shared-contracts/knowledge-api.schema.json');
```

**Consuming the generated TypeScript types**:

```typescript
import type { Knowledge, ExplanationContent, DiscoverIndex } from '@ramalingesha/shared-contracts/types/knowledge-api';
```

The types are generated from the schema via `npm run generate:types`
(`json-schema-to-typescript`) and committed under `types/knowledge-api/` — a
topic-grouped split (`primitives.d.ts`, `media.d.ts`, `content-blocks.d.ts`,
`explanation.d.ts`, `knowledge.d.ts`, `narration.d.ts`, `study-jam.d.ts`), each kept well under
~200 lines, plus a barrel `index.d.ts` that re-exports all of them. The import path
above is unchanged — TypeScript resolves `.../types/knowledge-api` to
`types/knowledge-api/index.d.ts` the same way it would resolve to a single file — so
existing consumers get every type they did before with no import changes. CI fails
the build if the committed split drifts from what the schema currently generates, so
there is no separate build step for a consumer that only wants types.

### schemas/dashboard (parent dashboard, 2.29.0)

Contracts for guardian profiles (AGB-904) and the progress service (AGB-1067): token claims
(`profile`, `guardian`, `consent_v`), the guardian API, `LearningEvent` with a `detail` per kind,
the progress API and `dashboard-errors.json`. JSON Schema (draft-07) is the source;
`types/dashboard/index.d.ts` is generated by `npm run generate:dashboard-types`; examples are in
`examples/dashboard/`; tests are `scripts/validate-dashboard-schemas.js` (part of `npm run validate`).

```javascript
const { BATCH_MAX, HEADER_PROFILE_ID, profileOf, isStudentToken } = require('@ramalingesha/shared-contracts/dashboard');
const eventSchema = require('@ramalingesha/shared-contracts/schemas/dashboard/learning-event.schema.json');
```
```typescript
import type { LearningEvent, StudentProfile } from '@ramalingesha/shared-contracts/types/dashboard';
```

An absent `profile` claim means adult. At most `BATCH_MAX` (50) events per intake request.

2.21.0 (all additive): `sectionIndex` on `read`/`listen`; `practiceTotal` on `round-complete` (student actor only,
server verifies); `correction.replacement` with actor limits and the chain rule (described on `EventCorrection`);
response shapes for `map`, `topic`, `home`, `my-learning` and `export` in `progress-reads.schema.json`
(`ChangesResponse` is in `progress-api.schema.json`); `EXPORT_TOO_LARGE` and `INVALID_PARAMETER`; the two-band
`GuardianAgeBand` (`under13` | `13to17`) with `guardianAgeBandOf()` and the claim shapes. Valid examples are in
`examples/dashboard/`, deliberately invalid ones in `examples/dashboard/invalid/`.

2.22.0 (all additive, AGB-1099): the `activity-done` event kind (parent actor only, ids only, idempotent by
`eventId`), optional `mixUpId` and `newCase` on the `answer` detail, and on the content side (`knowledge-api.schema.json`)
the `activity` block, `mixUpMatches`, `newCase` and `tests` on `qa` blocks, `Knowledge.buildsOn` and
`Knowledge.sections[].expectedSeconds`; examples in `examples/knowledge-api/`. The progress service does not read any of
these yet. Deployment order: publish contracts, upgrade the progress service to 2.22, then ship an app and content that
send them (a service on 2.21 rejects the new kind and fields with `EVENT_INVALID`). Details: `CHANGELOG.md`.

2.23.0 (all additive, AGB-1148, learner notes Phase A): `quoteOffset` and the server-set `redacted` on the `note` event detail, `audience` and `guardianVisible` on `Note`, `NoteSearchRequest` (POST) and `NoteSearchResponse`, `NoteVersionsResponse`, `LearnerRelation` and `LearnerStatusResponse`, `SelfExportResponse` (deleted notes as `{ id, deletedAt }`), `derivedPending` on `ExportResponse` and `ready` on the map, topic, home, my-learning and reviews answers, the own-consent and step-up types, `Note.quoteOffset`, a paged notes list (`cursor`, `NoteListQuery`), `notes` and `noteReplies` on the guardian export, `LearnerEraseRequest`, `redacted` on corrections, the per-event codes `EVENT_KIND_NOT_ALLOWED`, `LINK_ERASED` and `SCHEMA_UNSUPPORTED`, and the step-up codes `STEP_UP_REQUIRED`, `STEP_UP_CODE_INVALID`, `STEP_UP_LOCKED` and `STEP_UP_SEND_LIMITED`. No sharing types (Phase B). Deployment order: publish contracts, progress service, user-management, app. Details: `CHANGELOG.md`.

2.43.0 (additive, AGB-1442, draft, not published): a mandatory unit on number questions; number, unit and help used recorded apart; unit results for parents and teachers kept apart from the weak-spot causes. See the CHANGELOG.

2.42.0 (additive, AGB-1551, learning framework; `knowledge-api.schema.json`; not published): `LearningStages`, `LearningRecallPrompt`, `LearningRewindConcept` (authored Recall, Rewind and Apply content; Apply reuses `Activity`). No existing definition changes.

2.41.0 (additive, AGB-1442, number-entry practice questions; `knowledge-api.schema.json`): `QaKind` gains `number`; optional `numberAnswer` (`NumberAnswer`: `value`, `accepted`, `unit`, `wrongHints`) on `qa` blocks, required when `kind` is `number`. Older readers show `answer` as for any other question.

2.40.0 (additive, AGB-1318, teacher note; new `schemas/dashboard/teacher-note.schema.json`): `TeacherNote`, list, create, save, marks, consent and report requests, `TeacherNoteLimits`, `TeacherNoteLimitDetail`, admin review shapes, the internal `TeacherNoteUsageSnapshot`, `EffectiveLimitsRequest`/`EffectiveLimitsResponse`; eleven `TEACHER_NOTE_*` error codes; 16 examples.
2.39.0 (flagged minor, AGB-1120, guardian age band and PIN verify converge on user-management): `StudentProfile.ageBand` and `CreateStudentProfileRequest.ageBand` are `under13` | `13to17` (the four-band values are no longer valid there); new optional reserved `ageGroup` (`5-7` to `14-17`); `ageBandGuardian` and `ParentGateVerifyResponse` deprecated; `ParentGateVerifyResult` (`{ ok, elevatedUntil }`) is the canonical verify answer; one new example.
2.38.0 (additive, AGB-1080, teacher class view; new `schemas/dashboard/class-view.schema.json`): `ClassViewResponse` (`GET /circles/{circleId}/class-view`; closed object, always three bands and six causes, every count a multiple of 5), `ClassSummaryRequest` and `ClassSummaryResponse` (internal, UMS to the progress service), `CircleSharingList`, `SetClassSummaryRequest` and `StopClassSummaryRequest` (parent per-Circle consent, PIN required), `MyCircleClassView`; error codes `CLASS_VIEW_UNAVAILABLE` (503) and `CLASS_TOO_LARGE` (409); nine examples.
2.37.0 (additive, AGB-1244): `CreateFamilyCodeRequest` and `FamilyCodeResponse` (`POST /circles/{circleId}/family-codes`), `JoinCircleRequest` (`POST /guardians/me/students/{studentId}/circles/join`, parent PIN required), `RemoveFromCircleRequest` (`POST /guardians/me/students/{studentId}/circles/{circleId}/remove`), `StudentCircle` and `StudentCirclesResponse` (`GET /guardians/me/students/{studentId}/circles`); six examples.
2.36.0 (additive, AGB-1240): optional `shareWithTeachers` on `StudentProfile` (the parent's per-child setting, off by default), `SetTeacherSharingRequest` (`PUT /guardians/me/students/{studentId}/teacher-sharing`, PIN required) and `TeacherAccessResponse` (`GET /teacher-access/students/{studentId}`); examples `student-profile-share-with-teachers.json`, `set-teacher-sharing-request.json`, `teacher-access-response.json`.

2.35.0 (additive, AGB-1228): `StudyJam.chapter.audience` accepts `adult` as well as `professional` (a college lesson's Study Jam), and a choice activity's `kind` also accepts `what` and `which`; example `explanation-content-studyjam-adult.json`.

2.34.0 (additive, AGB-1210): `studio/coverage-report.schema.json` gains an optional `openQuestions` list (findings only the teacher can settle), optional `summary.openQuestions` and `summary.line`, and severity `question` in `warnings[]` and `failures[]`; example `coverage-report-open-questions.json`.

2.33.0 (additive, AGB-1206): the `ExamPrep` definition, the published `exam-prep.json` of a college lesson (revision sheet and one topic answered at 1, 2, 3 and 5 marks).

2.32.0 (additive, AGB-1196): audience preset `college-and-adult`, style `textbook`, optional `part` and `added` on a content block, template item family `unit` (college lessons).

2.31.0 (additive, AGB-1203): optional `message`, `position`, `ahead`, `etaMinutes`, `load`, `limit` and `lowDisk` on a stage `wait`, and `tokens` and `tokensFresh` on a stage `actual` (why work waits, its place in line, and one token figure).

2.30.0 (additive, AGB-1195): optional `updating` (boolean) on each `marks` entry of a `lesson-view` card (true while an Update of that section runs or waits in the draft; absent for an older Worker). No republished example is edited.

2.29.0 (additive, AGB-1187 and AGB-1188): the `note-category` and `saved-idea` event kinds (student actor, learner-only; server-set `aliasOf` and `redacted`), optional `categoryId` on note events, `Note` and `NoteListQuery`, `categoryLabel` on `Note` (the only thing a guardian sees), `LearnerStatusResponse.capabilities`, the learner reads `NoteCategoryListResponse` and `SavedIdeasResponse`, `noteCategories` and `savedIdeas` on `SelfExportResponse`, and the codes `CATEGORY_LIMIT`, `CATEGORY_NAME_TAKEN` and `SAVED_IDEAS_LIMIT`. A guardian never receives a `note-category` or `saved-idea` event or a `categoryId` (only the plain-text `categoryLabel`). Deployment order: publish contracts (owner's OK), progress service with its switch off, switch on, app. Details: `CHANGELOG.md`.

2.27.0 (additive, AGB-1186): optional `createdFrom` and `createdTo` (ISO date `YYYY-MM-DD`, inclusive, UTC day bounds) on `NoteListQuery` and `NoteSearchRequest`. Deployment order: publish contracts, progress service, app. Details: `CHANGELOG.md`.

2.26.0 (additive, AGB-1074 e2e F-1): the notes list, search and `Note` list what the progress service really sends: optional `studentId`, `nextCursor` (an alias of `cursor`), and per note `status`, `statusKey`, `tagKey`, `edited`, `updatedAt`. Details: `CHANGELOG.md`.
2.25.0 (additive, AGB-1074): optional `required` (`password` | `totp` | `code`) on `StepUpStartResponse`, listing exactly which proofs the server will require; absent means infer from `method`. Details: `CHANGELOG.md`.

### schemas/studio (Content Studio, 2.13.0)

The contracts of the Content Studio (AGB-888): jobs, stages, review states and records,
producers, provider profiles, templates, the media store and the Runner settings. JSON Schema
(draft-07) is the source; `types/studio/index.d.ts` is generated by `npm run generate:studio-types`
and one example per contract lives in `examples/studio/`.

```javascript
const job = require('@ramalingesha/shared-contracts/schemas/studio/job.schema.json');
```
```typescript
import type { StudioJob, StudioStage } from '@ramalingesha/shared-contracts/types/studio';
```

Rules the contracts keep: paths are *store keys* (relative, forward-slash, no drive letter);
providers are names (`api:<name>`, `voice:<name>`, `parse:<name>`), not enum entries; review
roles are configuration (`studio-config`), so a Circle teacher is added without a schema change;
a published template version (`id@version`) is immutable and a changed pattern is a new version;
review state `locked` is terminal (`review-transitions.json`). Tests:
`scripts/validate-studio-schemas.js`, part of `npm run validate`. Set `STUDIO_TEMPLATES_DIR=<folder>`
to also validate a folder of template files (used by gnanora-content).

Change after publish, import and sample size (2.18.0, AGB-1020 / AGB-1035 / AGB-1028): new schemas `facet-change-request`, `take-down-request`, `change-open-result`, `discard-result`, `take-down-result`, `facet-history`, `master-history`, `add-section-request`, `import-request`, `import-result`; optional `comment-send.expectedVersion`, `approve-result.version` / `draft`, `job-item.totalSections`; `run.inputRef` / `outputRef` document the import and change keys. All optional or new, so 2.17.0 documents stay valid.

Creator journey (2.13.0, AGB-888 Phase 6a): `job` gains optional `kind`, `lessonId`, `facet`, `knowledgeName`, `outputs`, `audience`, `review`; `template.source`; new schemas `lesson` and `lesson-facet`; `TemplateKind` `audience`; wait reasons `paused` and `cancelled`; data files `audience-presets.json` and `studio-errors.json`. All optional or new, so 2.12.0 documents stay valid.

Job status and plan (2.12.0, AGB-922/923/924): `stage` gains optional `progress`, `wait`, `startedAt`, `finishedAt`, `estimate`, `actual`; `job.autoContinue`; new schemas `job-plan`, `runner-presence`, `notification`, `notification-prefs`. All optional or new, so 2.11.0 documents stay valid.

Generation items (2.11.0, AGB-908/909/910): a lesson template's `body.generate` (schema `template-generate`) lists the
items to produce as data (id, family, `after` dependencies, producers per tier, grouping, checks, review unit,
`required`, `when`). Review keys keep the grammar `<style>:<lang>:<blockId>`; the styles in use are `simple`,
`favorite-teacher`, `professional`, `friend` (Study Jam), `bank`, `activity`, `glossary`, `objects`, `lab` and `practice`.
Each item writes only under `studio-jobs/<job>/items/<item>/` (`keys.json` follows `item-keys`; the Practice item writes
`out/practice.json`, schema `practice`: ids only, never question or answer text). `gate-index` gains the `items` gate.

## Version

Current version: **1.2.0** (Updated 2026-08-26)

See [CHANGELOG.md](CHANGELOG.md) for detailed version history.

## CI/CD Pipeline

This repository includes automated validation and publishing:

### Validation (on PR)
- JSON syntax validation
- Error code uniqueness check
- Required fields validation
- Version consistency verification
- CHANGELOG update enforcement
- Breaking changes detection

### Publishing (on tag push)
- Automated validation tests
- Version consistency checks
- Publish to GitHub Packages
- GitHub Release creation with CHANGELOG

## Development

### Running Validation Locally

```bash
npm install  # Install dependencies (if any)
npm run validate
```

### Publishing a New Version

1. Update version in `package.json`, `error-codes.json`, and `api-response-schema.json`
2. Document changes in `CHANGELOG.md`
3. Commit changes: `git commit -am "Release v1.1.0"`
4. Create and push tag: `git tag v1.1.0 && git push origin v1.1.0`
5. GitHub Actions will automatically publish to GitHub Packages

## Integration

This package is referenced by:
- `agb-shared-utils-py` (Python shared utilities)
- `@agb/shared-utils-js` (Node.js shared utilities)

Changes to contracts in this package affect all consuming services. Ensure backward compatibility when making modifications.

## Contributing

When adding new error codes:
1. Choose appropriate category (AUTH, VAL, DB, SYS, BIZ)
2. Assign correct HTTP status code
3. Set appropriate severity level
4. Provide clear, actionable error message
5. Include detailed description
6. Update version number following semver
7. Document changes in CHANGELOG.md

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Links

- **Repository**: https://github.com/ramalingesha/agb-shared-contracts
- **Registry**: https://npm.pkg.github.com/@ramalingesha
- **Issues**: https://github.com/ramalingesha/agb-shared-contracts/issues
- **Packages**: https://github.com/ramalingesha?tab=packages

## Related Documentation

- [Shared Libraries Confluence](https://jslipi.atlassian.net/wiki/spaces/UPDS/pages/7536890)
- [User Management Shared Utils Strategy](https://github.com/ramalingesha/ai_gnan_bandar/blob/master/docs/architecture/user_management_shared_utils_strategy.md)

## Local gates

GitHub Actions runs only after a merge or push to `main` (never per pull request), so every gate runs
on your machine first, through [husky](https://typicode.github.io/husky/) git hooks. `npm ci` / `npm install`
installs them (the `prepare` script); `HUSKY=0` skips the install, which is what CI does.

- `pre-commit` (fast, offline): JSON syntax, `npm run validate`, version consistency.
- `pre-push` (the full set CI runs): JSON syntax, `npm run validate`, generated types up to date, version consistency, and (against the local `origin/main`) CHANGELOG updated and no error code removed.

A failing gate stops the commit or push and prints which gate failed. Fix the cause. **Do not use
`--no-verify`** (or `HUSKY=0`) to get around a hook; that is how broken code reaches `main`.
