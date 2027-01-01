#!/usr/bin/env node
/**
 * Validation and tests for the dashboard contracts (AGB-1084): token claims, guardian API,
 * learning events and the progress API. Plain node:assert, no test framework.
 *
 * Checks: every schema compiles; every example validates against its definition; one valid
 * fixture per event kind and the kinds list matches; negative cases (unknown kind, wrong detail,
 * missing field, extra field, batch over 50, empty batch, ladder out of range); the error
 * registry; the runtime helpers (absent profile is adult); and that no schema or example assumes
 * an OS, a drive letter, a backslash or an absolute path.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const Ajv = require('ajv');
const dashboard = require('../dashboard');

const ROOT = path.join(__dirname, '..');
const SCHEMA_DIR = path.join(ROOT, 'schemas', 'dashboard');
const EXAMPLE_DIR = path.join(ROOT, 'examples', 'dashboard');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

let failures = 0;
let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok   ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`  FAIL ${name}\n       ${String(error.message).split('\n').join('\n       ')}`);
  }
}

// `format: date-time` is documentation for producers; ajv-formats is not a dependency of this package.
const ajv = new Ajv({ allErrors: true, strict: false, validateFormats: false });
const schemaFiles = fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.schema.json')).sort();
for (const file of schemaFiles) ajv.addSchema(readJson(path.join(SCHEMA_DIR, file)), file);
const validatorFor = (file, name) => ajv.getSchema(`${file}.schema.json#/definitions/${name}`);
const example = (name) => structuredClone(readJson(path.join(EXAMPLE_DIR, `${name}.json`)));

function valid(file, name, doc) {
  const validate = validatorFor(file, name);
  assert.ok(validate, `${file}#${name} did not compile`);
  assert.equal(validate(doc), true, `${name}: ${JSON.stringify(validate.errors)}`);
}
function invalid(file, name, doc, keyword, where) {
  const validate = validatorFor(file, name);
  assert.ok(validate, `${file}#${name} did not compile`);
  assert.equal(validate(doc), false, `${name}: expected the document to be rejected`);
  if (keyword) {
    const hit = validate.errors.some((e) => e.keyword === keyword && (!where || `${e.instancePath} ${JSON.stringify(e.params)}`.includes(where)));
    assert.ok(hit, `${name}: rejected, but not for ${keyword}/${where}. Errors: ${JSON.stringify(validate.errors)}`);
  }
}

const KINDS = ['read', 'listen', 'revisit', 'answer', 'reveal', 'self-check', 'teach-back', 'revision', 'round-start', 'round-complete', 'note', 'buddy-question', 'switch', 'help-request', 'review-done', 'activity-done', 'correction'];
// example file -> [schema file, definition]
const EXAMPLES = {
  'token-claims-student': ['token-claims', 'ProfileTokenClaims'],
  'student-profile': ['guardian', 'StudentProfile'],
  'create-student-profile-request': ['guardian', 'CreateStudentProfileRequest'],
  'profile-consent': ['guardian', 'ProfileConsent'],
  'parent-gate-verify-request': ['guardian', 'ParentGateVerifyRequest'],
  'parent-gate-verify-response': ['guardian', 'ParentGateVerifyResponse'],
  'event-intake-request': ['progress-api', 'EventIntakeRequest'],
  'event-intake-response': ['progress-api', 'EventIntakeResponse'],
  'positions-response': ['progress-api', 'PositionsResponse'],
  'changes-response': ['progress-api', 'ChangesResponse'],
  note: ['progress-api', 'Note'],
  'create-note-request': ['progress-api', 'CreateNoteRequest'],
  'edit-note-request': ['progress-api', 'EditNoteRequest'],
  'note-reply-request': ['progress-api', 'NoteReplyRequest'],
  'review-list-response': ['progress-api', 'ReviewListResponse'],
  'review-done-request': ['progress-api', 'ReviewDoneRequest'],
  'review-rhythm': ['progress-api', 'ReviewRhythm'],
  'catch-up-response': ['progress-api', 'CatchUpResponse'],
};
// 2.21.0 (AGB-1096): new examples. Event fixtures are listed in NEW_EVENT_EXAMPLES.
const EXAMPLES_2_21 = {
  'map-response': ['progress-reads', 'MapResponse'],
  'topic-response': ['progress-reads', 'TopicResponse'],
  'topic-response-help': ['progress-reads', 'TopicResponse'],
  'home-response': ['progress-reads', 'HomeResponse'],
  'my-learning-response': ['progress-reads', 'MyLearningResponse'],
  'export-response': ['progress-reads', 'ExportResponse'],
  'claim-student-request': ['guardian', 'ClaimStudentRequest'],
  'claim-student-request-code': ['guardian', 'ClaimStudentRequest'],
  'claimable-students-response': ['guardian', 'ClaimableStudentsResponse'],
  'claim-code-response': ['guardian', 'ClaimCodeResponse'],
  'parent-gate-verify-result': ['guardian', 'ParentGateVerifyResult'],
  'student-profile-guardian-band': ['guardian', 'StudentProfile'],
  'create-student-profile-request-guardian-band': ['guardian', 'CreateStudentProfileRequest'],
};
// 2.36.0 (AGB-1240): the parent's teacher-sharing setting and the teacher access check.
const EXAMPLES_2_36 = {
  'student-profile-share-with-teachers': ['guardian', 'StudentProfile'],
  'set-teacher-sharing-request': ['guardian', 'SetTeacherSharingRequest'],
  'teacher-access-response': ['guardian', 'TeacherAccessResponse'],
};
// 2.39.0 (AGB-1120): the reserved finer age group next to the two-band `ageBand`.
const EXAMPLES_2_39 = {
  'student-profile-age-group': ['guardian', 'StudentProfile'],
};
// 2.37.0 (AGB-1244): a parent enrols the child in a Circle with a family code and the parent PIN.
const EXAMPLES_2_37 = {
  'create-family-code-request': ['guardian', 'CreateFamilyCodeRequest'],
  'family-code-response': ['guardian', 'FamilyCodeResponse'],
  'join-circle-request': ['guardian', 'JoinCircleRequest'],
  'remove-from-circle-request': ['guardian', 'RemoveFromCircleRequest'],
  'student-circle': ['guardian', 'StudentCircle'],
  'student-circles-response': ['guardian', 'StudentCirclesResponse'],
};
// 2.38.0 (AGB-1080): teacher class view, internal class summary and the parent per-Circle consent shapes (class-view.schema.json).
const EXAMPLES_2_38 = {
  'class-view-response': ['class-view', 'ClassViewResponse'],
  'class-view-response-not-enough-shared': ['class-view', 'ClassViewResponse'],
  'class-summary-request': ['class-view', 'ClassSummaryRequest'],
  'class-summary-response': ['class-view', 'ClassSummaryResponse'],
  'class-summary-response-not-enough-shared': ['class-view', 'ClassSummaryResponse'],
  'circle-sharing-list': ['class-view', 'CircleSharingList'],
  'set-class-summary-request': ['class-view', 'SetClassSummaryRequest'],
  'stop-class-summary-request': ['class-view', 'StopClassSummaryRequest'],
  'my-circle-class-view': ['class-view', 'MyCircleClassView'],
};
// 2.40.0 (AGB-1318): teacher note (teacher-note.schema.json).
const EXAMPLES_2_40 = {
  'teacher-note': ['teacher-note', 'TeacherNote'],
  'teacher-note-list-response': ['teacher-note', 'TeacherNoteListResponse'],
  'teacher-note-list-response-empty': ['teacher-note', 'TeacherNoteListResponse'],
  'create-teacher-note-request': ['teacher-note', 'CreateTeacherNoteRequest'],
  'save-teacher-note-request': ['teacher-note', 'SaveTeacherNoteRequest'],
  'teacher-note-voice-report': ['teacher-note', 'TeacherNoteVoiceReport'],
  'teacher-note-consent-request': ['teacher-note', 'TeacherNoteConsentRequest'],
  'teacher-note-report-request': ['teacher-note', 'TeacherNoteReportRequest'],
  'teacher-note-limits': ['teacher-note', 'TeacherNoteLimits'],
  'teacher-note-limit-detail': ['teacher-note', 'TeacherNoteLimitDetail'],
  'teacher-note-review-response': ['teacher-note', 'TeacherNoteReviewResponse'],
  'teacher-note-reassign-request': ['teacher-note', 'TeacherNoteReassignRequest'],
  'teacher-note-approval-setting': ['teacher-note', 'TeacherNoteApprovalSetting'],
  'teacher-note-usage-snapshot': ['teacher-note', 'TeacherNoteUsageSnapshot'],
  'effective-limits-request': ['teacher-note', 'EffectiveLimitsRequest'],
  'effective-limits-response': ['teacher-note', 'EffectiveLimitsResponse'],
};
const NEW_EVENT_EXAMPLES = ['event-read-section-index', 'event-listen-section-index', 'event-round-complete-totals', 'event-correction-replacement', 'event-teach-back-no-key-words'];
// 2.22.0 (AGB-1099): the answer with a mix-up id; the activity-done event is the 17th kind.
const NEW_EVENT_EXAMPLES_2_22 = ['event-answer-mixup'];
// 2.23.0 (AGB-1148, learner notes Phase A): new examples. The 2.22.0 examples are NOT edited, so they are the
// compatibility fixtures; the quoteOffset, audience and not-ready shapes are new files.
const EXAMPLES_2_23 = {
  'create-note-request-quote-offset': ['progress-api', 'CreateNoteRequest'],
  'edit-note-request-quote-offset': ['progress-api', 'EditNoteRequest'],
  'note-only-me': ['progress-api', 'Note'],
  'note-guardian': ['progress-api', 'Note'],
  'note-search-request': ['progress-api', 'NoteSearchRequest'],
  'note-search-response': ['progress-api', 'NoteSearchResponse'],
  'note-versions-response': ['progress-api', 'NoteVersionsResponse'],
  'learner-status-response': ['progress-api', 'LearnerStatusResponse'],
  'learner-status-response-guarded': ['progress-api', 'LearnerStatusResponse'],
  'learner-status-response-none': ['progress-api', 'LearnerStatusResponse'],
  'self-export-response': ['progress-api', 'SelfExportResponse'],
  'export-response-derived-pending': ['progress-reads', 'ExportResponse'],
  'map-response-not-ready': ['progress-reads', 'MapResponse'],
  'my-learning-response-not-ready': ['progress-reads', 'MyLearningResponse'],
  'home-response-not-ready': ['progress-reads', 'HomeResponse'],
  'review-list-response-not-ready': ['progress-api', 'ReviewListResponse'],
  'learner-record-consent-request': ['guardian', 'LearnerRecordConsentRequest'],
  'learner-record-consent': ['guardian', 'LearnerRecordConsent'],
  'step-up-start-response': ['guardian', 'StepUpStartResponse'],
  'step-up-complete-request': ['guardian', 'StepUpCompleteRequest'],
  'step-up-complete-response': ['guardian', 'StepUpCompleteResponse'],
  'note-quote-offset': ['progress-api', 'Note'],
  'note-list-response-paged': ['progress-api', 'NoteListResponse'],
  'note-list-query': ['progress-api', 'NoteListQuery'],
  'learner-erase-request': ['progress-api', 'LearnerEraseRequest'],
  'export-response-with-notes': ['progress-reads', 'ExportResponse'],
};
// 2.25.0 (AGB-1074): optional `required` proofs on StepUpStartResponse. The 2.23.0 start example is NOT edited.
const EXAMPLES_2_25 = {
  'step-up-start-response-required-password-totp': ['guardian', 'StepUpStartResponse'],
  'step-up-start-response-required-code-totp': ['guardian', 'StepUpStartResponse'],
  'step-up-start-response-required-code': ['guardian', 'StepUpStartResponse'],
};
// 2.26.0 (AGB-1074 e2e F-1): the notes responses as the progress service really sends them. No earlier example is edited.
const EXAMPLES_2_26 = {
  'note-server-list-response': ['progress-api', 'NoteListResponse'],
  'note-server-list-response-page': ['progress-api', 'NoteListResponse'],
  'note-server-search-response': ['progress-api', 'NoteSearchResponse'],
  'note-server-note-edited': ['progress-api', 'Note'],
};
// 2.27.0 (AGB-1186): created-date range on the notes list and search. No earlier example is edited.
const EXAMPLES_2_27 = {
  'note-list-query-created-range': ['progress-api', 'NoteListQuery'],
  'note-search-request-created-range': ['progress-api', 'NoteSearchRequest'],
};
const NEW_EVENT_EXAMPLES_2_23 = ['event-note-quote-offset', 'event-note-redacted-create', 'event-note-redacted-guardian-reply', 'event-correction-redacted'];
// 2.29.0 (AGB-1187, AGB-1188): custom note categories and saved ideas. No earlier example is edited.
const KINDS_2_29 = [...KINDS, 'note-category', 'saved-idea'];
const EXAMPLES_2_29 = {
  'note-category-ids': ['progress-api', 'Note'],
  'note-guardian-category-label': ['progress-api', 'Note'],
  'note-category-list-response': ['progress-api', 'NoteCategoryListResponse'],
  'saved-ideas-query': ['progress-api', 'SavedIdeasQuery'],
  'saved-ideas-response': ['progress-api', 'SavedIdeasResponse'],
  'learner-status-response-capabilities': ['progress-api', 'LearnerStatusResponse'],
  'note-list-query-category': ['progress-api', 'NoteListQuery'],
  'self-export-response-extras': ['progress-api', 'SelfExportResponse'],
};
const NEW_EVENT_EXAMPLES_2_29 = ['event-note-category-rename', 'event-note-category-delete', 'event-note-category-alias', 'event-note-category-redacted', 'event-saved-idea-remove', 'event-note-categoryid', 'event-note-categoryid-clear', 'event-note-parent-reply'];
// What 2.29.0 added to progress-api.schema.json, removed again so the older tag comparisons below still describe their own release.
const ADDED_2_29 = { Note: ['categoryId', 'categoryLabel'], SelfExportNote: ['categoryId'], NoteListQuery: ['categoryId'], LearnerStatusResponse: ['capabilities'], SelfExportResponse: ['noteCategories', 'savedIdeas'] };
const progressApiDefs = () => readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions;
const NEW_DEFINITIONS_2_29 = ['NoteCategoryItem', 'NoteCategoryListResponse', 'SavedIdeasQuery', 'SavedIdea', 'SavedIdeasResponse', 'SelfExportNoteCategory', 'SelfExportSavedIdea'];
function without229(now, old) {
  const out = structuredClone(now);
  for (const name of NEW_DEFINITIONS_2_29) delete out.definitions[name];
  for (const [name, props] of Object.entries(ADDED_2_29)) for (const prop of props) delete out.definitions[name].properties[prop];
  out.definitions.EventResult.description = old.definitions.EventResult.description;
  out.definitions.SelfExportResponse.description = old.definitions.SelfExportResponse.description;
  // AGB-1246: documentation only (deprecated + the real route in the description); the shape is compared as before
  delete out.definitions.NoteReplyRequest.deprecated;
  out.definitions.NoteReplyRequest.description = old.definitions.NoteReplyRequest.description;
  // privacy wording added in 2.29.0 on guardian-facing definitions
  for (const name of ['ChangeEntry', 'Note', 'NoteListResponse']) {
    if (old.definitions[name].description === undefined) delete out.definitions[name].description;
    else out.definitions[name].description = old.definitions[name].description;
  }
  return out;
}
const INVALID_DIR = path.join(EXAMPLE_DIR, 'invalid');
const jsonFiles = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
const event = (kind) => example(`event-${kind}`);
const validEvent = (e) => valid('learning-event', 'LearningEvent', e);
const invalidEvent = (e) => invalid('learning-event', 'LearningEvent', e);

console.log('Dashboard contracts');

test('every schema compiles, declares draft-07 and every definition has a title', () => {
  assert.equal(schemaFiles.length, 8); // 2.38.0 (AGB-1080) adds class-view.schema.json; 2.40.0 (AGB-1318) adds teacher-note.schema.json
  for (const file of schemaFiles) {
    const schema = readJson(path.join(SCHEMA_DIR, file));
    assert.equal(schema.$schema, 'http://json-schema.org/draft-07/schema#', file);
    for (const [name, def] of Object.entries(schema.definitions)) {
      assert.equal(def.title, name, `${file}#${name} title`);
      assert.ok(validatorFor(file.replace('.schema.json', ''), name), `${file}#${name} did not compile`);
    }
  }
});

test('every listed example validates against its definition', () => {
  for (const [name, [file, def]] of Object.entries(EXAMPLES)) valid(file, def, example(name));
  for (const [name, [file, def]] of Object.entries(EXAMPLES_2_21)) valid(file, def, example(name));
  for (const [name, [file, def]] of Object.entries({ ...EXAMPLES_2_23, ...EXAMPLES_2_25, ...EXAMPLES_2_26, ...EXAMPLES_2_27, ...EXAMPLES_2_29, ...EXAMPLES_2_36, ...EXAMPLES_2_37, ...EXAMPLES_2_38, ...EXAMPLES_2_39, ...EXAMPLES_2_40 })) valid(file, def, example(name));
  for (const name of NEW_EVENT_EXAMPLES_2_29) validEvent(example(name));
  for (const name of [...NEW_EVENT_EXAMPLES, ...NEW_EVENT_EXAMPLES_2_22, ...NEW_EVENT_EXAMPLES_2_23]) validEvent(example(name));
  const listed = new Set([...Object.keys(EXAMPLES), ...Object.keys(EXAMPLES_2_21), ...Object.keys(EXAMPLES_2_23), ...Object.keys(EXAMPLES_2_25), ...Object.keys(EXAMPLES_2_26), ...Object.keys(EXAMPLES_2_27), ...Object.keys(EXAMPLES_2_29), ...Object.keys(EXAMPLES_2_36), ...Object.keys(EXAMPLES_2_37), ...Object.keys(EXAMPLES_2_38), ...Object.keys(EXAMPLES_2_39), ...Object.keys(EXAMPLES_2_40), ...NEW_EVENT_EXAMPLES_2_29, ...NEW_EVENT_EXAMPLES, ...NEW_EVENT_EXAMPLES_2_22, ...NEW_EVENT_EXAMPLES_2_23, ...KINDS_2_29.map((k) => `event-${k}`)]);
  const onDisk = jsonFiles(EXAMPLE_DIR).map((f) => f.replace(/\.json$/, ''));
  assert.deepEqual(onDisk.filter((n) => !listed.has(n)), [], 'example without a test mapping');
  assert.deepEqual([...listed].filter((n) => !onDisk.includes(n)), [], 'mapping without an example');
});

test('one valid fixture per event kind, and the kinds list matches the union (19 kinds)', () => {
  const schema = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json'));
  assert.deepEqual(schema.definitions.EventKind.enum, KINDS_2_29);
  assert.equal(KINDS_2_29.length, 19);
  assert.equal(schema.definitions.LearningEvent.oneOf.length, 19);
  for (const kind of KINDS_2_29) {
    const e = event(kind);
    assert.equal(e.kind, kind, `event-${kind}.json has kind ${e.kind}`);
    validEvent(e);
  }
});

test('events: unknown kind is rejected', () => {
  const e = event('read'); e.kind = 'skim';
  invalidEvent(e);
  invalid('learning-event', 'EventKind', 'skim', 'enum');
});

test('events: the detail must belong to the kind', () => {
  const e = event('read'); e.detail = event('answer').detail;
  invalidEvent(e);
  const noAnswerId = event('answer'); delete noAnswerId.detail.questionId;
  invalidEvent(noAnswerId);
  const extra = event('round-start'); extra.detail = { anything: 1 };
  invalidEvent(extra);
  const badOutcome = event('revision'); badOutcome.detail.outcome = 'great';
  invalidEvent(badOutcome);
});

test('events: buddy-question carries the text; teach-back uses the four judgements; answer openedFirst; note tags', () => {
  const noText = event('buddy-question'); delete noText.detail.text; invalidEvent(noText);
  const long = event('buddy-question'); long.detail.text = 'x'.repeat(501); invalidEvent(long);
  const empty = event('buddy-question'); empty.detail.text = ''; invalidEvent(empty);
  for (const outcome of ['understood', 'words-only', 'gap', 'misconception']) { const e = event('teach-back'); e.detail.outcome = outcome; validEvent(e); }
  const old = event('teach-back'); old.detail.outcome = 'explained'; invalidEvent(old);
  const kw = event('teach-back'); kw.detail.keyWordsInEnglish = 'yes'; invalidEvent(kw);
  const opened = event('answer'); opened.detail.openedFirst = true; validEvent(opened);
  const badOpened = event('answer'); badOpened.detail.openedFirst = 'yes'; invalidEvent(badOpened);
  for (const tag of ['Rough note', 'Remember this', 'My example', 'I have a question', "I don't get this"]) { const e = event('note'); e.detail.tag = tag; validEvent(e); }
  const badTag = event('note'); badTag.detail.tag = 'question'; invalidEvent(badTag);
  const name = example('student-profile'); name.name = ''; invalid('guardian', 'StudentProfile', name, 'minLength');
  name.name = 'x'.repeat(61); invalid('guardian', 'StudentProfile', name, 'maxLength');
});

test('events: required fields, actor values and unknown fields', () => {
  for (const field of ['eventId', 'profileId', 'actor', 'actorId', 'at', 'detail']) {
    const e = event('read'); delete e[field]; invalidEvent(e);
  }
  const actor = event('read'); actor.actor = 'teacher'; invalidEvent(actor);
  const round = event('read'); round.round = 0; invalidEvent(round);
  const extra = event('read'); extra.name = 'Kavi'; invalidEvent(extra);
  const minimal = { eventId: 'e1', profileId: 'usr_s', kind: 'read', actor: 'student', actorId: 'usr_s', at: '2026-11-22T09:30:00+05:30', detail: {} };
  validEvent(minimal);
});

test('events: an imported reading event (migration) is valid', () => {
  const e = event('read'); e.eventId = 'mig-usr_student_01-k-its-all-a-cycle-s2'; e.detail = { imported: true };
  validEvent(e);
});

test('intake: batch of 50 is accepted, 51 and 0 are rejected (BATCH_MAX)', () => {
  assert.equal(dashboard.BATCH_MAX, 50);
  const one = event('read');
  const batch = (n) => ({ events: Array.from({ length: n }, (_, i) => ({ ...one, eventId: `e-${i}` })) });
  valid('progress-api', 'EventIntakeRequest', batch(50));
  invalid('progress-api', 'EventIntakeRequest', batch(51), 'maxItems');
  invalid('progress-api', 'EventIntakeRequest', batch(0), 'minItems');
  const bad = batch(2); bad.events[1].kind = 'skim';
  invalid('progress-api', 'EventIntakeRequest', bad);
  const schema = readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions;
  assert.equal(schema.EventIntakeRequest.properties.events.maxItems, dashboard.BATCH_MAX);
  assert.equal(schema.EventIntakeResponse.properties.results.maxItems, dashboard.BATCH_MAX);
});

test('intake: per-event result is accepted, duplicate or error', () => {
  valid('progress-api', 'EventResult', { eventId: 'e1', result: 'accepted' });
  valid('progress-api', 'EventResult', { eventId: 'e1', result: 'duplicate' });
  valid('progress-api', 'EventResult', { eventId: 'e1', result: 'error', error: { code: 'EVENT_INVALID', message: 'bad detail' } });
  invalid('progress-api', 'EventResult', { eventId: 'e1', result: 'rejected' }, 'enum');
});

test('ladder, weak-spot causes, review item types and next steps', () => {
  const defs = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions;
  for (const step of [1, 2, 3, 4, 5, 6]) valid('learning-event', 'LadderStep', step);
  for (const step of [0, 7, 2.5]) invalid('learning-event', 'LadderStep', step);
  assert.deepEqual(defs.LadderLabel.enum, [...dashboard.LADDER_LABELS]);
  assert.deepEqual(defs.WeakSpotCause.enum, ['missing-foundation', 'misconception', 'gap', 'words-without-meaning', 'language-barrier', 'forgot', 'rushed-or-peeked']);
  assert.deepEqual(defs.ReviewItemType.enum, ['help-request', 'teach-back-request', 'question-note', 'new-weak-spot', 'round-finished', 'weekly-plan-check', 'new-notes']);
  invalid('learning-event', 'WeakSpotCause', 'lazy', 'enum');
  valid('learning-event', 'NextStep', { kind: 'revision', knowledgeId: 'k1', sectionId: 's2' });
  valid('learning-event', 'NextStep', { kind: 'switch-language', to: 'kn' });
  invalid('learning-event', 'NextStep', { kind: 'give-up' }, 'enum');
  invalid('learning-event', 'NextStep', { sectionId: 's2' }, 'required', 'kind');
  invalid('learning-event', 'NextStep', 'revise', 'type');
});

test('token claims: all optional, student example valid, bad profile or consent_v rejected', () => {
  valid('token-claims', 'ProfileTokenClaims', {});
  valid('token-claims', 'ProfileTokenClaims', { sub: 'usr_x', profile: 'adult', scope: 'a b' });
  invalid('token-claims', 'ProfileTokenClaims', { profile: 'teacher' }, 'enum');
  invalid('token-claims', 'ProfileTokenClaims', { consent_v: '1' }, 'type');
  invalid('token-claims', 'ProfileTokenClaims', { guardian: '' }, 'minLength');
});

test('helpers: an absent profile claim is adult (profileOf, isStudentToken)', () => {
  assert.equal(dashboard.profileOf({}), 'adult');
  assert.equal(dashboard.profileOf(undefined), 'adult');
  assert.equal(dashboard.profileOf(null), 'adult');
  assert.equal(dashboard.profileOf({ profile: 'adult' }), 'adult');
  assert.equal(dashboard.profileOf({ profile: 'something-new' }), 'adult');
  assert.equal(dashboard.profileOf(example('token-claims-student')), 'student');
  assert.equal(dashboard.isStudentToken({ sub: 'usr_x' }), false);
  assert.equal(dashboard.isStudentToken({ profile: 'student' }), true);
});

test('header names and ladder labels', () => {
  assert.equal(dashboard.HEADER_PROFILE_ID, 'x-profile-id');
  assert.equal(dashboard.HEADER_GUARDIAN_ID, 'x-guardian-id');
  assert.deepEqual([...dashboard.LADDER_LABELS], ['Met', 'Tried', 'Gets it', 'Can explain', 'Remembers', 'Can use it']);
  assert.ok(Object.isFrozen(dashboard.LADDER_LABELS));
});

test('guardian: PIN is 4 to 6 digits, create needs consent, update needs a field', () => {
  valid('guardian', 'ParentGateVerifyRequest', { pin: '123456', deviceId: 'd1' });
  for (const pin of ['123', '1234567', 'abcd', 1234]) invalid('guardian', 'ParentGateVerifyRequest', { pin, deviceId: 'd1' });
  const noConsent = example('create-student-profile-request'); delete noConsent.consent;
  invalid('guardian', 'CreateStudentProfileRequest', noConsent, 'required', 'consent');
  invalid('guardian', 'UpdateStudentProfileRequest', {}, 'minProperties');
  valid('guardian', 'UpdateStudentProfileRequest', { avatar: 'fox' });
  const tooLong = example('parent-gate-verify-response'); tooLong.expiresInSeconds = 301;
  invalid('guardian', 'ParentGateVerifyResponse', tooLong, 'maximum');
  invalid('guardian', 'ProfileConsent', { version: 1, purposes: ['x'], status: 'paused' }, 'enum');
});

test('notes and reviews: edit and reply need something, rhythm is bounded, catch-up is at most 3', () => {
  invalid('progress-api', 'EditNoteRequest', {}, 'minProperties');
  invalid('progress-api', 'NoteReplyRequest', {}, 'minProperties');
  const rhythm = example('review-rhythm'); rhythm.days = [7]; invalid('progress-api', 'ReviewRhythm', rhythm, 'maximum');
  const minute = example('review-rhythm'); minute.minuteOfDay = 1440; invalid('progress-api', 'ReviewRhythm', minute, 'maximum');
  const item = example('review-list-response').items[0];
  invalid('progress-api', 'CatchUpResponse', { items: [item, item, item, item] }, 'maxItems');
  const wrongType = structuredClone(item); wrongType.type = 'weekly-chore';
  invalid('progress-api', 'ReviewItem', wrongType);
});

test('dashboard-errors: unique codes cover the spec and carry an HTTP status', () => {
  const list = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json')).codes;
  const codes = list.map((c) => c.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const needed of ['EXPORT_TOO_LARGE', 'INVALID_PARAMETER', 'PIN_LOCKED', 'CONSENT_REQUIRED', 'STUDENT_SCOPE_ONLY', 'CONSENT_NOT_ACTIVE', 'NOT_GUARDIAN', 'EVENT_INVALID', 'BATCH_TOO_LARGE', 'CURSOR_EXPIRED']) assert.ok(codes.includes(needed), needed);
  for (const c of list) {
    assert.match(c.code, /^[A-Z][A-Z_]+$/);
    assert.ok(Number.isInteger(c.httpStatus) && c.httpStatus >= 400 && c.httpStatus < 600, c.code);
    assert.ok(c.description.length > 10, c.code);
  }
});

const invalidExample = (name) => structuredClone(readJson(path.join(INVALID_DIR, `${name}.json`)));

test('2.21.0 back-compat: every 2.20.0 example (all 18 shapes and 16 event kinds) still validates under 2.22.0', () => {
  assert.equal(Object.keys(EXAMPLES).length, 18);
  for (const [name, [file, def]] of Object.entries(EXAMPLES)) valid(file, def, example(name));
  for (const kind of KINDS) validEvent(event(kind));
  // the minimal read and listen and round-complete shapes of 2.20.0 stay valid without any new field
  validEvent({ ...event('read'), detail: {} });
  validEvent({ ...event('round-complete'), detail: { sectionsRead: 3 } });
  validEvent({ ...event('correction'), detail: { correctsEventId: 'e0', reason: 'tap' } });
});

test('2.22.0 back-compat: every 2.20.0 and 2.21.0 example and event still validates, with none of the new fields', () => {
  assert.equal(Object.keys(EXAMPLES_2_21).length, 13);
  for (const [name, [file, def]] of Object.entries({ ...EXAMPLES, ...EXAMPLES_2_21 })) valid(file, def, example(name));
  for (const name of NEW_EVENT_EXAMPLES) validEvent(example(name));
  for (const kind of KINDS.filter((k) => k !== 'activity-done')) validEvent(event(kind));
  // an answer with none of the new detail fields, the minimal 2.20.0 shape
  validEvent({ ...event('answer'), detail: { questionId: 'q1', attempt: 1 } });
});

test('2.22.0 events: answer carries optional mixUpId and newCase', () => {
  validEvent(example('event-answer-mixup'));
  const e = example('event-answer-mixup');
  assert.equal(e.detail.mixUpId, 's2-mix1');
  for (const bad of [7, '', ['s2-mix1']]) { const x = event('answer'); x.detail.mixUpId = bad; invalidEvent(x); }
  const nc = event('answer'); nc.detail.newCase = 'yes'; invalidEvent(nc);
  const nc2 = event('answer'); nc2.detail.newCase = false; validEvent(nc2);
  const props = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventAnswer.properties.detail.properties;
  assert.match(props.mixUpId.description, /Deployment order/);
  assert.match(props.mixUpId.description, /does not read it yet/);
  invalidEvent(invalidExample('answer-mixup-id-not-string'));
  // a correction may replace an answer's mix-up id
  const c = example('event-correction-replacement'); c.detail.replacement = { targetKind: 'answer', detail: { mixUpId: 's2-mix1' } }; validEvent(c);
});

test('2.22.0 events: activity-done is the parent actor only, ids only, idempotent by eventId', () => {
  const e = example('event-activity-done');
  assert.equal(e.kind, 'activity-done');
  validEvent(e);
  const noLanguages = example('event-activity-done'); delete noLanguages.detail.languages; validEvent(noLanguages);
  // the student actor, and a free-text or photo field, are rejected
  invalidEvent(invalidExample('activity-done-student-actor'));
  invalidEvent(invalidExample('activity-done-extra-fields'));
  invalidEvent(invalidExample('activity-done-no-round'));
  const student = example('event-activity-done'); student.actor = 'student'; invalidEvent(student);
  const teacher = example('event-activity-done'); teacher.actor = 'teacher'; invalidEvent(teacher);
  for (const field of ['activityId']) { const x = example('event-activity-done'); delete x.detail[field]; invalidEvent(x); }
  const noSection = example('event-activity-done'); delete noSection.sectionId; invalidEvent(noSection);
  for (const extra of ['photo', 'text', 'note', 'doneOn']) { const x = example('event-activity-done'); x.detail[extra] = 'x'; invalidEvent(x); }
  const badLang = example('event-activity-done'); badLang.detail.languages = ['fr']; invalidEvent(badLang);
  const dup = example('event-activity-done'); dup.detail.languages = ['kn', 'kn']; invalidEvent(dup);
  const emptyLang = example('event-activity-done'); emptyLang.detail.languages = []; invalidEvent(emptyLang);
  const wrongDetail = example('event-activity-done'); wrongDetail.detail = event('review-done').detail; invalidEvent(wrongDetail);
  const description = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventActivityDone.description;
  assert.match(description, /PARENT actor only/);
  assert.match(description, /idempotent by `eventId`/);
  assert.match(description, /Deployment order/);
  assert.match(description, /rejects this kind/);
  // intake accepts it inside a batch
  valid('progress-api', 'EventIntakeRequest', { events: [event('read'), example('event-activity-done')] });
  // a correction may replace an activity-done's languages
  const c = example('event-correction-replacement'); c.detail.replacement = { targetKind: 'activity-done', detail: { languages: ['en'] } }; validEvent(c);
});

test('events: sectionIndex is an integer of at least 1 on read and listen only', () => {
  validEvent(example('event-read-section-index'));
  validEvent(example('event-listen-section-index'));
  for (const bad of [0, -1, 1.5, '2']) {
    const r = event('read'); r.detail.sectionIndex = bad; invalidEvent(r);
    const l = event('listen'); l.detail.sectionIndex = bad; invalidEvent(l);
  }
  invalidEvent(invalidExample('read-section-index-zero'));
  const answer = event('answer'); answer.detail.sectionIndex = 1; invalidEvent(answer);
});

test('events: round-complete sectionsTotal and practiceTotal are integers of at least 0', () => {
  validEvent(example('event-round-complete-totals'));
  for (const f of ['sectionsTotal', 'practiceTotal']) {
    for (const bad of [-1, 2.5, '3']) { const e = event('round-complete'); e.detail[f] = bad; invalidEvent(e); }
    const zero = event('round-complete'); zero.detail[f] = 0; validEvent(zero);
  }
  invalidEvent(invalidExample('round-complete-negative-total'));
  const description = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventRoundComplete.description;
  assert.match(description, /student actor only/);
  const total = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventRoundComplete.properties.detail.properties;
  assert.match(total.sectionsTotal.description, /Total number of sections in the chapter/);
  assert.match(total.practiceTotal.description, /Total number of practice questions in the chapter/);
  assert.match(total.practiceTotal.description, /Deployment order/);
});

test('events: correction replacement allows only the target kind\'s detail fields', () => {
  validEvent(example('event-correction-replacement'));
  validEvent(event('correction'));
  const base = () => example('event-correction-replacement');
  const noKind = base(); delete noKind.detail.replacement.targetKind; invalidEvent(noKind);
  const correctionTarget = base(); correctionTarget.detail.replacement = { targetKind: 'correction', detail: {} }; invalidEvent(correctionTarget);
  const wrongField = base(); wrongField.detail.replacement.detail = { seconds: 3 }; invalidEvent(wrongField);
  invalidEvent(invalidExample('correction-replacement-field'));
  const wrongValue = base(); wrongValue.detail.replacement.detail.outcome = 'great'; invalidEvent(wrongValue);
  const extra = base(); extra.detail.replacement.name = 'x'; invalidEvent(extra);
  // a replacement is partial: no required field of the target kind is needed
  const partial = base(); partial.detail.replacement = { targetKind: 'answer', detail: { correct: true } }; validEvent(partial);
  const read = base(); read.detail.replacement = { targetKind: 'read', detail: { sectionIndex: 3 } }; validEvent(read);
  const description = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventCorrection.description;
  assert.match(description, /A student may not correct a read, listen, revisit, round-start or round-complete/);
  assert.match(description, /PLANNED, not applied by the service yet/);
  assert.match(description, /latest seq down/);
});

test('teach-back keyWordsInEnglish: the field is kept and the description follows the plan', () => {
  validEvent(example('event-teach-back-no-key-words'));
  const d = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventTeachBack.properties.detail.properties.keyWordsInEnglish;
  assert.equal(d.type, 'boolean');
  assert.match(d.description, /false: the child did NOT say the key English words/);
  assert.match(d.description, /Absent: unknown, counts as understood/);
});

test('progress reads: map, topic, home, my-learning and export reject wrong keys and states', () => {
  const map = example('map-response'); map.chapters[0].sections[0].step = 7; invalid('progress-reads', 'MapResponse', map, 'maximum');
  const state = invalidExample('map-response-state-not-string'); invalid('progress-reads', 'MapResponse', state, 'type');
  // keys are open strings: a state, kind or actor a newer server adds must not fail a strict client
  const newer = example('map-response'); newer.chapters[0].sections[0].stateKey = 'state.paused'; valid('progress-reads', 'MapResponse', newer);
  const newTopic = example('topic-response'); newTopic.stateKey = 'state.paused'; newTopic.evidence[0].kind = 'activity-done'; newTopic.evidence[0].actor = 'teacher'; valid('progress-reads', 'TopicResponse', newTopic);
  const newPlan = example('home-response'); newPlan.tonightPlan[0].kind = 'mock-exam'; valid('progress-reads', 'HomeResponse', newPlan);
  const emptyKey = example('map-response'); emptyKey.chapters[0].sections[0].stateKey = ''; invalid('progress-reads', 'MapResponse', emptyKey, 'minLength');
  const topic = example('topic-response'); delete topic.stretchRight; invalid('progress-reads', 'TopicResponse', topic, 'required', 'stretchRight');
  const cause = example('topic-response'); cause.cause = 'lazy'; invalid('progress-reads', 'TopicResponse', cause);
  const home = example('home-response'); home.tonightPlan[0].minutes = 0; invalid('progress-reads', 'HomeResponse', home, 'minimum');
  const mine = example('my-learning-response'); mine.chapters[0].sections[0].stateKey = 'learning.state.new'; valid('progress-reads', 'MyLearningResponse', mine);
  mine.chapters[0].sections[0].cause = 'gap'; invalid('progress-reads', 'MyLearningResponse', mine, 'additionalProperties');
  const child = example('my-learning-response'); child.chapters[0].rounds[0].teachBacksUnderstood = 1; invalid('progress-reads', 'MyLearningResponse', child, 'additionalProperties');
  const exp = example('export-response'); delete exp.summaries; invalid('progress-reads', 'ExportResponse', exp, 'required', 'summaries');
  const states = new Set(example('my-learning-response').chapters[0].sections.map((x) => x.stateKey));
  assert.equal(states.size, 5, 'my-learning example covers all five learning.state keys');
});

test('guardians: two-band alias, claim shapes and the age-band mapping helper', () => {
  assert.deepEqual(readJson(path.join(SCHEMA_DIR, 'guardian.schema.json')).definitions.GuardianAgeBand.enum, ['under13', '13to17']);
  invalid('guardian', 'StudentProfile', invalidExample('student-profile-guardian-band'), 'enum');
  invalid('guardian', 'ClaimStudentRequest', invalidExample('claim-student-both-ids'), 'oneOf');
  const neither = example('claim-student-request'); delete neither.studentId; invalid('guardian', 'ClaimStudentRequest', neither, 'oneOf');
  const fourBand = example('claim-student-request'); fourBand.ageBand = '8-10'; invalid('guardian', 'ClaimStudentRequest', fourBand, 'enum');
  assert.deepEqual(['5-7', '8-10', '11-13', '14-17'].map(dashboard.guardianAgeBandOf), ['under13', 'under13', 'under13', '13to17']);
  assert.equal(dashboard.guardianAgeBandOf('4-6'), undefined);
  assert.equal(dashboard.guardianAgeBandOf(undefined), undefined);
  valid('guardian', 'StudentProfile', example('student-profile'));
});

test('dashboard-errors: statuses of the two new codes', () => {
  const list = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json')).codes;
  assert.equal(list.find((c) => c.code === 'EXPORT_TOO_LARGE').httpStatus, 413);
  assert.equal(list.find((c) => c.code === 'INVALID_PARAMETER').httpStatus, 400);
});

test('2.23.0 back-compat: every 2.20.0, 2.21.0 and 2.22.0 example and event still validates (the 2.22 files are untouched)', () => {
  assert.equal(Object.keys(EXAMPLES).length, 18);
  assert.equal(Object.keys(EXAMPLES_2_21).length, 13);
  for (const [name, [file, def]] of Object.entries({ ...EXAMPLES, ...EXAMPLES_2_21 })) valid(file, def, example(name));
  for (const name of [...NEW_EVENT_EXAMPLES, ...NEW_EVENT_EXAMPLES_2_22]) validEvent(example(name));
  for (const kind of KINDS) validEvent(event(kind));
  // the 2.22 note shapes carry none of the new fields and are still valid
  const note = example('note');
  assert.equal('audience' in note || 'guardianVisible' in note, false);
  validEvent(event('note'));
  assert.equal('quoteOffset' in event('note').detail || 'redacted' in event('note').detail, false);
  // the 2.22 export carries sectionStates and roundSummaries and no derivedPending
  const exp = example('export-response');
  assert.ok(exp.sectionStates && exp.roundSummaries && !('derivedPending' in exp));
  // the 2.22 responses have no `ready`, which means ready
  for (const name of ['map-response', 'topic-response', 'home-response', 'my-learning-response']) assert.equal('ready' in example(name), false, name);
  // the 2.22 events a 2.22 client reads back from /changes still validate, new optional fields or not
  const changes = example('changes-response');
  changes.changes.push({ seq: 99, event: example('event-note-quote-offset') }, { seq: 100, event: example('event-note-redacted-create') });
  valid('progress-api', 'ChangesResponse', changes);
});

test('2.23.0 is purely additive: no 2.22 definition lost a property, gained a required one or changed a type', () => {
  const git = require('node:child_process');
  let base;
  try {
    base = git.execFileSync('git', ['show', 'bb9ed20:schemas/dashboard/progress-api.schema.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return; } // the 2.22.0 commit is not in a shallow clone: the example run above still covers it
  const old = JSON.parse(base).definitions;
  const now = readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions;
  for (const [name, def] of Object.entries(old)) {
    for (const key of Object.keys(def.properties || {})) assert.ok(now[name].properties[key], `${name}.${key} was removed`);
    assert.deepEqual((now[name].required || []).filter((k) => !(def.required || []).includes(k)), [], `${name} gained a required field`);
  }
});

test('2.23.0 events: note detail gains quoteOffset and a server-set readOnly redacted, nothing else', () => {
  validEvent(example('event-note-quote-offset'));
  assert.equal(example('event-note-quote-offset').detail.quoteOffset, 14);
  for (const bad of [-1, 1.5, '3', null]) { const x = event('note'); x.detail.quoteOffset = bad; invalidEvent(x); }
  const zero = event('note'); zero.detail.quoteOffset = 0; validEvent(zero);
  invalidEvent(invalidExample('note-quote-offset-negative'));
  // redacted is only ever `true` (const) and is documented as server-set
  validEvent(example('event-note-redacted-create'));
  validEvent(example('event-note-redacted-guardian-reply'));
  validEvent(example('event-note-parent-reply')); // AGB-1246: how a parent replies to a child's note
  assert.equal(example('event-note-parent-reply').actor, 'parent');
  invalidEvent(invalidExample('note-redacted-false'));
  const nonBool = event('note'); nonBool.detail.redacted = 'yes'; invalidEvent(nonBool);
  const props = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventNote.properties.detail.properties;
  assert.equal(props.redacted.readOnly, true);
  assert.equal(props.redacted.const, true);
  assert.match(props.redacted.description, /SET BY THE SERVER ONLY/);
  assert.match(props.redacted.description, /intake refuses it/);
  // no new actions and no new actors
  const note = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventNote;
  assert.deepEqual(note.properties.detail.properties.action.enum, ['create', 'edit', 'delete']);
  assert.deepEqual(note.properties.actor.enum, ['student', 'parent']);
  assert.deepEqual(Object.keys(props).sort(), ['action', 'categoryId', 'noteId', 'quote', 'quoteOffset', 'redacted', 'tag', 'text', 'version']); // categoryId: 2.29.0
  const share = event('note'); share.detail.action = 'share'; invalidEvent(share);
  const sys = event('note'); sys.actor = 'system'; invalidEvent(sys);
  // the create and edit requests take quoteOffset too
  const c = example('create-note-request'); c.quoteOffset = -2; invalid('progress-api', 'CreateNoteRequest', c, 'minimum');
  const ed = example('edit-note-request'); ed.quoteOffset = 'x'; invalid('progress-api', 'EditNoteRequest', ed, 'type');
});

test('2.23.0 note DTO: audience is a plain string (not an enum) and guardianVisible a boolean', () => {
  const props = readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions.Note.properties;
  assert.equal(props.audience.type, 'string');
  assert.equal('enum' in props.audience, false);
  assert.equal(props.guardianVisible.type, 'boolean');
  const future = example('note-guardian'); future.audience = 'circle-teachers'; valid('progress-api', 'Note', future);
  invalid('progress-api', 'Note', invalidExample('note-audience-not-string'), 'type');
  const gv = example('note-only-me'); gv.guardianVisible = 'no'; invalid('progress-api', 'Note', gv, 'type');
});

test('2.23.0 search: a POST body of 1 to 100 characters, no extra fields', () => {
  valid('progress-api', 'NoteSearchRequest', { q: 'x' });
  valid('progress-api', 'NoteSearchRequest', { q: 'x'.repeat(100), sectionId: 's2', cursor: 'c1', limit: 50 });
  invalid('progress-api', 'NoteSearchRequest', invalidExample('note-search-empty-q'), 'minLength');
  invalid('progress-api', 'NoteSearchRequest', invalidExample('note-search-q-too-long'), 'maxLength');
  invalid('progress-api', 'NoteSearchRequest', invalidExample('note-search-extra-field'), 'additionalProperties');
  invalid('progress-api', 'NoteSearchRequest', {}, 'required', 'q');
  invalid('progress-api', 'NoteSearchRequest', { q: 'a', limit: 0 }, 'minimum');
  const description = readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions.NoteSearchRequest.description;
  assert.match(description, /never reaches a URL/);
});

test('2.23.0 status, relation and versions', () => {
  assert.deepEqual(readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions.LearnerRelation.enum, ['none', 'self', 'guarded']);
  invalid('progress-api', 'LearnerStatusResponse', invalidExample('learner-status-unknown-relation'), 'enum');
  invalid('progress-api', 'LearnerStatusResponse', invalidExample('learner-status-missing-since'), 'required', 'guardianSince');
  const zero = example('learner-status-response-guarded'); zero.guardianSince = 0; valid('progress-api', 'LearnerStatusResponse', zero);
  const neg = example('learner-status-response-guarded'); neg.guardianSince = -1; invalid('progress-api', 'LearnerStatusResponse', neg, 'minimum');
  const empty = example('note-versions-response'); empty.versions = []; invalid('progress-api', 'NoteVersionsResponse', empty, 'minItems');
});

test('2.23.0 export: self shape lists deleted notes as id and time only; guardian export may be derivedPending', () => {
  const self = example('self-export-response');
  assert.ok(self.notes.some((n) => Object.keys(n).sort().join() === 'deletedAt,id'));
  invalid('progress-api', 'SelfExportResponse', invalidExample('self-export-deleted-note-with-text'));
  assert.equal(JSON.stringify(self).includes('guardianId'), false, 'no other person\'s id in the self export');
  const pending = example('export-response-derived-pending');
  assert.equal(pending.derivedPending, true);
  for (const omitted of ['sectionStates', 'roundSummaries', 'reviews', 'reviewSnoozes']) assert.equal(omitted in pending, false, omitted);
  for (const kept of ['summaries', 'positions', 'rounds']) assert.ok(kept in pending, kept);
  // summaries, positions and rounds stay required; the four derived sections are optional
  for (const kept of ['summaries', 'positions', 'rounds']) { const x = example('export-response-derived-pending'); delete x[kept]; invalid('progress-reads', 'ExportResponse', x, 'required', kept); }
  const full = example('export-response'); full.reviews = []; full.reviewSnoozes = []; full.derivedPending = false; valid('progress-reads', 'ExportResponse', full);
  const bad = example('export-response-derived-pending'); bad.derivedPending = 'yes'; invalid('progress-reads', 'ExportResponse', bad, 'type');
});

test('2.23.0 ready: false on map, topic, home, my-learning and reviews (optional boolean; absent means ready)', () => {
  for (const name of ['map-response-not-ready', 'my-learning-response-not-ready', 'home-response-not-ready']) assert.equal(example(name).ready, false, name);
  assert.equal(example('review-list-response-not-ready').ready, false);
  const topic = example('topic-response'); topic.ready = false; valid('progress-reads', 'TopicResponse', topic);
  topic.ready = true; valid('progress-reads', 'TopicResponse', topic);
  topic.ready = 'no'; invalid('progress-reads', 'TopicResponse', topic, 'type');
  const map = example('map-response-not-ready'); map.ready = 0; invalid('progress-reads', 'MapResponse', map, 'type');
});

test('2.23.0 own consent and step-up types', () => {
  invalid('guardian', 'LearnerRecordConsentRequest', { state: 'on' }, 'enum');
  invalid('guardian', 'LearnerRecordConsentRequest', {}, 'required', 'state');
  invalid('guardian', 'StepUpStartResponse', invalidExample('step-up-unknown-method'), 'enum');
  for (const method of ['password', 'totp', 'password+totp', 'email-code']) valid('guardian', 'StepUpStartResponse', { ...example('step-up-start-response'), method });
  invalid('guardian', 'StepUpCompleteRequest', { stepUpId: 'su_01', code: '12ab56' }, 'pattern');
  invalid('guardian', 'StepUpCompleteResponse', {}, 'required');
});

test('2.25.0 step-up: optional required proofs, valid and invalid shapes', () => {
  valid('guardian', 'StepUpStartResponse', example('step-up-start-response')); // the 2.23.0 shape: no `required`, infer from method
  assert.deepEqual(example('step-up-start-response-required-password-totp').required, ['password', 'totp']);
  assert.deepEqual(example('step-up-start-response-required-code-totp').required, ['code', 'totp']);
  assert.deepEqual(example('step-up-start-response-required-code').required, ['code']);
  invalid('guardian', 'StepUpStartResponse', invalidExample('step-up-required-empty'), 'minItems');
  invalid('guardian', 'StepUpStartResponse', invalidExample('step-up-required-unknown-value'), 'enum');
  invalid('guardian', 'StepUpStartResponse', invalidExample('step-up-required-duplicate'), 'uniqueItems');
  const bad = example('step-up-start-response'); bad.extra = 1; invalid('guardian', 'StepUpStartResponse', bad, 'additionalProperties');
});

test('2.25.0 back-compat: every 2.20.0 to 2.24.0 example and event validates unchanged', () => {
  for (const [name, [file, def]] of Object.entries({ ...EXAMPLES, ...EXAMPLES_2_21, ...EXAMPLES_2_23 })) valid(file, def, example(name));
  for (const name of [...NEW_EVENT_EXAMPLES, ...NEW_EVENT_EXAMPLES_2_22, ...NEW_EVENT_EXAMPLES_2_23]) validEvent(example(name));
  for (const kind of KINDS) validEvent(event(kind));
  assert.equal('required' in example('step-up-start-response'), false);
});

test('2.25.0 is purely additive against the 2.24.0 tag: guardian.schema.json differs only by StepUpStartResponse.required', () => {
  const git = require('node:child_process');
  let base;
  try {
    base = git.execFileSync('git', ['show', 'v2.24.0:schemas/dashboard/guardian.schema.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return; } // the 2.24.0 tag is not in a shallow clone: the example run above still covers it
  const old = JSON.parse(base);
  const now = readJson(path.join(SCHEMA_DIR, 'guardian.schema.json'));
  // 2.36.0 (AGB-1240) adds two definitions and one optional StudentProfile property; 2.37.0 (AGB-1244) adds six definitions; nothing else may be new.
  assert.deepEqual(Object.keys(now.definitions).filter((k) => !(k in old.definitions)), ['SetTeacherSharingRequest', 'TeacherAccessResponse', 'CreateFamilyCodeRequest', 'FamilyCodeResponse', 'JoinCircleRequest', 'RemoveFromCircleRequest', 'StudentCircle', 'StudentCirclesResponse'], 'no other new definition');
  for (const [name, def] of Object.entries(old.definitions)) {
    const cur = now.definitions[name];
    assert.ok(cur, `${name} was removed`);
    if (name === 'StepUpStartResponse') {
      const { required: added, ...rest } = cur.properties;
      assert.deepEqual(rest, def.properties, 'StepUpStartResponse existing properties changed');
      assert.ok(added, 'required property is present');
      assert.deepEqual(cur.required, def.required, 'the required list is unchanged');
      assert.equal(cur.additionalProperties, def.additionalProperties);
      assert.deepEqual({ ...cur, properties: 0, description: 0 }, { ...def, properties: 0, description: 0 });
    } else if (['CreateStudentProfileRequest', 'ParentGateVerifyResponse', 'ParentGateVerifyResult'].includes(name)) {
      continue; // 2.39.0 (AGB-1120), flagged minor: pinned precisely by the 2.39.0 allow-list test
    } else if (name === 'StudentProfile') {
      // 2.39.0 (AGB-1120): ageBand narrowed, ageGroup added, ageBandGuardian deprecated (flagged minor; see the 2.39.0 allow-list test)
      const { shareWithTeachers, ageBand, ageGroup, ageBandGuardian, ...rest } = cur.properties;
      const { ageBand: oldBand, ageBandGuardian: oldGuardian, ...oldRest } = def.properties;
      assert.ok(shareWithTeachers, 'the optional shareWithTeachers property is present');
      assert.deepEqual(rest, oldRest, 'StudentProfile existing properties changed');
      assert.deepEqual(cur.required, def.required, 'the required list is unchanged');
      assert.deepEqual({ ...cur, properties: 0, description: 0 }, { ...def, properties: 0, description: 0 });
    } else assert.deepEqual(cur, def, `${name} changed`);
  }
});

test('2.23.0 error codes: three per-event refusal codes, none removed', () => {
  const list = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json')).codes.map((c) => c.code);
  for (const c of ['EVENT_INVALID', 'EVENT_KIND_NOT_ALLOWED', 'LINK_ERASED', 'SCHEMA_UNSUPPORTED', 'CONSENT_NOT_ACTIVE', 'CURSOR_EXPIRED']) assert.ok(list.includes(c), c);
  assert.equal(new Set(list).size, list.length, 'duplicate code');
});

test('2.23.0 gap fixes: redacted correction, Note.quoteOffset, paged list, export notes, erase body', () => {
  // a redacted correction (server-set) has no reason; a 2.22 correction still needs one
  validEvent(example('event-correction-redacted'));
  invalidEvent(invalidExample('correction-no-reason'));
  invalidEvent(invalidExample('correction-redacted-false'));
  const corr = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventCorrection.properties.detail.properties.redacted;
  assert.equal(corr.readOnly, true); assert.equal(corr.const, true);
  // Note reads the pin offset back
  assert.equal(example('note-quote-offset').quoteOffset, 14);
  const bad = example('note-quote-offset'); bad.quoteOffset = -1; invalid('progress-api', 'Note', bad, 'minimum');
  // paging
  valid('progress-api', 'NoteListResponse', example("note-list-response-paged"));
  valid('progress-api', 'NoteListResponse', { notes: [] });
  invalid('progress-api', 'NoteListResponse', invalidExample('note-list-response-bad-cursor'), 'anyOf');
  invalid('progress-api', 'NoteListQuery', { limit: 51 }, 'maximum');
  invalid('progress-api', 'NoteListQuery', { q: 'frogs' }, 'additionalProperties');
  // guardian export: optional notes and noteReplies
  const exp = example('export-response-with-notes');
  assert.ok(exp.notes.length === 2 && exp.noteReplies.length === 1);
  const delWithText = example('export-response-with-notes'); delWithText.notes[1].text = 'x'; invalid('progress-reads', 'ExportResponse', delWithText);
  // erase body
  invalid('progress-api', 'LearnerEraseRequest', invalidExample('learner-erase-request-no-ticket'), 'required', 'ticket');
});

test('2.23.0 step-up error codes follow the registry conventions', () => {
  const list = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json')).codes;
  const want = { STEP_UP_REQUIRED: 401, STEP_UP_CODE_INVALID: 400, STEP_UP_LOCKED: 429, STEP_UP_SEND_LIMITED: 429, LINK_ERASED: 409, EVENT_KIND_NOT_ALLOWED: 400, SCHEMA_UNSUPPORTED: 400 };
  for (const [code, status] of Object.entries(want)) assert.equal(list.find((c) => c.code === code).httpStatus, status, code);
  // append-only: the ten 2.22 codes are still first and unchanged
  assert.deepEqual(list.slice(0, 10).map((c) => c.code), ['PIN_LOCKED', 'CONSENT_REQUIRED', 'STUDENT_SCOPE_ONLY', 'CONSENT_NOT_ACTIVE', 'NOT_GUARDIAN', 'EVENT_INVALID', 'BATCH_TOO_LARGE', 'CURSOR_EXPIRED', 'EXPORT_TOO_LARGE', 'INVALID_PARAMETER']);
});

test('2.23.0 has no Phase B (sharing) types', () => {
  // 2.40.0 (AGB-1318): teacher-note.schema.json is adult-authored teaching content, not learner-note sharing (D105), so its report shapes are not Phase B types.
  const names = schemaFiles.filter((f) => f !== 'teacher-note.schema.json').flatMap((f) => Object.keys(readJson(path.join(SCHEMA_DIR, f)).definitions));
  assert.deepEqual(names.filter((n) => /share|viewer|reply-?queue|report/i.test(n) && n !== 'NoteReply' && n !== 'NoteReplyRequest'), []);
  const note = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.EventNote;
  assert.equal(note.properties.actor.enum.includes('system'), false);
  assert.equal(JSON.stringify(note).includes('"sys-'), false);
});

test('versions: package.json, error-codes.json and api-response-schema.json agree', () => {
  const v = require('../package.json').version;
  assert.equal(readJson(path.join(ROOT, 'error-codes.json')).version, v);
  assert.equal(readJson(path.join(ROOT, 'api-response-schema.json')).version, v);
});

test('no schema or example assumes an OS, a drive letter, a backslash path or an absolute path', () => {
  const files = [
    ...schemaFiles.map((f) => path.join(SCHEMA_DIR, f)),
    path.join(SCHEMA_DIR, 'dashboard-errors.json'),
    ...jsonFiles(EXAMPLE_DIR).map((f) => path.join(EXAMPLE_DIR, f)),
    ...jsonFiles(INVALID_DIR).map((f) => path.join(INVALID_DIR, f)),
  ];
  const problems = [];
  const collect = (value, file, keyPath) => {
    if (typeof value === 'string') {
      if (keyPath.endsWith('.pattern')) return;
      if (/(^|[^A-Za-z0-9])[A-Za-z]:[\\/]/.test(value)) problems.push(`${file}${keyPath}: drive letter in "${value}"`);
      if (value.includes('\\')) problems.push(`${file}${keyPath}: backslash in "${value}"`);
      if (/^\/(Users|home|var|tmp|etc|Volumes)\b/.test(value) || /^~\//.test(value)) problems.push(`${file}${keyPath}: absolute path "${value}"`);
    } else if (Array.isArray(value)) value.forEach((v, i) => collect(v, file, `${keyPath}[${i}]`));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => collect(v, file, `${keyPath}.${k}`));
  };
  for (const file of files) collect(readJson(file), path.basename(file), '');
  assert.deepEqual(problems, []);
});

test('2.26.0 notes responses match what the server sends: new optional fields, valid and invalid', () => {
  const list = example('note-server-list-response');
  assert.equal(list.nextCursor, null);
  assert.equal(list.cursor, list.nextCursor, 'the server sends both with one value');
  const page = example('note-server-list-response-page');
  assert.equal(page.nextCursor, page.cursor);
  assert.ok(typeof page.nextCursor === 'string');
  for (const n of [...list.notes, ...page.notes, ...example('note-server-search-response').notes, example('note-server-note-edited')]) {
    assert.equal(n.edited, n.latestVersion > 1, 'edited is latestVersion above 1');
    assert.equal(n.statusKey, `notes.status.${n.status}`);
  }
  valid('progress-api', 'NoteListResponse', { notes: [], nextCursor: 'abc' });
  valid('progress-api', 'NoteSearchResponse', { notes: [], nextCursor: null, studentId: 'usr_1' });
  invalid('progress-api', 'Note', invalidExample('note-server-status-unknown'), 'enum');
  invalid('progress-api', 'Note', invalidExample('note-server-tag-key-bad'), 'pattern');
  invalid('progress-api', 'Note', invalidExample('note-server-edited-not-boolean'), 'type');
  invalid('progress-api', 'NoteListResponse', invalidExample('note-list-response-next-cursor-number'), 'anyOf');
  const extra = example('note-server-list-response'); extra.surprise = 1; invalid('progress-api', 'NoteListResponse', extra, 'additionalProperties');
  const defs = readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions;
  for (const name of ['NoteListResponse', 'NoteSearchResponse']) assert.doesNotMatch(defs[name].properties.cursor.description, /deprecated/i, `${name}.cursor stays documented, not deprecated`);
});

test('2.26.0 back-compat: every 2.20.0 to 2.25.0 example and event validates unchanged', () => {
  for (const [name, [file, def]] of Object.entries({ ...EXAMPLES, ...EXAMPLES_2_21, ...EXAMPLES_2_23, ...EXAMPLES_2_25 })) valid(file, def, example(name));
  for (const name of [...NEW_EVENT_EXAMPLES, ...NEW_EVENT_EXAMPLES_2_22, ...NEW_EVENT_EXAMPLES_2_23]) validEvent(example(name));
  for (const kind of KINDS) validEvent(event(kind));
});

test('2.26.0 is purely additive against the 2.25.0 tag: progress-api.schema.json gains only the listed optional properties', () => {
  const git = require('node:child_process');
  let base;
  try {
    base = git.execFileSync('git', ['show', 'v2.25.0:schemas/dashboard/progress-api.schema.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return; } // the 2.25.0 tag is not in a shallow clone: the example run above still covers it
  const old = JSON.parse(base);
  const now = without229(readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')), old);
  assert.deepEqual(Object.keys(now.definitions).filter((k) => !(k in old.definitions)), [], 'no new definition');
  const added = {
    Note: ['status', 'statusKey', 'tagKey', 'edited', 'updatedAt'],
    NoteListResponse: ['studentId', 'nextCursor'],
    NoteSearchResponse: ['studentId', 'nextCursor'],
    // 2.27.0 additions (AGB-1186), checked on their own against the 2.26.0 tag below
    NoteListQuery: ['createdFrom', 'createdTo'],
    NoteSearchRequest: ['createdFrom', 'createdTo'],
  };
  for (const [name, def] of Object.entries(old.definitions)) {
    const cur = now.definitions[name];
    assert.ok(cur, `${name} was removed`);
    if (!(name in added)) { assert.deepEqual(cur, def, `${name} changed`); continue; }
    const { properties: curProps, ...curRest } = cur;
    const { properties: oldProps, ...oldRest } = def;
    assert.deepEqual(curRest, oldRest, `${name}: required, additionalProperties and the rest are unchanged`);
    assert.deepEqual(Object.keys(curProps).filter((k) => !(k in oldProps)).sort(), [...added[name]].sort(), `${name}: only the listed properties are new`);
    for (const [prop, pdef] of Object.entries(oldProps)) {
      if (prop === 'cursor' && name !== 'Note') { assert.deepEqual({ ...curProps[prop], description: 0 }, { ...pdef, description: 0 }, `${name}.cursor changed beyond its description`); continue; }
      assert.deepEqual(curProps[prop], pdef, `${name}.${prop} changed`);
    }
    for (const prop of added[name]) assert.equal((cur.required || []).includes(prop), false, `${name}.${prop} must stay optional`);
  }
});

test('2.27.0 created-date range: valid shapes, invalid dates and unknown fields refused', () => {
  const q = example('note-list-query-created-range');
  assert.equal(q.createdFrom, '2026-11-01');
  valid('progress-api', 'NoteListQuery', { createdFrom: '2026-11-01' });
  valid('progress-api', 'NoteListQuery', { createdTo: '2026-11-28' });
  valid('progress-api', 'NoteSearchRequest', { q: 'x', createdFrom: '2026-11-28', createdTo: '2026-11-28' });
  invalid('progress-api', 'NoteListQuery', { createdFrom: '28-11-2026' }, 'pattern');
  invalid('progress-api', 'NoteListQuery', { createdTo: '2026-11-28T10:00:00Z' }, 'pattern');
  invalid('progress-api', 'NoteSearchRequest', { q: 'x', createdFrom: 20261128 }, 'type');
  invalid('progress-api', 'NoteSearchRequest', { q: 'x', createdAfter: '2026-11-01' }, 'additionalProperties');
  const defs = readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions;
  for (const name of ['NoteListQuery', 'NoteSearchRequest']) for (const f of ['createdFrom', 'createdTo']) assert.equal((defs[name].required || []).includes(f), false, `${name}.${f} stays optional`);
});

test('2.27.0 is purely additive against the 2.26.0 tag: only createdFrom and createdTo are new', () => {
  const git = require('node:child_process');
  let base;
  try {
    base = git.execFileSync('git', ['show', 'v2.26.0:schemas/dashboard/progress-api.schema.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return; } // the 2.26.0 tag is not in a shallow clone: the example run above still covers it
  const old = JSON.parse(base);
  const now = without229(readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')), old);
  assert.deepEqual(Object.keys(now.definitions).filter((k) => !(k in old.definitions)), [], 'no new definition');
  for (const [name, def] of Object.entries(old.definitions)) {
    const cur = now.definitions[name];
    assert.ok(cur, `${name} was removed`);
    if (name !== 'NoteListQuery' && name !== 'NoteSearchRequest') { assert.deepEqual(cur, def, `${name} changed`); continue; }
    const { properties: curProps, ...curRest } = cur;
    const { properties: oldProps, ...oldRest } = def;
    assert.deepEqual(curRest, oldRest, `${name}: required, additionalProperties and the rest are unchanged`);
    assert.deepEqual(Object.keys(curProps).filter((k) => !(k in oldProps)).sort(), ['createdFrom', 'createdTo'], `${name}: only the two filters are new`);
    for (const [prop, pdef] of Object.entries(oldProps)) assert.deepEqual(curProps[prop], pdef, `${name}.${prop} changed`);
  }
});

test('2.29.0 events: note-category and saved-idea valid shapes, student actor only, server-set keys read-only', () => {
  validEvent(event('note-category'));
  for (const name of ['event-note-category-rename', 'event-note-category-delete', 'event-note-category-alias', 'event-note-category-redacted', 'event-saved-idea-remove']) validEvent(example(name));
  validEvent(event('saved-idea'));
  // note-category: closed action, id required, no lesson ids, name length in code points, client junk refused
  invalidEvent(invalidExample('note-category-bad-action'));
  const noId = event('note-category'); delete noId.detail.categoryId; invalidEvent(noId);
  const noAction = event('note-category'); delete noAction.detail.action; invalidEvent(noAction);
  const long = event('note-category'); long.detail.name = 'x'.repeat(101); invalidEvent(long);
  const max = event('note-category'); max.detail.name = 'x'.repeat(100); validEvent(max);
  const emptyName = event('note-category'); emptyName.detail.name = ''; invalidEvent(emptyName);
  const lesson = event('note-category'); lesson.knowledgeId = 'k-1'; invalidEvent(lesson);
  const extra = event('note-category'); extra.detail.color = 'red'; invalidEvent(extra);
  const parent = event('note-category'); parent.actor = 'parent'; invalidEvent(parent);
  const falsy = example('event-note-category-redacted'); falsy.detail.redacted = false; invalidEvent(falsy);
  const aliasFalse = example('event-note-category-alias'); aliasFalse.detail.aliasOf = ''; invalidEvent(aliasFalse);
  // saved-idea
  invalidEvent(invalidExample('saved-idea-no-idea-id'));
  invalidEvent(invalidExample('saved-idea-parent-actor'));
  const act = event('saved-idea'); act.detail.action = 'toggle'; invalidEvent(act);
  for (const bad of ['', 'has space', 'a/b', 'x'.repeat(65)]) { const e = event('saved-idea'); e.detail.ideaId = bad; invalidEvent(e); }
  for (const good of ['line-14', 'a.b:c_d', 'x'.repeat(64)]) { const e = event('saved-idea'); e.detail.ideaId = good; validEvent(e); }
  for (const field of ['knowledgeId', 'sectionId']) { const e = event('saved-idea'); delete e[field]; invalidEvent(e); }
  for (const field of ['text', 'who']) { const e = event('saved-idea'); delete e.detail[field]; invalidEvent(e); const z = event('saved-idea'); z.detail[field] = ''; invalidEvent(z); }
  const removeNoText = example('event-saved-idea-remove'); assert.equal('text' in removeNoText.detail, false); validEvent(removeNoText);
  const removeWithText = example('event-saved-idea-remove'); removeWithText.detail.text = 'x'; validEvent(removeWithText);
  const text = event('saved-idea'); text.detail.text = 'x'.repeat(601); invalidEvent(text);
  text.detail.text = 'x'.repeat(600); validEvent(text);
  const who = event('saved-idea'); who.detail.who = 'x'.repeat(61); invalidEvent(who);
  const extraIdea = event('saved-idea'); extraIdea.detail.note = 'x'; invalidEvent(extraIdea);
  const redFalse = event('saved-idea'); redFalse.detail.redacted = false; invalidEvent(redFalse);
  const redTrue = event('saved-idea'); redTrue.detail.redacted = true; validEvent(redTrue);
  const wrongDetail = event('saved-idea'); wrongDetail.detail = event('note-category').detail; invalidEvent(wrongDetail);
  const defs = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions;
  for (const [name, key] of [['EventNoteCategory', 'redacted'], ['EventSavedIdea', 'redacted'], ['EventNoteCategory', 'aliasOf']]) {
    const prop = defs[name].properties.detail.properties[key];
    assert.equal(prop.readOnly, true, `${name}.${key}`);
    assert.match(prop.description, /SET BY THE SERVER ONLY/);
    assert.match(prop.description, /intake refuses it/);
  }
  for (const [label, text] of [['ChangeEntry', progressApiDefs().ChangeEntry.description], ['Note', progressApiDefs().Note.description], ['NoteListResponse', progressApiDefs().NoteListResponse.description], ['ExportResponse', readJson(path.join(SCHEMA_DIR, 'progress-reads.schema.json')).definitions.ExportResponse.description]]) {
    assert.match(text, /guardian NEVER receives a `note-category` or `saved-idea` event/, label);
    assert.match(text, /NEVER receives `categoryId`/, label);
  }
  assert.deepEqual(defs.EventNoteCategory.properties.actor, { type: 'string', const: 'student' });
  assert.deepEqual(defs.EventSavedIdea.properties.actor, { type: 'string', const: 'student' });
});

test('2.29.0 note events: optional categoryId (string or null), tag stays the closed five', () => {
  validEvent(example('event-note-categoryid'));
  const cleared = example('event-note-categoryid-clear');
  assert.equal(cleared.detail.categoryId, null);
  validEvent(cleared);
  validEvent(event('note')); // 2.28 note without categoryId
  for (const bad of ['', 7, true, {}, 'x'.repeat(129)]) { const e = example('event-note-categoryid'); e.detail.categoryId = bad; invalidEvent(e); }
  const custom = example('event-note-categoryid'); custom.detail.tag = 'c:cat_01'; invalidEvent(custom);
});

test('2.29.0 progress-api: Note labels, category list, saved ideas, status capabilities, self export', () => {
  const learnerNote = example('note-category-ids');
  assert.equal(learnerNote.tag, 'Rough note');
  const guardianNote = example('note-guardian-category-label');
  assert.equal('categoryId' in guardianNote, false, 'a guardian note never carries the id');
  for (const bad of [{ categoryLabel: '' }, { categoryLabel: 5 }, { categoryLabel: 'x'.repeat(101) }, { categoryId: '' }]) invalid('progress-api', 'Note', { ...learnerNote, ...bad });
  valid('progress-api', 'Note', example('note')); // a 2.28 note
  const list = example('note-category-list-response');
  assert.ok(list.categories.length <= 10);
  invalid('progress-api', 'NoteCategoryListResponse', { categories: Array.from({ length: 11 }, (_, i) => ({ id: `c${i}`, name: 'n', createdAt: '2026-11-29T09:30:00+05:30', noteCount: 0 })) }, 'maxItems');
  invalid('progress-api', 'NoteCategoryListResponse', { categories: [{ id: 'c', name: 'n', createdAt: '2026-11-29T09:30:00+05:30' }] }, 'required');
  invalid('progress-api', 'NoteCategoryListResponse', { categories: [{ id: 'c', name: 'n', createdAt: '2026-11-29T09:30:00+05:30', noteCount: -1 }] }, 'minimum');
  invalid('progress-api', 'NoteCategoryItem', { ...list.categories[0], colour: 'red' }, 'additionalProperties');
  valid('progress-api', 'SavedIdeasQuery', {});
  for (const bad of [{ limit: 0 }, { limit: 51 }, { limit: '5' }, { page: 2 }]) invalid('progress-api', 'SavedIdeasQuery', bad);
  const ideas = example('saved-ideas-response');
  valid('progress-api', 'SavedIdeasResponse', { items: [] });
  invalid('progress-api', 'SavedIdeasResponse', { items: Array.from({ length: 51 }, () => ideas.items[0]) }, 'maxItems');
  const noText = structuredClone(ideas); delete noText.items[0].text; invalid('progress-api', 'SavedIdeasResponse', noText, 'required');
  const idea = structuredClone(ideas); idea.items[0].extra = 1; invalid('progress-api', 'SavedIdeasResponse', idea, 'additionalProperties');
  valid('progress-api', 'LearnerStatusResponse', example('learner-status-response')); // capabilities stay optional
  valid('progress-api', 'LearnerStatusResponse', { ...example('learner-status-response'), capabilities: [] });
  valid('progress-api', 'LearnerStatusResponse', { ...example('learner-status-response'), capabilities: ['note-categories', 'future-thing'] }); // unknown strings tolerated
  invalid('progress-api', 'LearnerStatusResponse', { ...example('learner-status-response'), capabilities: ['a', 'a'] }, 'uniqueItems');
  invalid('progress-api', 'LearnerStatusResponse', { ...example('learner-status-response'), capabilities: 'note-categories' }, 'type');
  valid('progress-api', 'NoteListQuery', { categoryId: 'cat_01', tag: 'Rough note' });
  invalid('progress-api', 'NoteListQuery', { categoryId: '' });
  valid('progress-api', 'SelfExportResponse', example('self-export-response')); // 2.23 export
  const exp = example('self-export-response-extras');
  const noName = structuredClone(exp); delete noName.noteCategories[0].name; invalid('progress-api', 'SelfExportResponse', noName, 'required');
  const noIdea = structuredClone(exp); delete noIdea.savedIdeas[0].savedAt; invalid('progress-api', 'SelfExportResponse', noIdea, 'required');
  // nothing in the new shapes is required on an old shape
  const defs = readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json')).definitions;
  for (const [name, props] of Object.entries(ADDED_2_29)) for (const prop of props) assert.equal((defs[name].required || []).includes(prop), false, `${name}.${prop} stays optional`);
  assert.match(defs.EventResult.description, /CATEGORY_LIMIT/);
});

test('2.29.0 error codes: three permanent per-event codes appended, none removed', () => {
  const list = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json')).codes;
  for (const code of ['CATEGORY_LIMIT', 'CATEGORY_NAME_TAKEN', 'SAVED_IDEAS_LIMIT']) {
    const c = list.find((x) => x.code === code);
    assert.ok(c, code);
    assert.equal(c.httpStatus, 409, code);
    assert.ok(c.description.length > 20, code);
  }
  assert.deepEqual(list.slice(17, 20).map((c) => c.code), ['CATEGORY_LIMIT', 'CATEGORY_NAME_TAKEN', 'SAVED_IDEAS_LIMIT']); // 2.38.0 appends two more after these
  assert.equal(new Set(list.map((c) => c.code)).size, list.length, 'duplicate code');
});

test('2.29.0 back-compat: every 2.20.0 to 2.28.0 example and event validates unchanged', () => {
  for (const [name, [file, def]] of Object.entries({ ...EXAMPLES, ...EXAMPLES_2_21, ...EXAMPLES_2_23, ...EXAMPLES_2_25, ...EXAMPLES_2_26, ...EXAMPLES_2_27 })) valid(file, def, example(name));
  for (const name of [...NEW_EVENT_EXAMPLES, ...NEW_EVENT_EXAMPLES_2_22, ...NEW_EVENT_EXAMPLES_2_23]) validEvent(example(name));
  for (const kind of KINDS) validEvent(event(kind));
});

// 2.43.0 (AGB-1442): the only keys added to these schemas since the tags compared below. Removing exactly these from a
// current schema must give the old one back, so the comparisons still prove nothing else changed.
const UNIT_KEYS_2_43 = ['numberCorrect', 'unitError', 'assistance', 'unitSlips', 'unitHelpFrom'];
function stripUnitKeys(node) {
  if (!node || typeof node !== 'object') return node;
  if (node.properties) for (const k of UNIT_KEYS_2_43) delete node.properties[k];
  Object.values(node).forEach(stripUnitKeys);
  return node;
}

test('2.29.0 is purely additive against the 2.28.0 tag (learning-event, progress-api, progress-reads, errors)', () => {
  const git = require('node:child_process');
  const show = (file) => {
    try { return JSON.parse(git.execFileSync('git', ['show', `v2.28.0:${file}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return null; }
  };
  const oldEvent = show('schemas/dashboard/learning-event.schema.json');
  if (!oldEvent) { assert.ok(!process.env.CI, 'v2.28.0 tag missing in CI: checkout with fetch-depth 0 or fetch tags'); console.log('       (v2.28.0 tag not present: fetch tags to run the tag comparison)'); return; }
  const oldApi = show('schemas/dashboard/progress-api.schema.json');
  const oldReads = show('schemas/dashboard/progress-reads.schema.json');
  const oldErrors = show('schemas/dashboard/dashboard-errors.json');
  const nowEvent = stripUnitKeys(readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')));
  const nowApi = readJson(path.join(SCHEMA_DIR, 'progress-api.schema.json'));
  if (oldApi) { delete nowApi.definitions.NoteReplyRequest.deprecated; nowApi.definitions.NoteReplyRequest.description = oldApi.definitions.NoteReplyRequest.description; } // AGB-1246: documentation only
  const nowReads = stripUnitKeys(readJson(path.join(SCHEMA_DIR, 'progress-reads.schema.json')));
  const nowErrors = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json'));
  // generic: only these definitions may differ, only by these properties; required lists never change
  const compare = (label, old, now, newDefs, changed) => {
    assert.deepEqual(Object.keys(now.definitions).filter((k) => !(k in old.definitions)).sort(), [...newDefs].sort(), `${label}: new definitions`);
    for (const [name, def] of Object.entries(old.definitions)) {
      const cur = now.definitions[name];
      assert.ok(cur, `${label}: ${name} was removed`);
      if (!(name in changed)) { assert.deepEqual(cur, def, `${label}: ${name} changed`); continue; }
      const { properties: curProps, description: curDesc, ...curRest } = cur;
      const { properties: oldProps, description: oldDesc, ...oldRest } = def;
      assert.deepEqual(curRest, oldRest, `${label}: ${name}: required, additionalProperties and the rest are unchanged`);
      assert.ok((curDesc || '').startsWith(oldDesc || ''), `${label}: ${name}: the description only grows`);
      assert.deepEqual(Object.keys(curProps).filter((k) => !(k in oldProps)).sort(), [...changed[name]].sort(), `${label}: ${name}: only the listed properties are new`);
      for (const [prop, pdef] of Object.entries(oldProps)) assert.deepEqual(curProps[prop], pdef, `${label}: ${name}.${prop} changed`);
    }
  };
  compare('progress-api', oldApi, nowApi, NEW_DEFINITIONS_2_29, { ...ADDED_2_29, EventResult: [], ChangeEntry: [], NoteListResponse: [] });
  compare('progress-reads', oldReads, nowReads, [], { ExportResponse: [] }); // unchanged: the guardian export reuses Note, so categoryLabel arrives through it
  // learning-event: EventKind and LearningEvent grow; EventNote.detail grows by categoryId only
  assert.deepEqual(nowEvent.definitions.EventKind.enum.slice(0, 17), oldEvent.definitions.EventKind.enum);
  assert.deepEqual(nowEvent.definitions.EventKind.enum.slice(17), ['note-category', 'saved-idea']);
  assert.deepEqual(nowEvent.definitions.LearningEvent.oneOf.filter((b) => !oldEvent.definitions.LearningEvent.oneOf.some((o) => o.$ref === b.$ref)).map((b) => b.$ref), ['#/definitions/EventNoteCategory', '#/definitions/EventSavedIdea']);
  assert.equal(nowEvent.definitions.LearningEvent.oneOf.length, 19);
  const oldNote = oldEvent.definitions.EventNote;
  const nowNote = structuredClone(nowEvent.definitions.EventNote);
  delete nowNote.properties.detail.properties.categoryId;
  nowNote.description = oldNote.description;
  assert.deepEqual(nowNote, oldNote, 'EventNote changed beyond detail.categoryId');
  assert.equal(nowEvent.definitions.EventNote.properties.detail.required.includes('categoryId'), false);
  for (const [name, def] of Object.entries(oldEvent.definitions)) {
    if (['EventKind', 'EventNote', 'LearningEvent'].includes(name)) continue;
    assert.deepEqual(nowEvent.definitions[name], def, `learning-event: ${name} changed`);
  }
  assert.deepEqual(Object.keys(nowEvent.definitions).filter((k) => !(k in oldEvent.definitions)).sort(), ['EventNoteCategory', 'EventSavedIdea']);
  // errors: the old list is an unchanged prefix
  assert.deepEqual(nowErrors.codes.slice(0, oldErrors.codes.length), oldErrors.codes);
  assert.ok(nowErrors.codes.length >= oldErrors.codes.length + 3, 'later releases only append');
});

test('2.29.0 the README, CHANGELOG and docs name the new version', () => {
  const v = require('../package.json').version;
  // 2.30.0 (AGB-1195): a later release moves the package version on; the 2.29.0 entry stays in the CHANGELOG and the docs name the CURRENT version.
  const [maj, min] = v.split('.').map(Number);
  assert.ok(maj === 2 && min >= 29, v);
  assert.match(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8'), /^## \[2\.29\.0\]/m);
  for (const f of ['docs/CODEBASE_MAP.md', 'docs/ARCHITECTURE.md']) assert.ok(fs.readFileSync(path.join(ROOT, f), 'utf8').includes(`version ${v}`), f);
});

test('2.36.0 (AGB-1240): teacher sharing is a boolean on the profile, set with the PIN, answered as allowed true or false', () => {
  assert.equal(example('student-profile').shareWithTeachers, undefined); // older senders stay valid
  assert.equal(example('student-profile-share-with-teachers').shareWithTeachers, true);
  const bad = example('student-profile-share-with-teachers'); bad.shareWithTeachers = 'yes';
  invalid('guardian', 'StudentProfile', bad, 'type');
  valid('guardian', 'SetTeacherSharingRequest', { shareWithTeachers: false, pin: '123456' });
  invalid('guardian', 'SetTeacherSharingRequest', { shareWithTeachers: true }, 'required', 'pin');
  invalid('guardian', 'SetTeacherSharingRequest', { pin: '4821' }, 'required', 'shareWithTeachers');
  invalid('guardian', 'SetTeacherSharingRequest', { shareWithTeachers: true, pin: '12' }, 'pattern');
  invalid('guardian', 'SetTeacherSharingRequest', { shareWithTeachers: 1, pin: '4821' }, 'type');
  valid('guardian', 'TeacherAccessResponse', { allowed: true });
  invalid('guardian', 'TeacherAccessResponse', {}, 'required', 'allowed');
  invalid('guardian', 'TeacherAccessResponse', { allowed: false, reason: 'no circle' }, 'additionalProperties');
});

test('2.37.0 (AGB-1244): family code, join and remove requests are strict, and the code alphabet has no look-alikes', () => {
  valid('guardian', 'CreateFamilyCodeRequest', {});
  valid('guardian', 'CreateFamilyCodeRequest', { maxUses: 200, expiresInDays: 30 });
  invalid('guardian', 'CreateFamilyCodeRequest', { maxUses: 0 }, 'minimum');
  invalid('guardian', 'CreateFamilyCodeRequest', { maxUses: 201 }, 'maximum');
  invalid('guardian', 'CreateFamilyCodeRequest', { expiresInDays: 31 }, 'maximum');
  invalid('guardian', 'CreateFamilyCodeRequest', { circleId: 'x' }, 'additionalProperties');
  invalid('guardian', 'FamilyCodeResponse', { ...example('family-code-response'), code: 'K7M2Q9XI' }, 'pattern');
  invalid('guardian', 'FamilyCodeResponse', { ...example('family-code-response'), code: 'K7M2Q9X' }, 'pattern');
  invalid('guardian', 'JoinCircleRequest', { code: 'K7M2Q9XA' }, 'required', 'pin');
  invalid('guardian', 'JoinCircleRequest', { pin: '4821' }, 'required', 'code');
  invalid('guardian', 'JoinCircleRequest', { code: 'K7M2Q9XA', pin: '12' }, 'pattern');
  invalid('guardian', 'JoinCircleRequest', { code: 'K7M2Q9XA', pin: '4821', studentId: 'x' }, 'additionalProperties');
  invalid('guardian', 'RemoveFromCircleRequest', {}, 'required', 'pin');
  invalid('guardian', 'RemoveFromCircleRequest', { pin: 'abcd' }, 'pattern');
  invalid('guardian', 'StudentCircle', { circleId: 'c', name: 'n' }, 'required', 'joinedAt');
  valid('guardian', 'StudentCirclesResponse', { circles: [] });
  invalid('guardian', 'StudentCirclesResponse', {}, 'required', 'circles');
});

// ---- 2.38.0 (AGB-1080): teacher class view -------------------------------------------------------------------
const CAUSES_2_38 = ['missing-foundation', 'misconception', 'gap', 'words-without-meaning', 'language-barrier', 'forgot'];
const BANDS_2_38 = ['not-started', 'working-on-it', 'secure'];
const CLASS_SCHEMA = () => readJson(path.join(SCHEMA_DIR, 'class-view.schema.json'));

test('2.38.0 (AGB-1080): the class view is a CLOSED schema: every object has additionalProperties false and the key allow-list is pinned', () => {
  const defs = CLASS_SCHEMA().definitions;
  const objects = [];
  const walk = (node, where) => {
    if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${where}[${i}]`));
    if (!node || typeof node !== 'object') return;
    if (node.type === 'object') { objects.push(where); assert.equal(node.additionalProperties, false, `${where} must be closed`); }
    for (const [k, v] of Object.entries(node)) if (k !== 'properties' && k !== 'definitions') walk(v, `${where}.${k}`); else if (k === 'properties') for (const [pk, pv] of Object.entries(v)) walk(pv, `${where}.properties.${pk}`);
  };
  for (const [name, def] of Object.entries(defs)) walk(def, name);
  assert.ok(objects.length >= 12, 'objects were found');
  // a new key (a name, an id, a rank) is a decision for a new TA: this list must be edited on purpose
  const keys = Object.fromEntries(Object.entries(defs).filter(([, d]) => d.type === 'object').map(([n, d]) => [n, Object.keys(d.properties)]));
  assert.deepEqual(keys, {
    ClassBand: ['band', 'countFrom'],
    ClassCause: ['cause', 'countFrom'],
    ClassViewSection: ['sectionId', 'bands', 'needsHelpFrom', 'unitHelpFrom', 'causes'], // 2.43.0: unitHelpFrom
    ClassViewChapter: ['knowledgeId', 'sections'],
    ClassViewTopic: ['knowledgeId', 'sectionId', 'needsHelpFrom', 'unitHelpFrom', 'causes', 'classTipKey'],
    ClassViewReady: ['circleId', 'state', 'minGroup', 'childrenFrom', 'chapters', 'topics', 'rulesVersion', 'asOf'],
    ClassViewTooFew: ['circleId', 'state', 'minGroup', 'rulesVersion', 'asOf'],
    ClassSummaryRequest: ['profileIds', 'knowledgeIds', 'minGroup'],
    ClassSummaryReady: ['state', 'childrenFrom', 'chapters', 'topics', 'rulesVersion'],
    ClassSummaryTooFew: ['state', 'rulesVersion'],
    CircleSharingItem: ['circleId', 'name', 'classSummary'],
    CircleSharingList: ['circles'],
    SetClassSummaryRequest: ['enabled', 'pin'],
    StopClassSummaryRequest: ['enabled', 'pin'],
    MyCircleClassView: ['available'],
  });
});

test('2.38.0 (AGB-1080): the six causes are WeakSpotCause minus rushed-or-peeked, in the fixed order; three fixed bands', () => {
  const defs = CLASS_SCHEMA().definitions;
  const weak = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions.WeakSpotCause.enum;
  assert.deepEqual(defs.ClassCauseName.enum, weak.filter((c) => c !== 'rushed-or-peeked'));
  assert.deepEqual(defs.ClassCauseName.enum, CAUSES_2_38);
  assert.deepEqual(defs.ClassBandName.enum, BANDS_2_38);
});

test('2.38.0 (AGB-1080): examples are valid; the layout is always three bands and six causes in order; every count is a multiple of 5', () => {
  const view = example('class-view-response');
  assert.equal(view.state, 'ready');
  for (const ch of view.chapters) for (const s of ch.sections) {
    assert.deepEqual(s.bands.map((b) => b.band), BANDS_2_38);
    assert.deepEqual(s.causes.map((c) => c.cause), CAUSES_2_38);
  }
  const counts = JSON.stringify(view).match(/"countFrom":\s*\d+|"needsHelpFrom":\s*\d+|"childrenFrom":\s*\d+/g).map((m) => Number(m.split(':')[1]));
  assert.ok(counts.length > 10 && counts.every((n) => n % 5 === 0));
  assert.equal(view.topics.length <= 10, true);
  valid('class-view', 'ClassViewResponse', example('class-view-response-not-enough-shared'));
  assert.equal('childrenFrom' in example('class-view-response-not-enough-shared'), false);
});

test('2.38.0 (AGB-1080): invalid class view documents are rejected, each for its intended keyword', () => {
  const V = (name, keyword, where) => invalid('class-view', 'ClassViewResponse', invalidExample(name), keyword, where);
  V('class-view-extra-key', 'additionalProperties', 'childIds');
  V('class-view-extra-key-top', 'additionalProperties', 'childList');
  V('class-view-extra-key-band', 'additionalProperties', 'childIds');
  V('class-view-extra-key-cause', 'additionalProperties', 'names');
  V('class-view-extra-key-topic', 'additionalProperties', 'profileId');
  V('class-view-two-bands', 'minItems');
  V('class-view-four-bands', 'maxItems');
  V('class-view-bands-out-of-order', 'const');
  V('class-view-causes-out-of-order', 'const');
  V('class-view-cause-peeked', 'enum');
  V('class-view-count-not-multiple-of-5', 'multipleOf');
  V('class-view-eleven-topics', 'maxItems');
  V('class-view-not-enough-with-numbers', 'additionalProperties', 'childrenFrom');
  V('class-view-not-enough-with-chapters', 'additionalProperties', 'chapters');
  V('class-view-not-enough-with-topics', 'additionalProperties', 'topics');
  V('class-view-as-of-seconds', 'pattern');
  V('class-view-as-of-fraction', 'pattern');
  invalid('class-view', 'ClassSummaryRequest', invalidExample('class-summary-request-201-ids'), 'maxItems');
  invalid('class-view', 'ClassSummaryRequest', invalidExample('class-summary-request-min-group-4'), 'minimum');
  // a count of 4 or 7 is never a rounded number; negative or oversize is refused
  for (const [n, kw] of [[1, 'multipleOf'], [4, 'multipleOf'], [7, 'multipleOf'], [-5, 'minimum'], [205, 'maximum']]) { const d = example('class-view-response'); d.chapters[0].sections[0].needsHelpFrom = n; invalid('class-view', 'ClassViewResponse', d, kw); }
  const low = example('class-view-response'); low.topics[0].needsHelpFrom = 0; invalid('class-view', 'ClassViewResponse', low, 'minimum');
  const un = example('class-view-response'); un.state = 'unavailable'; invalid('class-view', 'ClassViewResponse', un, 'const');
  const noChildren = example('class-view-response'); delete noChildren.childrenFrom; invalid('class-view', 'ClassViewResponse', noChildren, 'required', 'childrenFrom');
  const topic = example('class-view-response'); topic.topics[0].classTipKey = 'Revisit the card'; invalid('class-view', 'ClassViewResponse', topic, 'pattern');
  // free-text fields are bounded
  const longId = example('class-view-response'); longId.circleId = 'a'.repeat(129); invalid('class-view', 'ClassViewResponse', longId, 'maxLength');
  const badId = example('class-view-response'); badId.chapters[0].knowledgeId = 'bad id/../x'; invalid('class-view', 'ClassViewResponse', badId, 'pattern');
  const badRules = example('class-view-response'); badRules.rulesVersion = 'Understanding V1'; invalid('class-view', 'ClassViewResponse', badRules, 'pattern');
  const manySections = example('class-view-response'); manySections.chapters[0].sections = Array.from({ length: 101 }, () => structuredClone(example('class-view-response').chapters[0].sections[0])); invalid('class-view', 'ClassViewResponse', manySections, 'maxItems');
  const longName = example('circle-sharing-list'); longName.circles[0].name = 'n'.repeat(201); invalid('class-view', 'CircleSharingList', longName, 'maxLength');
  // topics list: each (knowledgeId, sectionId) once (draft-07 cannot say so; the examples keep to it)
  const pairs = example('class-view-response').topics.map((t) => `${t.knowledgeId}/${t.sectionId}`);
  assert.equal(new Set(pairs).size, pairs.length);
});

test('2.38.0 (AGB-1080): internal class-summary request and answer are strict', () => {
  invalid('class-view', 'ClassSummaryRequest', { ...example('class-summary-request'), minGroup: 4 }, 'minimum'); // the floor is 5 (D6)
  valid('class-view', 'ClassSummaryRequest', { ...example('class-summary-request'), minGroup: 5 });
  invalid('class-view', 'ClassSummaryRequest', { ...example('class-summary-request'), profileIds: [] }, 'minItems');
  invalid('class-view', 'ClassSummaryRequest', { ...example('class-summary-request'), knowledgeIds: [] }, 'minItems');
  invalid('class-view', 'ClassSummaryRequest', { ...example('class-summary-request'), circleId: 'x' }, 'additionalProperties');
  invalid('class-view', 'ClassSummaryRequest', { ...example('class-summary-request'), profileIds: ['a', 'a'] }, 'uniqueItems');
  valid('class-view', 'ClassSummaryRequest', { ...example('class-summary-request'), profileIds: Array.from({ length: 200 }, (_, i) => `p${i}`) });
  invalid('class-view', 'ClassSummaryResponse', { ...example('class-summary-response-not-enough-shared'), childrenFrom: 5 });
  invalid('class-view', 'ClassSummaryResponse', { ...example('class-summary-response'), profileIds: ['p1'] });
});

test('2.38.0 (AGB-1080): per-Circle consent shapes need the PIN and refuse extras', () => {
  valid('class-view', 'SetClassSummaryRequest', { enabled: false, pin: '123456' });
  invalid('class-view', 'SetClassSummaryRequest', { enabled: true }, 'required', 'pin');
  invalid('class-view', 'SetClassSummaryRequest', { pin: '4821' }, 'required', 'enabled');
  invalid('class-view', 'SetClassSummaryRequest', { enabled: true, pin: '12' }, 'pattern');
  invalid('class-view', 'SetClassSummaryRequest', { enabled: true, pin: '4821', circleId: 'c' }, 'additionalProperties');
  invalid('class-view', 'StopClassSummaryRequest', { enabled: true, pin: '4821' }, 'const');
  invalid('class-view', 'StopClassSummaryRequest', { enabled: false }, 'required', 'pin');
  invalid('class-view', 'CircleSharingList', {}, 'required', 'circles');
  invalid('class-view', 'CircleSharingItem', { circleId: 'c', name: 'n' }, 'required', 'classSummary');
  invalid('class-view', 'CircleSharingItem', { circleId: 'c', name: 'n', classSummary: true, studentId: 's' }, 'additionalProperties');
  invalid('class-view', 'MyCircleClassView', { available: 'yes' }, 'type');
});

test('2.38.0 (AGB-1080) error codes: CLASS_VIEW_UNAVAILABLE 503 and CLASS_TOO_LARGE 409, appended, none removed', () => {
  const list = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json')).codes;
  assert.equal(list.find((c) => c.code === 'CLASS_VIEW_UNAVAILABLE').httpStatus, 503);
  assert.equal(list.find((c) => c.code === 'CLASS_TOO_LARGE').httpStatus, 409);
  const at = list.findIndex((c) => c.code === 'CLASS_VIEW_UNAVAILABLE');
  assert.deepEqual(list.slice(at, at + 2).map((c) => c.code), ['CLASS_VIEW_UNAVAILABLE', 'CLASS_TOO_LARGE']);
  assert.equal(list.some((c) => /^CLASS_VIEW_(NOT_FOUND|FORBIDDEN)/.test(c.code)), false, 'every access refusal is a plain 404 with no code');
});

// 2.41.0 (AGB-1442): remove exactly what number entry added to knowledge-api.schema.json, so the comparison with the 2.37.0 tag shows nothing else moved.
function stripNumberEntry(schema) {
  const d = schema.definitions;
  delete d.NumberAnswer;
  // 2.42.0 (AGB-1551): three new definitions, nothing existing changed.
  delete d.LearningStages;
  delete d.LearningRecallPrompt;
  delete d.LearningRewindConcept;
  delete d.Block.properties.numberAnswer;
  d.QaKind.enum = d.QaKind.enum.filter((k) => k !== 'number');
  d.QaKind.description = d.QaKind.description.replace(/ `number` \(2\.41\.0.*?in words\./, '');
  delete d.Block.else; // the number rule sits in `else` of the activity rule, so the generated `Block` stays an interface
}

test('2.38.0 is purely additive against the 2.37.0 tag: one new schema file, two appended error codes, every other schema and example byte-identical', () => {
  const git = require('node:child_process');
  const show = (file) => {
    try { return git.execFileSync('git', ['show', `v2.37.0:${file}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
  };
  const probe = show('schemas/dashboard/guardian.schema.json');
  if (probe === null) { assert.ok(!process.env.CI, 'v2.37.0 tag missing in CI: checkout with fetch-depth 0 or fetch tags'); console.log('       (v2.37.0 tag not present: fetch tags to run the tag comparison)'); return; }
  const oldFiles = git.execFileSync('git', ['ls-tree', '-r', '--name-only', 'v2.37.0', 'schemas/dashboard', 'examples/dashboard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  // AGB-1120 (2.39.0, flagged minor) deliberately changed these files since 2.37.0; the 2.39.0 test below pins exactly how.
  const CONVERGED_2_39 = new Set(['schemas/dashboard/guardian.schema.json', 'examples/dashboard/student-profile.json', 'examples/dashboard/create-student-profile-request.json', 'examples/dashboard/student-profile-guardian-band.json', 'examples/dashboard/create-student-profile-request-guardian-band.json', 'examples/dashboard/student-profile-share-with-teachers.json', 'examples/dashboard/invalid/student-profile-guardian-band.json']);
  for (const f of oldFiles) {
    if (f === 'schemas/dashboard/dashboard-errors.json' || CONVERGED_2_39.has(f)) continue;
    if (/(learning-event|progress-reads)\.schema\.json$/.test(f)) {
      assert.deepEqual(stripUnitKeys(readJson(path.join(ROOT, f))), JSON.parse(show(f)), `${f} changed since 2.37.0`);
      continue;
    }
    assert.equal(fs.readFileSync(path.join(ROOT, f), 'utf8'), show(f), `${f} changed since 2.37.0`);
  }
  const nowSchemas = fs.readdirSync(SCHEMA_DIR).map((f) => `schemas/dashboard/${f}`);
  assert.deepEqual(nowSchemas.filter((f) => !oldFiles.includes(f)), ['schemas/dashboard/class-view.schema.json', 'schemas/dashboard/teacher-note.schema.json'], 'the only new schema files');
  const oldErrors = JSON.parse(show('schemas/dashboard/dashboard-errors.json'));
  const nowErrors = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json'));
  assert.deepEqual(nowErrors.codes.slice(0, oldErrors.codes.length), oldErrors.codes, 'the old codes are an unchanged prefix');
  assert.equal(nowErrors.codes.length, oldErrors.codes.length + 2 + 11); // 2.40.0 (AGB-1318) appends eleven TEACHER_NOTE_* codes
  assert.equal(nowErrors.version, oldErrors.version);
  // the registries at the package root differ only by the version
  for (const f of ['error-codes.json', 'api-response-schema.json', 'knowledge-api.schema.json']) {
    const old = JSON.parse(show(f)); const now = readJson(path.join(ROOT, f));
    if ('version' in old) { old.version = now.version; }
    if (f === 'knowledge-api.schema.json') stripNumberEntry(now); // 2.41.0 (AGB-1442): the only knowledge-api change since 2.37.0, proven additive here
    assert.deepEqual(now, old, `${f} changed beyond its version`);
  }
});

test('2.38.0 (AGB-1080): the CHANGELOG, README and docs name the new version', () => {
  const v = require('../package.json').version;
  assert.match(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8'), /^## \[2\.38\.0\]/m);
  assert.match(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'), /^2\.38\.0 \(additive, AGB-1080,/m);
  const [maj, min] = v.split('.').map(Number);
  assert.ok(maj === 2 && min >= 38, v);
});

// 2.39.0 (AGB-1120): guardian age band and PIN verify converge on what user-management ships.
const GUARDIAN_2_39 = () => readJson(path.join(SCHEMA_DIR, 'guardian.schema.json')).definitions;

test('2.39.0 (AGB-1120): profile shapes use the two bands in ageBand; the finer band is the reserved ageGroup', () => {
  const d = GUARDIAN_2_39();
  for (const name of ['StudentProfile', 'CreateStudentProfileRequest']) {
    assert.deepEqual(d[name].properties.ageBand, { $ref: '#/definitions/GuardianAgeBand' }, name);
    assert.deepEqual(d[name].properties.ageGroup.enum, ['5-7', '8-10', '11-13', '14-17'], name);
    assert.equal(d[name].properties.ageBandGuardian.deprecated, true, name);
  }
  assert.deepEqual(d.CreateStudentProfileRequest.required, ['name', 'ageBand', 'language', 'consent']);
  for (const band of ['under13', '13to17']) {
    const p = example('student-profile'); p.ageBand = band; valid('guardian', 'StudentProfile', p);
    const c = example('create-student-profile-request'); c.ageBand = band; valid('guardian', 'CreateStudentProfileRequest', c);
  }
  for (const bad of ['5-7', '8-10', '11-13', '14-17', 'under 13']) {
    const p = example('student-profile'); p.ageBand = bad; invalid('guardian', 'StudentProfile', p, 'enum');
    const c = example('create-student-profile-request'); c.ageBand = bad; invalid('guardian', 'CreateStudentProfileRequest', c, 'enum');
  }
  for (const [name, [file, def]] of Object.entries(EXAMPLES_2_39)) valid(file, def, example(name));
  const badGroup = example('student-profile-age-group'); badGroup.ageGroup = 'under13'; invalid('guardian', 'StudentProfile', badGroup, 'enum');
  // the deprecated alias still validates
  valid('guardian', 'StudentProfile', example('student-profile-guardian-band'));
  valid('guardian', 'CreateStudentProfileRequest', example('create-student-profile-request-guardian-band'));
});

test('2.39.0 (AGB-1120): verify answer is ParentGateVerifyResult; the old shape is deprecated, still valid', () => {
  const d = GUARDIAN_2_39();
  assert.equal(d.ParentGateVerifyResponse.deprecated, true);
  assert.equal(d.ParentGateVerifyResult.deprecated, undefined);
  assert.match(d.ParentGateVerifyResult.description, /^CANONICAL/);
  valid('guardian', 'ParentGateVerifyResult', example('parent-gate-verify-result'));
  invalid('guardian', 'ParentGateVerifyResult', example('parent-gate-verify-response'), 'required');
  valid('guardian', 'ParentGateVerifyResponse', example('parent-gate-verify-response'));
});

test('2.39.0 (AGB-1120): against the 2.37.0 tag only the named guardian definitions changed (allow-list)', () => {
  const git = require('node:child_process');
  let old;
  try { old = JSON.parse(git.execFileSync('git', ['show', 'v2.37.0:schemas/dashboard/guardian.schema.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).definitions; } catch { old = null; }
  if (old === null) { assert.ok(!process.env.CI, 'v2.37.0 tag missing in CI: checkout with fetch-depth 0 or fetch tags'); console.log('       (v2.37.0 tag not present: fetch tags to run the tag comparison)'); return; }
  const now = GUARDIAN_2_39();
  const ALLOWED = ['StudentProfile', 'CreateStudentProfileRequest', 'ParentGateVerifyResult', 'ParentGateVerifyResponse'];
  for (const [name, def] of Object.entries(old)) {
    if (ALLOWED.includes(name)) continue;
    assert.deepEqual(now[name], def, `${name} changed since 2.37.0 (not on the AGB-1120 allow-list)`);
  }
  // the allowed ones change only in the named properties/annotations: nothing else is lost or newly required
  for (const name of ['StudentProfile', 'CreateStudentProfileRequest']) {
    assert.deepEqual(now[name].required, old[name].required, `${name}.required`);
    assert.deepEqual(Object.keys(old[name].properties).filter((k) => !(k in now[name].properties)), [], `${name} lost a property`);
    for (const k of Object.keys(old[name].properties)) {
      if (k === 'ageBand' || k === 'ageBandGuardian') continue;
      assert.deepEqual(now[name].properties[k], old[name].properties[k], `${name}.${k}`);
    }
  }
  const { deprecated, description, ...restNow } = now.ParentGateVerifyResponse; const { description: _d, ...restOld } = old.ParentGateVerifyResponse;
  assert.deepEqual(restNow, restOld);
  assert.deepEqual({ ...now.ParentGateVerifyResult, description: '' }, { ...old.ParentGateVerifyResult, description: '' });
});

test('2.39.0 (AGB-1120): the CHANGELOG, README and docs name the new version and the flag', () => {
  const v = require('../package.json').version;
  const change = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  assert.match(change, /^## \[2\.39\.0\]/m);
  assert.match(change, /flagged minor/i);
  assert.match(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'), /^2\.39\.0 \(flagged minor, AGB-1120,/m);
  const [maj, min] = v.split('.').map(Number);
  assert.ok(maj === 2 && min >= 39, v);
});

test('2.40.0 (AGB-1318): every teacher-note object is closed and carries a title', () => {
  const schema = readJson(path.join(SCHEMA_DIR, 'teacher-note.schema.json'));
  const names = Object.keys(schema.definitions);
  assert.ok(names.length >= 25, String(names.length));
  for (const [name, def] of Object.entries(schema.definitions)) {
    if (def.type === 'object' && def.properties && name !== 'EffectiveLimitsResponse') assert.equal(def.additionalProperties, false, `${name} must be closed`);
  }
});

test('2.40.0 (AGB-1318): the teacher recording is always a human recording; AI provenance and extra keys are refused', () => {
  valid('teacher-note', 'TeacherNote', example('teacher-note'));
  const T = (name, keyword, where) => invalid('teacher-note', 'TeacherNote', invalidExample(name), keyword, where);
  T('teacher-note-audio-ai-provenance', 'const', 'human-recording');
  T('teacher-note-extra-key', 'additionalProperties', 'authorEmail');
  T('teacher-note-bad-language', 'enum');
  T('teacher-note-bad-state', 'enum');
  invalid('teacher-note', 'CreateTeacherNoteRequest', invalidExample('create-teacher-note-missing-text'), 'required', 'text');
  invalid('teacher-note', 'SaveTeacherNoteRequest', invalidExample('save-teacher-note-no-version'), 'required', 'expectedVersion');
});

test('2.40.0 (AGB-1318): a report carries a reason code only (no free text, so no child text is collected)', () => {
  invalid('teacher-note', 'TeacherNoteReportRequest', invalidExample('teacher-note-report-free-text'), 'additionalProperties', 'text');
  invalid('teacher-note', 'TeacherNoteReportRequest', invalidExample('teacher-note-report-bad-reason'), 'enum');
  const schema = readJson(path.join(SCHEMA_DIR, 'teacher-note.schema.json'));
  assert.deepEqual(schema.definitions.TeacherNoteReportReason.enum, ['inaccurate', 'inappropriate', 'not-my-teacher', 'other']);
});

test('2.40.0 (AGB-1318, AGB-1442 review): error details exactly as the teacher-note Worker sends them', () => {
  // taken from the Worker's own tests (AGB-1320 to AGB-1335), not invented
  valid('teacher-note', 'TeacherNoteLimitDetail', { scope: 'audioStorage', limit: 0.00057220458984375, used: 1 }); // megabytes: a fraction is real
  valid('teacher-note', 'TeacherNoteLimitDetail', { scope: 'audioStorage', limit: 50, used: 51 });
  // counts stay whole numbers: only the audioStorage limit (megabytes) may have a fraction, and `used` never does
  for (const scope of ['lesson', 'subject', 'circle', 'chars', 'lines', 'audioDisabled', 'audioSeconds', 'daily']) {
    invalid('teacher-note', 'TeacherNoteLimitDetail', { scope, limit: 2.5, used: 1 }, 'type');
    valid('teacher-note', 'TeacherNoteLimitDetail', { scope, limit: 3, used: 3 });
  }
  invalid('teacher-note', 'TeacherNoteLimitDetail', { scope: 'audioStorage', limit: 50, used: 1.5 }, 'type');
  valid('teacher-note', 'TeacherNoteLimitDetail', { scope: 'chars', limit: 2500, used: 2501 });
  invalid('teacher-note', 'TeacherNoteLimitDetail', { scope: 'chars', limit: -1, used: 1 }, 'minimum');
  valid('teacher-note', 'TeacherNoteAudioInvalidDetail', { reason: 'size-mismatch', expected: 400, got: 399 });
  valid('teacher-note', 'TeacherNoteAudioInvalidDetail', { reason: 'too-large', maxBytes: 26214400 });
  valid('teacher-note', 'TeacherNoteAudioInvalidDetail', { reason: 'language-unsupported' });
  invalid('teacher-note', 'TeacherNoteAudioInvalidDetail', { reason: 'other' }, 'enum');
  for (const reason of ['empty', 'control', 'markup']) valid('teacher-note', 'TeacherNoteTextInvalidDetail', { reason });
  invalid('teacher-note', 'TeacherNoteTextInvalidDetail', { reason: 'long' }, 'enum');
  invalid('teacher-note', 'TeacherNoteTextInvalidDetail', { reason: 'empty', extra: 1 }, 'additionalProperties');
});

test('2.40.0 (AGB-1318): limits shape: null is unlimited, audioEnabled is 0 or 1, scopes are the TA list', () => {
  valid('teacher-note', 'TeacherNoteLimits', example('teacher-note-limits'));
  const l = example('teacher-note-limits'); l.limits.perCircle = null; l.limits.audioStorageMb = null;
  valid('teacher-note', 'TeacherNoteLimits', l);
  const bad = example('teacher-note-limits'); bad.limits.audioEnabled = 2;
  invalid('teacher-note', 'TeacherNoteLimits', bad, 'enum');
  invalid('teacher-note', 'TeacherNoteLimitDetail', invalidExample('teacher-note-limit-detail-bad-scope'), 'enum');
  const s = readJson(path.join(SCHEMA_DIR, 'teacher-note.schema.json')).definitions.TeacherNoteLimitScope.enum;
  assert.deepEqual(s, ['lesson', 'subject', 'circle', 'chars', 'lines', 'audioDisabled', 'audioSeconds', 'audioStorage', 'daily']);
  // the same keys as the teachernote.* entitlement flags
  assert.deepEqual(Object.keys(example('effective-limits-response').limits).sort(), Object.keys(example('teacher-note-limits').limits).sort());
});

test('2.40.0 (AGB-1318) error codes: eleven TEACHER_NOTE_* codes appended with the TA statuses, none removed', () => {
  const list = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json')).codes;
  const want = { TEACHER_NOTE_LIMIT_REACHED: 409, TEACHER_NOTE_FEATURE_OFF: 404, TEACHER_NOTE_AUDIO_INVALID: 422, TEACHER_NOTE_CONSENT_REQUIRED: 428, TEACHER_NOTE_NOT_TEACHER: 403, TEACHER_NOTE_VERSION_CONFLICT: 409, TEACHER_NOTE_TEXT_INVALID: 422, TEACHER_NOTE_PLAN_UNAVAILABLE: 503, TEACHER_NOTE_STATE_INVALID: 409, TEACHER_NOTE_AUDIO_NOT_READY: 409, TEACHER_NOTE_CHECK_FAILED: 503 };
  for (const [code, status] of Object.entries(want)) assert.equal(list.find((c) => c.code === code)?.httpStatus, status, code);
  assert.deepEqual(list.slice(-11).map((c) => c.code), Object.keys(want));
  assert.equal(new Set(list.map((c) => c.code)).size, list.length);
});

test('2.40.0 is purely additive against the 2.39.0 tag or origin/main: one new schema file, appended error codes, every other schema and example byte-identical', () => {
  const git = require('node:child_process');
  const ref = (() => { for (const r of ['v2.39.0', 'origin/main']) { try { git.execFileSync('git', ['rev-parse', '--verify', '--quiet', r], { cwd: ROOT, stdio: 'ignore' }); return r; } catch { /* next */ } } return null; })();
  if (ref === null) { assert.ok(!process.env.CI, 'no v2.39.0 tag or origin/main in CI'); console.log('       (no base ref: skipped)'); return; }
  const base = git.execFileSync('git', ['merge-base', ref, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const show = (f) => git.execFileSync('git', ['show', `${base}:${f}`], { cwd: ROOT, encoding: 'utf8' });
  const oldFiles = git.execFileSync('git', ['ls-tree', '-r', '--name-only', base, 'schemas/dashboard', 'examples/dashboard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const f of oldFiles) {
    if (f === 'schemas/dashboard/dashboard-errors.json') continue;
    if (/(learning-event|progress-reads|class-view)\.schema\.json$/.test(f)) {
      assert.deepEqual(stripUnitKeys(readJson(path.join(ROOT, f))), stripUnitKeys(JSON.parse(show(f))), `${f} changed`);
      continue;
    }
    assert.equal(fs.readFileSync(path.join(ROOT, f), 'utf8'), show(f), `${f} changed`);
  }
  const was = JSON.parse(show('schemas/dashboard/dashboard-errors.json')).codes;
  const now = readJson(path.join(SCHEMA_DIR, 'dashboard-errors.json')).codes;
  assert.deepEqual(now.slice(0, was.length), was, 'existing error codes changed or moved');
});

test('2.40.0 (AGB-1318): the CHANGELOG, README and docs name the new version', () => {
  const [maj, min] = require('../package.json').version.split('.').map(Number);
  assert.ok(maj === 2 && min >= 40);
  assert.match(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8'), /^## \[2\.40\.0\]/m);
  assert.match(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'), /^2\.40\.0 \(additive, AGB-1318,/m);
});

test('2.43.0 (AGB-1442): unit results are apart from the number and from the weak-spot causes', () => {
  const event = example('event-answer');
  Object.assign(event.detail, { correct: false, numberCorrect: true, unitError: 'wrong', assistance: ['hint'] });
  valid('learning-event', 'LearningEvent', event);
  invalid('learning-event', 'LearningEvent', { ...event, detail: { ...event.detail, unitError: 'other' } });
  invalid('learning-event', 'LearningEvent', { ...event, detail: { ...event.detail, assistance: ['guess'] } });
  const defs = readJson(path.join(SCHEMA_DIR, 'learning-event.schema.json')).definitions;
  assert.equal(defs.WeakSpotCause.enum.includes('units'), false);
});

console.log(`\nDashboard contracts: ${passed} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
