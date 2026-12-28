#!/usr/bin/env node
/**
 * Validation and tests for the Content Studio contracts (AGB-889).
 * Plain node:assert, no test framework, so it runs the same on macOS, Linux and Windows.
 *
 * Checks: every schema compiles; every example validates; invalid fixtures fail for the right
 * reason; the review state machine (every illegal jump rejected, 'locked' has no exit); the
 * config-only extension tests (fake provider, circle-teacher role); and a scan proving no schema
 * or example assumes an OS, a drive letter, a backslash or an absolute path.
 * Optional: STUDIO_TEMPLATES_DIR=<folder> also validates every template file in that folder
 * (gnanora-content/templates, AGB-890).
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const Ajv = require('ajv');

const ROOT = path.join(__dirname, '..');
const SCHEMA_DIR = path.join(ROOT, 'schemas', 'studio');
const EXAMPLE_DIR = path.join(ROOT, 'examples', 'studio');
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

const ajv = new Ajv({ allErrors: true, strict: false });
const schemaFiles = fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.schema.json')).sort();
for (const file of schemaFiles) ajv.addSchema(readJson(path.join(SCHEMA_DIR, file)), file);
const validatorFor = (name) => ajv.getSchema(`${name}.schema.json`);

function expectInvalid(name, doc, keyword, where) {
  const validate = validatorFor(name);
  assert.equal(validate(doc), false, `${name}: expected the document to be rejected`);
  const hit = validate.errors.some(
    (e) => (!keyword || e.keyword === keyword) && (!where || `${e.instancePath} ${JSON.stringify(e.params)}`.includes(where))
  );
  assert.ok(hit, `${name}: rejected, but not for ${keyword}/${where}. Errors: ${JSON.stringify(validate.errors)}`);
}
function expectValid(name, doc) {
  const validate = validatorFor(name);
  assert.equal(validate(doc), true, `${name}: ${JSON.stringify(validate.errors)}`);
}
const example = (name) => structuredClone(readJson(path.join(EXAMPLE_DIR, `${name}.json`)));

console.log('Studio contracts');

test('every schema file compiles and declares draft-07', () => {
  assert.ok(schemaFiles.length >= 11);
  for (const file of schemaFiles) {
    const schema = readJson(path.join(SCHEMA_DIR, file));
    assert.equal(schema.$schema, 'http://json-schema.org/draft-07/schema#', file);
    assert.ok(ajv.getSchema(file), `${file} did not compile`);
  }
});

test('every contract has an example and every example validates', () => {
  const contracts = schemaFiles.map((f) => f.replace('.schema.json', '')).filter((n) => n !== 'common');
  for (const name of contracts) {
    assert.ok(fs.existsSync(path.join(EXAMPLE_DIR, `${name}.json`)), `missing examples/studio/${name}.json`);
    expectValid(name, example(name));
  }
});

test('job: bad inputs fail for the right reason', () => {
  const missing = example('job'); delete missing.template;
  expectInvalid('job', missing, 'required', 'template');
  const mode = example('job'); mode.rebuildMode = 'rewrite';
  expectInvalid('job', mode, 'enum', '/rebuildMode');
  const noLang = example('job'); noLang.languages = [];
  expectInvalid('job', noLang, 'minItems', '/languages');
  const tpl = example('job'); tpl.template.version = 0;
  expectInvalid('job', tpl, 'minimum', '/template/version');
});

test('job: optional catalog reference (2.8.0)', () => {
  const ok = example('job'); assert.ok(ok.catalog);
  const none = example('job'); delete none.catalog; expectValid('job', none);
  const partial = example('job'); delete partial.catalog.bookId;
  expectInvalid('job', partial, 'required', 'bookId');
});

test('stage: checks list and previousCommit (2.8.0)', () => {
  const s = example('stage');
  s.status = 'failed'; s.checks = [{ id: 'recap', message: 'Section s3 has no recap line' }]; s.previousCommit = 'abc1234';
  expectValid('stage', s);
  const bad = example('stage'); bad.checks = [{ id: 'x' }];
  expectInvalid('stage', bad, 'required', 'message');
  const sha = example('stage'); sha.previousCommit = 'not a sha';
  expectInvalid('stage', sha, 'pattern', '/previousCommit');
});

test('page-map: pages are positive integers (2.8.0)', () => {
  expectValid('page-map', example('page-map'));
  const zero = example('page-map'); zero.blocks['s1-p1'] = [0];
  expectInvalid('page-map', zero, 'minimum', '/blocks/s1-p1/0');
  const empty = example('page-map'); empty.blocks['s1-p1'] = [];
  expectInvalid('page-map', empty, 'minItems', '/blocks/s1-p1');
});

test('job: scan layout, source language and as-is items (2.9.0)', () => {
  const ok = example('job'); ok.sources[0].layout = 'spread'; ok.sourceLanguage = 'kn'; ok.asIsItems = ['Q-01', 'D-02'];
  expectValid('job', ok);
  const bad = example('job'); bad.sources[0].layout = 'diagonal';
  expectInvalid('job', bad, 'enum', '/sources/0/layout');
  const badItem = example('job'); badItem.asIsItems = ['question 1'];
  expectInvalid('job', badItem, 'pattern', '/asIsItems/0');
});

test('inventory: item ids, kinds and page references (2.9.0)', () => {
  const badId = example('inventory'); badId.items[0].id = 'X-1';
  expectInvalid('inventory', badId, 'pattern', '/items/0/id');
  const badPage = example('inventory'); badPage.items[0].pages = ['p12'];
  expectInvalid('inventory', badPage, 'pattern', '/items/0/pages/0');
  const noText = example('inventory'); noText.items[0].text = '';
  expectInvalid('inventory', noText, 'minLength', '/items/0/text');
  const status = example('inventory'); status.pages[0].status = 'maybe';
  expectInvalid('inventory', status, 'enum', '/pages/0/status');
});

test('coverage-report with open questions (2.34.0, AGB-1210): the report the engine writes validates; a malformed question does not', () => {
  const oq = readJson(path.join(EXAMPLE_DIR, 'coverage-report-open-questions.json'));
  assert.equal(oq.openQuestions.length, 2);
  expectValid('coverage-report', oq);
  const kind = JSON.parse(JSON.stringify(oq)); kind.openQuestions[0].severity = 'fail';
  expectInvalid('coverage-report', kind, 'enum', '/openQuestions/0/severity');
  const noTarget = JSON.parse(JSON.stringify(oq)); noTarget.openQuestions[0].target = { family: 'glossary' };
  expectInvalid('coverage-report', noTarget, 'required', 'key');
  const extra = JSON.parse(JSON.stringify(oq)); extra.openQuestions[0].other = 1;
  expectInvalid('coverage-report', extra, 'additionalProperties', 'other');
  const q = JSON.parse(JSON.stringify(oq)); q.warnings = [{ id: 'x', message: 'm', severity: 'question' }];
  expectValid('coverage-report', q);
  const top = JSON.parse(JSON.stringify(oq)); top.unknown = 1;
  expectInvalid('coverage-report', top, 'additionalProperties', 'unknown');
});

test('pages, coverage-report, gate-index and picture-requests: bad inputs fail (2.9.0)', () => {
  const pg = example('pages'); pg.pages[0].id = 'page-1';
  expectInvalid('pages', pg, 'pattern', '/pages/0/id');
  const side = example('pages'); side.pages[0].side = 'top';
  expectInvalid('pages', side, 'enum', '/pages/0/side');
  const cov = example('coverage-report'); delete cov.summary;
  expectInvalid('coverage-report', cov, 'required', 'summary');
  const gate = example('gate-index'); gate.gates[0].gate = 'final';
  expectInvalid('gate-index', gate, 'enum', '/gates/0/gate');
  const pic = example('picture-requests'); pic.requests[0].slug = 'Bad Slug';
  expectInvalid('picture-requests', pic, 'pattern', '/requests/0/slug');
});

test('runner-settings: intake and ocr adapters are names, not operating systems (2.9.0)', () => {
  const ok = example('runner-settings'); ok.intake = { renderer: 'api:acme', dpi: 150 }; ok.ocr = { engine: 'api:acme' };
  expectValid('runner-settings', ok);
  const bad = example('runner-settings'); bad.ocr = { engine: 'Windows OCR' };
  expectInvalid('runner-settings', bad, 'pattern', '/ocr/engine');
  const dpi = example('runner-settings'); dpi.intake = { dpi: 10 };
  expectInvalid('runner-settings', dpi, 'minimum', '/intake/dpi');
});

test('runner-settings: sessionTimeoutMinutes is a whole number of minutes, 1 to 240 (2.10.0)', () => {
  const ok = example('runner-settings'); ok.sessionTimeoutMinutes = 45;
  expectValid('runner-settings', ok);
  const none = example('runner-settings'); delete none.sessionTimeoutMinutes;
  expectValid('runner-settings', none);
  const zero = example('runner-settings'); zero.sessionTimeoutMinutes = 0;
  expectInvalid('runner-settings', zero, 'minimum', '/sessionTimeoutMinutes');
  const str = example('runner-settings'); str.sessionTimeoutMinutes = '30';
  expectInvalid('runner-settings', str, 'type', '/sessionTimeoutMinutes');
});

test('template generate block: items as data, dependencies and producers (2.11.0)', () => {
  const t = example('template'); t.body.generate = example('template-generate');
  expectValid('template', t);
  const noItems = example('template'); noItems.body.generate = { maxParallelItems: 3 };
  expectInvalid('template', noItems, 'required', 'items');
  const badFamily = example('template'); badFamily.body.generate = example('template-generate');
  badFamily.body.generate.items[0].family = 'magic';
  expectInvalid('template', badFamily, 'enum', '/family');
  const badAfter = example('template-generate'); badAfter.items[1].after[0].when = 'sometime';
  expectInvalid('template-generate', badAfter, 'enum', '/after/0/when');
  const noReq = example('template-generate'); delete noReq.items[0].required;
  expectInvalid('template-generate', noReq, 'required', 'required');
});

test('job: generation start block is optional and strict (2.11.0)', () => {
  expectValid('job', example('job'));
  const none = example('job'); delete none.generation; expectValid('job', none);
  const bad = example('job'); bad.generation.extra = 1;
  expectInvalid('job', bad, 'additionalProperties', 'extra');
  const sample = example('job'); sample.generation.sample = { sections: [] };
  expectInvalid('job', sample, 'minItems', '/generation/sample/sections');
});

test('job-item: ten states and no others (2.11.0)', () => {
  const states = ['waiting', 'queued', 'working', 'produced', 'in-review', 'changes-asked', 'approved', 'locked', 'failed', 'blocked', 'stale', 'paused'];
  for (const state of states) { const i = example('job-item'); i.state = state; expectValid('job-item', i); }
  const bad = example('job-item'); bad.state = 'done';
  expectInvalid('job-item', bad, 'enum', '/state');
});

test('gate-index accepts the items gate; item-keys needs sections (2.11.0)', () => {
  const g = example('gate-index'); g.gates[0].gate = 'items'; expectValid('gate-index', g);
  const bad = example('gate-index'); bad.gates[0].gate = 'slides';
  expectInvalid('gate-index', bad, 'enum', '/gate');
  const k = example('item-keys'); delete k.sections;
  expectInvalid('item-keys', k, 'required', 'sections');
});

test('practice: a number question is a valid kind (2.41.0, AGB-1442)', () => {
  const ok = example('practice'); ok.questions[0].kind = 'number';
  expectValid('practice', ok);
});

test('practice: ids only, no question or answer text (2.11.0)', () => {
  const withText = example('practice'); withText.questions[0].question = 'What is a cycle?';
  expectInvalid('practice', withText, 'additionalProperties', 'question');
  const withAnswer = example('practice'); withAnswer.questions[0].answer = 'It repeats.';
  expectInvalid('practice', withAnswer, 'additionalProperties', 'answer');
  const noLink = example('practice'); noLink.questions[0].readAgain = [];
  expectInvalid('practice', noLink, 'minItems', '/readAgain');
  const kind = example('practice'); kind.questions[0].kind = 'essay';
  expectInvalid('practice', kind, 'enum', '/kind');
});

test('runner-settings: session cap, pause on limit, load limit, per-item producers (2.11.0)', () => {
  expectValid('runner-settings', example('runner-settings'));
  const zero = example('runner-settings'); zero.maxParallelSessions = 0;
  expectInvalid('runner-settings', zero, 'minimum', '/maxParallelSessions');
  const load = example('runner-settings'); load.loadLimit = 0;
  expectInvalid('runner-settings', load, 'exclusiveMinimum', '/loadLimit');
  const plain = example('runner-settings'); plain.producers.generate = 'claude-session';
  expectValid('runner-settings', plain);
  const badItem = example('runner-settings'); badItem.producers.generate = { 'style-simple': 'Claude' };
  expectInvalid('runner-settings', badItem, 'pattern', '/producers/generate/style-simple');
});

test('stage-io: inventory and master list their Phase 3 artifacts (2.9.0)', () => {
  const io = readJson(path.join(SCHEMA_DIR, 'stage-io.json')).stages;
  assert.deepEqual(io.inventory.outputs, ['inventory', 'pages', 'source-text']);
  assert.deepEqual(io.master.outputs, ['master', 'coverage', 'picture-requests', 'page-map', 'gate-index']);
});

test('job: as-is can be set per source item', () => {
  const job = example('job'); job.sources[0].rebuildMode = 'as-is';
  expectValid('job', job);
});

test('stage: unknown stage rejected; generate needs an item', () => {
  const bad = example('stage'); bad.stage = 'dubbing';
  expectInvalid('stage', bad, 'enum', '/stage');
  const noItem = example('stage'); delete noItem.item;
  expectInvalid('stage', noItem, 'required', 'item');
  const slides = example('stage'); slides.stage = 'slides'; delete slides.item;
  expectValid('stage', slides);
});

test('stage-io lists exactly the stage ids, with generate per item', () => {
  const io = readJson(path.join(SCHEMA_DIR, 'stage-io.json')).stages;
  const ids = ajv.getSchema('common.schema.json').schema.definitions.StageId.enum;
  assert.deepEqual(Object.keys(io).sort(), [...ids].sort());
  assert.equal(io.generate.perItem, true);
  for (const [id, def] of Object.entries(io)) {
    assert.ok(def.inputs.length > 0 && def.outputs.length > 0, id);
  }
});

test('store keys: relative, forward-slash only', () => {
  const key = (k) => { const j = example('stage'); j.inputs = [k]; return j; };
  expectValid('stage', key('jobs/c4/inventory.json'));
  for (const bad of ['/jobs/x', 'C:/jobs/x', 'jobs\\x', '../x', 'jobs/../x', 'jobs//x', './x', 'jobs/x/', '']) {
    expectInvalid('stage', key(bad), 'pattern', '/inputs/0');
  }
});

// ---- review state machine
const table = readJson(path.join(SCHEMA_DIR, 'review-transitions.json'));
const canMove = (from, to) => (table.transitions[from] || []).includes(to);

test('review states in the table equal the schema enum', () => {
  const enumStates = ajv.getSchema('common.schema.json').schema.definitions.ReviewState.enum;
  assert.deepEqual([...table.states].sort(), [...enumStates].sort());
  assert.deepEqual(Object.keys(table.transitions).sort(), [...enumStates].sort());
});

test('state machine: legal path draft -> in-review -> approved -> locked', () => {
  assert.ok(canMove('draft', 'in-review'));
  assert.ok(canMove('in-review', 'approved'));
  assert.ok(canMove('in-review', 'changes-requested'));
  assert.ok(canMove('changes-requested', 'in-review'));
  assert.ok(canMove('approved', 'locked'));
});

test('state machine: every move not in the table is rejected', () => {
  let illegal = 0;
  for (const from of table.states) {
    for (const to of table.states) {
      if (table.transitions[from].includes(to)) continue;
      assert.equal(canMove(from, to), false, `${from} -> ${to}`);
      illegal += 1;
    }
  }
  assert.ok(illegal >= 15);
});

test("state machine: 'locked' can leave (2.16.0) and nothing returns to draft", () => {
  assert.deepEqual(table.transitions.locked, ['approved', 'changes-requested']);
  for (const from of table.states) assert.equal(canMove(from, 'draft'), false, `${from} -> draft`);
});

test('review: unknown state rejected', () => {
  const bad = example('review'); bad.state = 'published';
  expectInvalid('review', bad, 'enum', '/state');
});

// ---- runs, lesson view, template style fields (2.16.0)
test('run: example valid; bad kind, bad state, bad id rejected; voice kind is reserved but valid', () => {
  expectValid('run', example('run'));
  const kind = example('run'); kind.kind = 'magic';
  expectInvalid('run', kind, 'enum', '/kind');
  const state = example('run'); state.state = 'reviewed';
  expectInvalid('run', state, 'enum', '/state');
  const id = example('run'); id.id = 'abc';
  expectInvalid('run', id, 'pattern', '/id');
  const voice = example('run'); voice.kind = 'voice'; voice.executor = 'external';
  expectValid('run', voice);
});

test('lesson-view: example valid; a card needs offered and a five-language-capable label', () => {
  expectValid('lesson-view', example('lesson-view'));
  const bad = example('lesson-view'); delete bad.cards[0].offered;
  expectInvalid('lesson-view', bad, 'required', 'offered');
  const noLabel = example('lesson-view'); noLabel.cards[0].label = { kn: 'x' };
  expectInvalid('lesson-view', noLabel, 'required', 'en');
});

test('lesson-view 2.30.0: a mark may carry updating (boolean); absent is valid, a non-boolean is not', () => {
  const v = example('lesson-view');
  const base = { section: 's2', state: 'out-of-date', reason: 'The master changed here after this style was written.' };
  v.cards[0].marks = [base];
  expectValid('lesson-view', v);
  v.cards[0].marks = [{ ...base, updating: true }, { section: 's3', state: 'missing', updating: false }];
  expectValid('lesson-view', v);
  v.cards[0].marks = [{ ...base, updating: 'yes' }];
  expectInvalid('lesson-view', v, 'type', 'updating');
  v.cards[0].marks = [{ ...base, other: 1 }];
  expectInvalid('lesson-view', v, 'additionalProperties', 'other');
});

test('stage 2.31.0: wait may carry message, position, ahead, etaMinutes, load, limit, lowDisk; actual may carry tokens and tokensFresh; junk is refused', () => {
  const s = example('stage');
  s.wait = { reason: 'claim', message: '2nd in line, about 12 minutes before it starts.', position: 2, ahead: 1, etaMinutes: 12 };
  expectValid('stage', s);
  s.wait = { reason: 'busy', detail: 'load 4.6 per core, limit 4', load: 4.6, limit: 4, message: 'Waiting for the computer to be less busy (load 4.6 per core, limit 4).' };
  expectValid('stage', s);
  s.wait = { reason: 'busy', lowDisk: '2.1 GB free, needs 3 GB' };
  expectValid('stage', s);
  s.wait = { reason: 'claim', position: 0 };
  expectInvalid('stage', s, 'minimum', 'position');
  s.wait = { reason: 'claim', etaMinutes: 'soon' };
  expectInvalid('stage', s, 'type', 'etaMinutes');
  s.wait = { reason: 'claim', other: 1 };
  expectInvalid('stage', s, 'additionalProperties', 'other');
  delete s.wait;
  s.actual = { activeMs: 1000, tokens: 138680, tokensFresh: 138680, tokensIn: 398030, tokensOut: 25017 };
  expectValid('stage', s);
  s.actual = { tokens: -1 };
  expectInvalid('stage', s, 'minimum', 'tokens');
});

test('template-generate: base, style and names are optional and checked (2.16.0)', () => {
  const t = example('template-generate');
  t.items[0].base = true; t.items[0].style = 'simple';
  t.items[0].names = { en: 'Simple', kn: 'ಸರಳ', ta: 'எளிய', te: 'సులభం', hi: 'सरल' };
  expectValid('template-generate', t);
  const badStyle = structuredClone(t); badStyle.items[0].style = 'Bad Key';
  expectInvalid('template-generate', badStyle, 'pattern', '/style');
  const noEn = structuredClone(t); noEn.items[0].names = { kn: 'x' };
  expectInvalid('template-generate', noEn, 'required', 'en');
  const base = structuredClone(t); base.items[0].base = 'yes';
  expectInvalid('template-generate', base, 'type', '/base');
});

test('facet key accepts any style key a template names (2.16.0), still rejects bad shapes', () => {
  const f = example('lesson-facet'); f.facet = 'narration:storyteller:en';
  expectValid('lesson-facet', f);
  const bad = example('lesson-facet'); bad.facet = 'narration:Story Teller:en';
  expectInvalid('lesson-facet', bad, 'pattern', '/facet');
});

// ---- review by comments (2.17.0)
const HASH_A = 'a'.repeat(64);
test('review-comment: example valid; bad state, bad kind, bad id, short hash, unknown field rejected; every state and kind is accepted', () => {
  expectValid('review-comment', example('review-comment'));
  for (const state of ['open', 'sent', 'changed', 'accepted', 'withdrawn']) {
    const c = example('review-comment'); c.state = state; expectValid('review-comment', c);
  }
  for (const kind of ['line', 'section', 'add-section']) {
    const c = example('review-comment'); c.kind = kind; expectValid('review-comment', c);
  }
  const state = example('review-comment'); state.state = 'approved';
  expectInvalid('review-comment', state, 'enum', '/state');
  const kind = example('review-comment'); kind.kind = 'block';
  expectInvalid('review-comment', kind, 'enum', '/kind');
  const id = example('review-comment'); id.id = 'abc';
  expectInvalid('review-comment', id, 'pattern', '/id');
  const hash = example('review-comment'); hash.anchorHash = 'abc';
  expectInvalid('review-comment', hash, undefined, '/anchorHash');
  const extra = example('review-comment'); extra.approved = true;
  expectInvalid('review-comment', extra, 'additionalProperties');
  const missing = example('review-comment'); delete missing.key;
  expectInvalid('review-comment', missing, 'required', 'key');
  const migrated = example('review-comment'); migrated.anchorText = ''; migrated.anchorHash = ''; migrated.origin = 'migrated';
  expectValid('review-comment', migrated);
  const longText = example('review-comment'); longText.currentText = 'x'.repeat(4001);
  expectInvalid('review-comment', longText, 'maxLength', '/currentText');
  const big = example('review-comment'); big.anchorText = 'x'.repeat(2049);
  expectInvalid('review-comment', big, 'maxLength', '/anchorText');
});

test('comment-list: example valid; counts and can are required; previewHash may be null', () => {
  expectValid('comment-list', example('comment-list'));
  const noCounts = example('comment-list'); delete noCounts.counts;
  expectInvalid('comment-list', noCounts, 'required', 'counts');
  const nullHash = example('comment-list'); nullHash.previewHash = null;
  expectValid('comment-list', nullHash);
  const bad = example('comment-list'); bad.counts.open = -1;
  expectInvalid('comment-list', bad, 'minimum', '/counts/open');
});

test('comment requests: create needs a key and a note or typed text; edit needs a field; send ids are comment ids; approve needs previewHash', () => {
  expectValid('comment-create', example('comment-create'));
  const noKey = example('comment-create'); delete noKey.key;
  expectInvalid('comment-create', noKey, 'required', 'key');
  const nothing = example('comment-create'); delete nothing.body;
  expectInvalid('comment-create', nothing, 'anyOf');
  expectValid('comment-create', { key: 'simple:en:x-q-14', proposedText: 'Why was Tara afraid?' });
  const section = example('comment-create'); section.kind = 'add-section';
  expectInvalid('comment-create', section, 'enum', '/kind');
  expectValid('comment-edit', example('comment-edit'));
  expectInvalid('comment-edit', {}, 'minProperties');
  expectValid('comment-send', example('comment-send'));
  expectValid('comment-send', {});
  expectInvalid('comment-send', { ids: ['x'] }, 'pattern', '/ids/0');
  expectValid('comment-send-result', example('comment-send-result'));
  expectValid('comment-again', example('comment-again'));
  expectInvalid('comment-again', { body: '' }, 'minLength', '/body');
  expectValid('comment-accept-result', example('comment-accept-result'));
  expectValid('approve-request', example('approve-request'));
  expectInvalid('approve-request', {}, 'required', 'previewHash');
  expectInvalid('approve-request', { previewHash: HASH_A.slice(1) }, undefined, '/previewHash');
  expectValid('approve-result', example('approve-result'));
  const state = example('approve-result'); state.state = 'published';
  expectInvalid('approve-result', state, 'enum', '/state');
});

test('lesson-view: comments counts and canApprove are optional additions on the master and on a card (2.17.0)', () => {
  const v = example('lesson-view');
  assert.ok(v.master.comments && typeof v.master.canApprove === 'boolean');
  expectValid('lesson-view', v);
  const old = example('lesson-view'); delete old.master.comments; delete old.master.canApprove;
  for (const c of old.cards) { delete c.comments; delete c.canApprove; }
  expectValid('lesson-view', old);
  const bad = example('lesson-view'); bad.cards[0].comments = { open: 1 };
  expectInvalid('lesson-view', bad, 'required', 'sent');
  const hash = example('lesson-view'); hash.cards[0].facet.approvedHash = 'nope';
  expectInvalid('lesson-view', hash, undefined, 'approvedHash');
});

test('studio-errors: the four review-by-comments codes exist and none was removed', () => {
  const codes = readJson(path.join(SCHEMA_DIR, 'studio-errors.json')).codes.map((c) => c.code);
  for (const code of ['comments_open', 'text_changed_since_preview', 'text_changed_since_approval', 'comment_state', 'comment_not_found']) assert.ok(codes.includes(code), code);
  for (const code of ['after_not_met', 'run_not_found', 'blocks_differ', 'item_not_produced', 'already_approved']) assert.ok(codes.includes(code), `kept: ${code}`);
});

// ---- change after publish, import, total sections (2.18.0)
test('comment-send: expectedVersion is optional, a non-negative integer, and nothing else was added (2.18.0)', () => {
  expectValid('comment-send', example('comment-send'));
  expectValid('comment-send', { expectedVersion: 0 });
  expectValid('comment-send', { ids: ['rc-01hxk3m9a'] });
  expectInvalid('comment-send', { expectedVersion: -1 }, 'minimum', '/expectedVersion');
  expectInvalid('comment-send', { expectedVersion: '1' }, 'type', '/expectedVersion');
  expectInvalid('comment-send', { bogus: true }, 'additionalProperties');
});

test('facet change, discard and take-down requests: expectedVersion optional on change and discard, required on take-down', () => {
  expectValid('facet-change-request', example('facet-change-request'));
  expectValid('facet-change-request', {});
  expectInvalid('facet-change-request', { expectedVersion: 1.5 }, 'type', '/expectedVersion');
  expectInvalid('facet-change-request', { expectedVersion: -1 }, 'minimum', '/expectedVersion');
  expectValid('take-down-request', example('take-down-request'));
  expectInvalid('take-down-request', {}, 'required', 'expectedVersion');
});

test('change-open, discard and take-down results: the Worker answers from its tests validate (2.18.0)', () => {
  expectValid('change-open-result', example('change-open-result'));
  // a second call joins the draft: opened false; a draft with no run yet; a state that is not set
  expectValid('change-open-result', { facet: 'narration:simple:en', item: 'style-simple', opened: false, baseVersion: 1, draftVersion: 2, draftState: 'in-review', run: 'run-01hxk3ma' });
  expectValid('change-open-result', { facet: 'narration:simple:en', item: 'style-simple', opened: true, baseVersion: 1, draftVersion: 2, draftState: null, run: null });
  expectInvalid('change-open-result', { facet: 'narration:simple:en', item: 'style-simple', opened: true, baseVersion: 1 }, 'required', 'draftVersion');
  expectInvalid('change-open-result', { ...example('change-open-result'), draftState: 'published' }, 'enum', '/draftState');
  expectValid('discard-result', example('discard-result'));
  expectValid('discard-result', { facet: 'narration:simple:en', discarded: false, noop: true, state: 'published' }); // a second Confirm
  expectInvalid('discard-result', { discarded: true }, 'required', 'facet');
  expectValid('take-down-result', example('take-down-result'));
  expectInvalid('take-down-result', { ...example('take-down-result'), action: 'publish' }, 'enum', '/action');
});

test('facet-history: live, draft and versions; a draft needs its state and versions; unread and null before/after are allowed', () => {
  expectValid('facet-history', example('facet-history'));
  const none = example('facet-history'); delete none.draft; none.live = null; none.versions = [];
  expectValid('facet-history', none);
  const added = example('facet-history'); added.draft.changes.push({ key: 'simple:en:b9', before: null, after: 'A new line.' }, { key: 'simple:en:b3', before: 'Old.', after: null });
  expectValid('facet-history', added);
  const unread = example('facet-history'); delete unread.draft.changes; unread.draft.unread = true;
  expectValid('facet-history', unread);
  const state = example('facet-history'); state.draft.state = 'published';
  expectInvalid('facet-history', state, 'enum', '/draft/state');
  const noFirst = example('facet-history'); delete noFirst.versions[0].first;
  expectInvalid('facet-history', noFirst, 'required', 'first');
  const extra = example('facet-history'); extra.versions[0].secret = 1;
  expectInvalid('facet-history', extra, 'additionalProperties');
});

test('facet-history: lines of 5000 and 8000 characters (the Worker clips at 8000) and a long block id are valid; 8001 is not', () => {
  const h = example('facet-history');
  const long5 = 'a'.repeat(5000), long8 = 'b'.repeat(8000);
  h.draft.changes = [{ key: 'simple:en:' + 'x'.repeat(300), before: long5, after: long8 }];
  h.versions[0].changes = [{ key: 'simple:en:b2', before: long8, after: long5 }];
  expectValid('facet-history', h);
  h.draft.changes[0].after = 'c'.repeat(8001);
  expectInvalid('facet-history', h, 'maxLength', '/draft/changes/0/after');
});

test('master-history: kinds build, rewrite and change; an open change is optional', () => {
  expectValid('master-history', example('master-history'));
  const quiet = example('master-history'); delete quiet.change;
  expectValid('master-history', quiet);
  for (const kind of ['build', 'rewrite', 'change']) { const m = example('master-history'); m.versions[0].kind = kind; expectValid('master-history', m); }
  const bad = example('master-history'); bad.versions[0].kind = 'delete';
  expectInvalid('master-history', bad, 'enum', '/versions/0/kind');
  const item = example('master-history'); item.item = 'style-simple';
  expectInvalid('master-history', item, 'enum', '/item');
});

test('add-section-request: a title and notes or typed text; the afterSection is a section id or end; the answer is a review-comment', () => {
  expectValid('add-section-request', example('add-section-request'));
  expectValid('add-section-request', { title: 'Tides and the sun', text: 'The sun adds a little pull.' });
  expectValid('add-section-request', { title: 'T', notes: 'x', afterSection: 'end' });
  expectValid('add-section-request', { title: 'T', notes: 'x', afterSection: null }); // the Worker reads null as the end
  expectValid('add-section-request', { title: 'T', notes: '', text: 'Typed.' });
  expectInvalid('add-section-request', { title: 'Tides and the sun' }, 'anyOf');
  expectInvalid('add-section-request', { notes: 'x' }, 'required', 'title');
  expectInvalid('add-section-request', { title: '', notes: 'x' }, 'minLength', '/title');
  expectInvalid('add-section-request', { title: 'T', notes: 'x', afterSection: '../x' }, undefined, '/afterSection');
  expectValid('add-section-request', { title: 'x'.repeat(201), notes: 'x' }); // lengths are checked by the Worker after trimming, not by the schema
  // what the Worker's test saves (change1020.test.ts, "add a section to the master"): a plain comment view of kind add-section, with an empty anchorHash
  expectValid('review-comment', {
    id: 'rc-01hxk3mz', lessonId: 'trustworthy-friends', jobId: 'english-trustworthy-friends-6af0', item: 'master', kind: 'add-section', key: 'master:en:section:after-s1',
    anchorText: 'Tides and the sun', anchorHash: '', body: 'Explain that the sun adds a little pull.\n\nSource pages: 12-13', state: 'open', origin: 'reviewer',
    createdBy: 'u-content', createdAt: '2026-11-20T08:30:00.000Z',
  });
});

test('import (AGB-1035): request needs a language; the result carries an ordinary edit run marked by inputRef.source', () => {
  expectValid('import-request', example('import-request'));
  expectValid('import-request', { language: 'kn' });
  expectInvalid('import-request', {}, 'required', 'language');
  expectInvalid('import-request', { language: 'english' }, 'pattern', '/language');
  expectInvalid('import-request', { language: 'en', expectedSha256: 'abc' }, undefined, '/expectedSha256');
  const ok = example('import-result');
  expectValid('import-result', ok);
  expectValid('run', ok.run);
  assert.equal(ok.run.kind, 'edit'); assert.equal(ok.run.executor, 'external'); assert.equal(ok.run.inputRef.source, 'import');
  // the same file again: 200, no new run, no block count
  const noop = { imported: false, noop: true, lessonId: ok.lessonId, item: ok.item, facet: ok.facet, state: 'in-review', previewHash: ok.previewHash, run: ok.run };
  expectValid('import-result', noop);
  expectValid('import-result', { ...ok, replaced: true });
  expectInvalid('import-result', { ...ok, state: 'approved' }, 'enum', '/state');
  const noRun = { ...ok }; delete noRun.run;
  expectInvalid('import-result', noRun, 'required', 'run');
});

test('run: inputRef and outputRef stay free-form objects (2.17.0 runs stay valid); a change run and an import run document their keys (2.18.0)', () => {
  const base = example('run');
  for (const ref of [null, {}, { facet: 'narration:simple:en', version: 2 }, { somethingNew: 1, source: 'later-kind' }]) { const r = { ...base, inputRef: ref }; expectValid('run', r); }
  expectValid('run', { ...base, kind: 'edit', scope: ['s1'], inputRef: { source: 'change', facet: 'narration:simple:en', baseVersion: 1, changes: [{ id: 'rc-01hxk3m9a', key: 'simple:en:b2', kind: 'rewrite' }] } });
  expectValid('run', { ...base, inputRef: { sha256: 'abc', changes: 'anything', facet: 7 } }); // free-form: no typed keys, so no 2.17.0 inputRef can fail
  expectValid('run', { ...base, state: 'failed', outputRef: { failure: { code: 'checks_failed', message: 'The content checks failed.', at: '2026-11-20T08:00:00Z' } } });
});

test('approve-result: optional version and draft (2.18.0); the plain 2.17.0 answers the Worker sends still validate', () => {
  expectValid('approve-result', example('approve-result'));
  expectValid('approve-result', { ...example('approve-result'), version: 2, draft: true });
  // draft approval (change1020.test.ts): the plain approve result, and the second Confirm with noop
  expectValid('approve-result', { item: 'style-simple', facet: 'narration:simple:en', state: 'approved', previewHash: 'a'.repeat(64) });
  expectValid('approve-result', { item: 'style-simple', facet: 'narration:simple:en', state: 'approved', previewHash: 'a'.repeat(64), noop: true });
  expectValid('approve-result', { item: 'master', state: 'approved', previewHash: 'b'.repeat(64) });
  expectInvalid('approve-result', { ...example('approve-result'), version: 0 }, 'minimum', '/version');
  expectInvalid('approve-result', { ...example('approve-result'), draft: 'yes' }, 'type', '/draft');
});

test('job-item: totalSections is optional and a non-negative integer (2.18.0)', () => {
  const ok = example('job-item'); assert.ok(Number.isInteger(ok.totalSections));
  expectValid('job-item', ok);
  const old = example('job-item'); delete old.totalSections; expectValid('job-item', old);
  const bad = example('job-item'); bad.totalSections = -1;
  expectInvalid('job-item', bad, 'minimum', '/totalSections');
});

test('studio-errors: every code the change-after-publish and import routes use is registered; none was removed', () => {
  const codes = readJson(path.join(SCHEMA_DIR, 'studio-errors.json')).codes.map((c) => c.code);
  for (const code of ['change_pending', 'nothing_to_edit', 'cannot_start', 'job_running', 'stage_busy', 'not_reviewable', 'text_changed_since_preview', 'draft_not_found', 'item_keys_missing', 'checks_failed', 'item_not_planned', 'wrong_circle', 'no_review_role', 'forbidden', 'bad_block_key', 'comment_required', 'bad_note', 'blocks_differ', 'not_approved', 'github_error']) assert.ok(codes.includes(code), code);
});

// ---- review records
test('review-record: global and circle scope', () => {
  expectValid('review-record', example('review-record'));
  const circle = example('review-record'); circle.scope = { kind: 'circle', circleId: 'class-4-science' };
  expectValid('review-record', circle);
  const noId = example('review-record'); noId.scope = { kind: 'circle' };
  expectInvalid('review-record', noId, 'required', 'circleId');
  const stray = example('review-record'); stray.scope = { kind: 'global', circleId: 'x' };
  expectInvalid('review-record', stray, null, '');
  const noText = example('review-record'); delete noText.comment;
  expectInvalid('review-record', noText, 'required', 'comment');
  const approve = example('review-record'); approve.kind = 'approve'; delete approve.comment;
  expectValid('review-record', approve);
});

// the role list is configuration, not a schema enum
const roleAllowed = (record, config) => config.reviewRoles.includes(record.reviewer.role);

test("config-only: adding 'circle-teacher' to the role list needs no schema change", () => {
  const config = example('studio-config');
  expectValid('studio-config', config);
  const record = example('review-record');
  record.scope = { kind: 'circle', circleId: 'class-4-science' };
  record.reviewer.role = 'circle-teacher';
  expectValid('review-record', record); // the schema accepts the role string as is
  assert.equal(roleAllowed(record, config), false, 'rejected while the role is not configured');
  config.reviewRoles.push('circle-teacher');
  expectValid('studio-config', config);
  assert.equal(roleAllowed(record, config), true, 'accepted once configured');
});

// ---- producers and provider profiles
test('producer kinds: built-ins and api:/voice:/parse: patterns; junk rejected', () => {
  for (const kind of ['manual', 'claude-session', 'rules', 'fake', 'api:translation-service', 'voice:shruto', 'parse:tesseract']) {
    const p = example('producer'); p.kind = kind; expectValid('producer', p);
  }
  for (const kind of ['', 'api:', 'api:Bad Name', 'magic', 'voice']) {
    const p = example('producer'); p.kind = kind; expectInvalid('producer', p, 'pattern', '/kind');
  }
});

test('producer: provenance is mandatory on output', () => {
  const p = example('producer'); delete p.output.provenance.person;
  expectInvalid('producer', p, 'required', 'person');
});

test('provider profile: Free validates; other tiers are valid placeholders', () => {
  expectValid('provider-profile', example('provider-profile'));
  for (const tier of ['Standard', 'Premium', 'Enterprise']) {
    expectValid('provider-profile', { tier, stages: {} });
  }
  expectInvalid('provider-profile', { tier: 'Gold', stages: {} }, 'enum', '/tier');
});

test("config-only: a 'fake' provider is a profile entry plus an adapter, no schema change", () => {
  const profile = example('provider-profile');
  profile.stages.generate = { producer: 'api:fake', settings: { latencyMs: 0 } };
  profile.stages.audio = { producer: 'voice:fake' };
  expectValid('provider-profile', profile);
  const bad = example('provider-profile'); bad.stages.dubbing = { producer: 'rules' };
  expectInvalid('provider-profile', bad, 'propertyNames', '');
});

// ---- templates
test('template: each kind validates with its required body part; versions are integers >= 1', () => {
  const bodies = { lesson: 'sections', 'narration-style': 'rules', slide: 'layouts', 'voice-emotion': 'emotions', 'picture-kit': 'kit' };
  for (const [kind, key] of Object.entries(bodies)) {
    expectValid('template', { id: `x-${kind}`, version: 1, kind, body: { [key]: [] } });
    expectInvalid('template', { id: `x-${kind}`, version: 1, kind, body: {} }, 'required', key);
  }
  const t = example('template'); t.version = 1.5;
  expectInvalid('template', t, 'type', '/version');
  t.version = 0; expectInvalid('template', t, 'minimum', '/version');
  const k = example('template'); k.kind = 'poem';
  expectInvalid('template', k, 'enum', '/kind');
});

test('templates folder (STUDIO_TEMPLATES_DIR): every file validates; id@version matches the name', () => {
  const dir = process.env.STUDIO_TEMPLATES_DIR;
  if (!dir) return;
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const full = path.join(d, e.name);
    if (e.isDirectory()) walk(full); else if (e.name.endsWith('.json')) files.push(full);
  });
  walk(dir);
  assert.ok(files.length > 0, 'no template files found');
  for (const file of files) {
    const doc = readJson(file);
    expectValid('template', doc);
    assert.equal(path.basename(file, '.json'), `${doc.id}@${doc.version}`, file);
  }
});

// ---- media store and runner settings
test('media-store: local-disk needs a root; other kinds rejected', () => {
  expectValid('media-store', example('media-store'));
  expectInvalid('media-store', { kind: 'local-disk' }, 'required', 'root');
  expectInvalid('media-store', { kind: 's3', root: 'x' }, 'enum', '/kind');
});

test('runner-settings: validates; bad worker URL and parallelism rejected', () => {
  expectValid('runner-settings', example('runner-settings'));
  const url = example('runner-settings'); url.workerUrl = 'ftp://x';
  expectInvalid('runner-settings', url, 'pattern', '/workerUrl');
  const par = example('runner-settings'); par.maxParallelJobs = 0;
  expectInvalid('runner-settings', par, 'minimum', '/maxParallelJobs');
});

// ---- no OS or path assumptions
test('phase 5: plan, presence, notification and the new stage fields', () => {
  const stage = example('stage');
  stage.progress = { step: 'rebuilding' };
  expectInvalid('stage', stage, 'enum', '/progress/step');
  const wait = example('stage'); wait.wait = { reason: 'because' };
  expectInvalid('stage', wait, 'enum', '/wait/reason');
  const old = example('stage'); for (const k of ['progress', 'startedAt', 'estimate']) delete old[k];
  expectValid('stage', old); // a 2.11.0 stage is still valid
  const plan = example('job-plan'); plan.stages[0].confidence = 'sure';
  expectInvalid('job-plan', plan, 'enum', '/stages/0/confidence');
  const state = example('runner-presence'); state.state = 'sleeping';
  expectInvalid('runner-presence', state, 'enum', '/state');
  const kind = example('notification'); kind.kind = 'custom';
  expectInvalid('notification', kind, 'enum', '/kind');
  const prefs = example('notification-prefs'); prefs.kinds.bogus = { email: true };
  expectInvalid('notification-prefs', prefs, 'enum');
  const free = example('notification'); free.params = { note: { text: 'x' } };
  expectInvalid('notification', free, 'type');
});

test('job spec v2: knowledge name, outputs, audience, review, extension fields (2.13.0)', () => {
  const ok = example('job'); expectValid('job', ok);
  const old = example('job');
  for (const k of ['kind', 'knowledgeName', 'outputs', 'audience', 'review']) delete old[k];
  delete old.template.source;
  expectValid('job', old); // a 2.12.0 job document is still valid
  const noLang = example('job'); noLang.outputs.languages = [];
  expectInvalid('job', noLang, 'minItems', '/outputs/languages');
  const noType = example('job'); noType.outputs.narrationStyles = [];
  expectInvalid('job', noType, 'minItems', '/outputs/narrationStyles');
  const badType = example('job'); badType.outputs.narrationStyles = ['loud'];
  expectInvalid('job', badType, 'enum', '/outputs/narrationStyles/0');
  const dup = example('job'); dup.outputs.languages = ['en', 'en'];
  expectInvalid('job', dup, 'uniqueItems', '/outputs/languages');
  const long = example('job'); long.audience.text = 'x'.repeat(501);
  expectInvalid('job', long, 'maxLength', '/audience/text');
  const short = example('job'); short.knowledgeName = 'ab';
  expectInvalid('job', short, 'minLength', '/knowledgeName');
  const mode = example('job'); mode.review.mode = 'sometimes';
  expectInvalid('job', mode, 'enum', '/review/mode');
  const ext = example('job'); ext.kind = 'extension'; ext.lessonId = 'c4-science-its-all-a-cycle'; ext.facet = 'narration:favorite-teacher:kn';
  expectValid('job', ext);
  const facet = example('job'); facet.facet = 'narration:Loud One:en';
  expectInvalid('job', facet, 'pattern', '/facet');
  const src = example('job'); src.template.source = 'elsewhere';
  expectInvalid('job', src, 'enum', '/template/source');
});

test('lesson and lesson-facet: shapes and facet grammar (2.13.0)', () => {
  expectValid('lesson', example('lesson'));
  expectValid('lesson-facet', example('lesson-facet'));
  for (const f of ['narration:simple:kn', 'slides:en', 'audio:friend:hi', 'buddy:ta']) {
    const x = example('lesson-facet'); x.facet = f; expectValid('lesson-facet', x);
  }
  for (const f of ['narration:simple', 'slides:simple:en', 'video:en']) {
    const x = example('lesson-facet'); x.facet = f; expectInvalid('lesson-facet', x, 'pattern', '/facet');
  }
  const state = example('lesson-facet'); state.state = 'done';
  expectInvalid('lesson-facet', state, 'enum', '/state');
});

test('stage wait reasons include paused and cancelled; template kind audience (2.13.0)', () => {
  const s = example('stage'); s.status = 'queued'; s.wait = { reason: 'paused' }; expectValid('stage', s);
  s.wait = { reason: 'cancelled' }; expectValid('stage', s);
  const t = example('template'); t.kind = 'audience'; expectValid('template', t);
});

test('audience-presets: a closed list with a short brief each, Standard first and empty (2.13.0)', () => {
  const data = readJson(path.join(SCHEMA_DIR, 'audience-presets.json'));
  assert.equal(data.default, 'standard');
  assert.equal(data.presets[0].id, 'standard');
  assert.equal(data.presets[0].brief, '');
  const ids = data.presets.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of data.presets) {
    assert.match(p.id, /^[a-z0-9][a-z0-9-]{0,40}$/);
    assert.ok(p.brief.length <= 200, `${p.id}: brief over 200 characters`);
    assert.doesNotMatch(p.brief, /https?:|\/|`/, `${p.id}: no URLs, paths or code in a brief`);
  }
  const job = example('job');
  for (const id of job.audience.presets) assert.ok(ids.includes(id), `example uses unknown preset ${id}`);
});

test('AGB-1196 (2.32.0): the college-and-adult audience preset, the textbook narration style and the unit item family are in, and the earlier values are untouched', () => {
  const data = readJson(path.join(SCHEMA_DIR, 'audience-presets.json'));
  const college = data.presets.find((p) => p.id === 'college-and-adult');
  assert.ok(college, 'the preset exists');
  assert.ok(college.brief.length > 0 && college.brief.length <= 200);
  assert.doesNotMatch(college.brief, /\bchild|\bkids?\b|\bages?\b/i, 'no age band or child wording');
  assert.equal(college.constraints.readingLevel, 'adult');
  for (const id of ['standard', 'ages-6-10', 'ages-11-14', 'new-learners', 'exam-revision', 'for-parents', 'advanced-learners']) assert.ok(data.presets.some((p) => p.id === id), id);
  const common = readJson(path.join(SCHEMA_DIR, 'common.schema.json'));
  assert.deepEqual(common.definitions.NarrationStyle.enum, ['simple', 'favorite-teacher', 'professional', 'friend', 'textbook']);
  const gen = readJson(path.join(SCHEMA_DIR, 'template-generate.schema.json'));
  const fam = gen.definitions.GenerateItem.properties.family.enum;
  assert.ok(fam.includes('unit'));
  for (const f of ['style', 'study-jam', 'bank', 'activities', 'glossary', 'objects', 'lab', 'practice']) assert.ok(fam.includes(f), f);
});

test('studio-errors: unique sorted codes, internal flag is true or absent (2.13.0)', () => {
  const list = readJson(path.join(SCHEMA_DIR, 'studio-errors.json')).codes;
  const codes = list.map((c) => c.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.deepEqual([...codes].sort(), codes);
  for (const c of list) {
    assert.match(c.code, /^[a-z][a-z0-9_]*$/);
    assert.ok(c.internal === undefined || c.internal === true);
  }
  for (const needed of ['gate_index_missing', 'lease_lost', 'name_taken', 'job_cancelled']) assert.ok(codes.includes(needed), needed);
});

test('no schema or example assumes an OS, a drive letter, a backslash path or an absolute path', () => {
  const files = [
    ...schemaFiles.map((f) => path.join(SCHEMA_DIR, f)),
    ...fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.json') && !f.endsWith('.schema.json')).map((f) => path.join(SCHEMA_DIR, f)),
    ...fs.readdirSync(EXAMPLE_DIR).map((f) => path.join(EXAMPLE_DIR, f)),
  ];
  const problems = [];
  const strings = [];
  const collect = (value, file, keyPath) => {
    if (typeof value === 'string') strings.push([file, keyPath, value]);
    else if (Array.isArray(value)) value.forEach((v, i) => collect(v, file, `${keyPath}[${i}]`));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => collect(v, file, `${keyPath}.${k}`));
  };
  for (const file of files) collect(readJson(file), path.basename(file), '');
  for (const [file, keyPath, s] of strings) {
    if (keyPath.endsWith('.pattern')) continue; // regular expressions may contain a backslash
    if (/(^|[^A-Za-z0-9])[A-Za-z]:[\\/]/.test(s)) problems.push(`${file}${keyPath}: drive letter in "${s}"`);
    if (s.includes('\\')) problems.push(`${file}${keyPath}: backslash in "${s}"`);
    if (/^\/(Users|home|var|tmp|etc|Volumes)\b/.test(s) || /^~\//.test(s)) problems.push(`${file}${keyPath}: absolute path "${s}"`);
    if (/\b(win32|darwin|macos|windows)\b/i.test(s) && !keyPath.endsWith('description')) problems.push(`${file}${keyPath}: OS name in "${s}"`);
  }
  assert.deepEqual(problems, []);
});

test('2.27.0 translation contracts: valid and invalid shapes', () => {
  expectValid('translation-cards', example('translation-cards'));
  const badLang = example('translation-cards'); badLang.cards[0].languages[0].lang = 'en';
  expectInvalid('translation-cards', badLang, 'enum', '/lang');
  const badState = example('translation-cards'); badState.cards[0].languages[0].state = 'done';
  expectInvalid('translation-cards', badState, 'enum', '/state');
  const badPending = example('translation-cards'); badPending.cards[0].pending.kind = 'publish';
  expectInvalid('translation-cards', badPending, 'enum', '/kind');
  const noLangs = example('translation-prepare-request'); noLangs.langs = [];
  expectInvalid('translation-prepare-request', noLangs, 'minItems', '/langs');
  const dupLangs = example('translation-prepare-request'); dupLangs.langs = ['kn', 'kn'];
  expectInvalid('translation-prepare-request', dupLangs, 'uniqueItems', '/langs');
  const noFiles = example('translation-import-request'); noFiles.files = [];
  expectInvalid('translation-import-request', noFiles, 'minItems', '/files');
  const noNote = example('translation-comment-request'); delete noNote.note;
  expectInvalid('translation-comment-request', noNote, 'required', 'note');
  const extra = example('translation-confirm-request'); extra.force = true;
  expectInvalid('translation-confirm-request', extra, 'additionalProperties', 'force');
  expectValid('translation-action-result', { changed: false, reason: 'the English item is not approved yet' });
});

console.log(`\nStudio contracts: ${passed} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
