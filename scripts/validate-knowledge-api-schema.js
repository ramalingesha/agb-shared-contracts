#!/usr/bin/env node

/**
 * Validation script for knowledge-api.schema.json
 *
 * Checks:
 * - JSON syntax validity
 * - $schema is draft-07
 * - All AC-required definitions are present (K3 read surface)
 * - VariantStatus enum matches the contract exactly (ready/generating/unavailable)
 * - Schema compiles under ajv with no dangling $refs
 * - package.json "files" ships both the schema and the generated types (regression
 *   guard for the packaging gap this script's sibling story, AGB-586, fixed)
 * - every types/knowledge-api/*.d.ts split file (barrel included) exists and is
 *   non-empty
 */

const fs = require('fs');
const path = require('path');
const Ajv = require('ajv');

const REQUIRED_DEFINITIONS = [
  'DiscoverIndex',
  'Knowledge',
  'ExplanationSummary',
  'ExplanationContent',
  'Block',
  'Slide',
  'Narration',
  'MediaRef',
  'BuddyBank',
];

const REQUIRED_VARIANT_STATUSES = ['ready', 'generating', 'unavailable'];
const DRAFT_07_SCHEMA_URI = 'http://json-schema.org/draft-07/schema#';

let hasErrors = false;

function logError(message) {
  console.error(`❌ ERROR: ${message}`);
  hasErrors = true;
}

function logSuccess(message) {
  console.log(`✅ ${message}`);
}

function loadJSON(filepath) {
  try {
    const content = fs.readFileSync(filepath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    logError(`Failed to parse ${filepath}: ${error.message}`);
    process.exit(1);
  }
}

function validateDefinitionsPresent(schema) {
  const definitions = schema.definitions || {};
  for (const name of REQUIRED_DEFINITIONS) {
    if (definitions[name]) {
      logSuccess(`Definition present: ${name}`);
    } else {
      logError(`Missing required definition: ${name}`);
    }
  }
}

function validateVariantStatusEnum(schema) {
  const variantStatus = (schema.definitions || {}).VariantStatus;
  if (!variantStatus || !Array.isArray(variantStatus.enum)) {
    logError('VariantStatus definition or its enum is missing');
    return;
  }

  const actual = [...variantStatus.enum].sort();
  const expected = [...REQUIRED_VARIANT_STATUSES].sort();
  const matches =
    actual.length === expected.length && actual.every((value, i) => value === expected[i]);

  if (matches) {
    logSuccess(`VariantStatus enum matches contract: ${REQUIRED_VARIANT_STATUSES.join(', ')}`);
  } else {
    logError(
      `VariantStatus enum mismatch. Expected [${expected.join(', ')}], got [${actual.join(', ')}]`
    );
  }
}

function validateAjvCompiles(schema) {
  // logger: false — the schema uses "format": "uri" for documentation purposes only;
  // we deliberately don't add ajv-formats (no runtime format validation is needed
  // here, only $ref-resolution correctness), so silence its "unknown format" notices.
  const ajv = new Ajv({ strict: false, logger: false });
  try {
    ajv.addSchema(schema, 'knowledge-api');
  } catch (error) {
    logError(`Schema failed to load into ajv: ${error.message}`);
    return;
  }

  const definitions = schema.definitions || {};
  for (const name of Object.keys(definitions)) {
    try {
      const resolved = ajv.getSchema(`knowledge-api#/definitions/${name}`);
      if (!resolved) {
        logError(`ajv could not resolve definition: ${name}`);
      }
    } catch (error) {
      logError(`ajv failed to compile definition "${name}": ${error.message}`);
    }
  }
  logSuccess(`ajv compiled all ${Object.keys(definitions).length} definitions with no dangling $refs`);
}

/**
 * AGB-672: real snippets from the pilot chapter that the contract must accept, and a few it must
 * reject (`scripts/contract-samples.json`) — so a schema change that breaks real content, or quietly
 * stops checking something, fails here rather than in a consumer.
 */
function validateSamples(schema, samples) {
  const ajv = new Ajv({ strict: false, logger: false, allErrors: true });
  ajv.addSchema(schema, 'knowledge-api');
  const check = (entry) => ajv.validate(`knowledge-api#/definitions/${entry.definition}`, entry.data);
  for (const entry of samples.valid) {
    const { id, knowledgeId, url, index } = entry.data;
    const label = `${entry.definition} ${id ?? knowledgeId ?? url ?? `#${index}`}`;
    if (check(entry)) logSuccess(`accepts ${label}`);
    else logError(`rejects valid sample ${label}: ${ajv.errorsText(ajv.errors)}`);
  }
  // Each invalid sample is otherwise valid, and must be rejected for its own field — not for some
  // unrelated mistake in the sample, which would let a real regression through unnoticed.
  const about = (error, field) =>
    error.instancePath.split('/').includes(field) || error.params?.missingProperty === field;
  for (const entry of samples.invalid) {
    if (check(entry)) logError(`accepts invalid ${entry.definition} (${entry.why})`);
    else if (!ajv.errors.some((e) => about(e, entry.field)))
      logError(`rejects ${entry.definition} (${entry.why}) but not for "${entry.field}": ${ajv.errorsText(ajv.errors)}`);
    else logSuccess(`rejects ${entry.definition} with ${entry.why}`);
  }
}

/**
 * AGB-855 AC2: nothing in the Study Jam contract implies Kannada (or any other language). The language of
 * a payload is `ExplanationContent.language`; the only place a language is listed is `styleVariants`.
 */
function validateStudyJamIsLanguageNeutral(schema) {
  const definitions = schema.definitions || {};
  const names = Object.keys(definitions).filter((n) => n.startsWith('StudyJam'));
  if (names.length === 0) {
    logError('No StudyJam definitions found (AGB-855)');
    return;
  }
  const offenders = names.filter((n) => /\b(kn|kannada|ta|te|hi)\b|"language"/i.test(JSON.stringify(definitions[n])));
  if (offenders.length) logError(`StudyJam definitions mention a language: ${offenders.join(', ')}`);
  else logSuccess(`${names.length} StudyJam definitions mention no language`);
}

/**
 * 2.22.0 (AGB-1099): examples of the activity block, mix-up matching, new-case and `tests` tags,
 * `buildsOn` and section `expectedSeconds` validate; each deliberately invalid example is rejected
 * for its own field; every older valid sample (scripts/contract-samples.json, which holds the real
 * 2.20.0 and 2.21.0 content shapes) still validates under the new schema; the schema stays free of
 * any image or photo field on an activity.
 */
function validateExamples222(schema) {
  const ajv = new Ajv({ strict: false, logger: false, allErrors: true });
  ajv.addSchema(schema, 'knowledge-api');
  const dir = path.join(__dirname, '..', 'examples', 'knowledge-api');
  const read = (file) => loadJSON(path.join(dir, file));
  const check = (definition, data) => ajv.validate(`knowledge-api#/definitions/${definition}`, data);
  const valid = {
    'block-activity.json': 'Block',
    'block-activity-unverified.json': 'Block',
    'block-qa-mixup.json': 'Block',
    'block-qa-true-false-mixup.json': 'Block',
    'block-qa-new-case.json': 'Block',
    'block-qa-number.json': 'Block',
    'knowledge-builds-on.json': 'Knowledge',
    'learning-stages.json': 'LearningStages',
  };
  for (const [file, definition] of Object.entries(valid)) {
    if (check(definition, read(file))) logSuccess(`2.22.0 example accepted: ${file}`);
    else logError(`2.22.0 example ${file} rejected: ${ajv.errorsText(ajv.errors)}`);
  }
  // invalid example -> [definition, the field it must be rejected for]
  const invalid = {
    'learning-stages-recall-with-answer.json': ['LearningStages', 'answer'],
    'activity-no-safety.json': ['Block', 'safety'],
    'activity-empty-safety.json': ['Block', 'safety'],
    'activity-one-step.json': ['Block', 'steps'],
    'activity-no-source.json': ['Block', 'source'],
    'activity-photo-field.json': ['Block', 'activity'],
    'activity-verified-without-date.json': ['Block', 'verifiedAt'],
    'activity-verified-without-name.json': ['Block', 'verifiedBy'],
    'activity-block-without-activity.json': ['Block', 'activity'],
    'qa-bad-tests.json': ['Block', 'tests'],
    'qa-mixup-id-not-string.json': ['Block', 'mixUpId'],
    'qa-mixup-negative-option.json': ['Block', 'option'],
    'qa-newcase-not-boolean.json': ['Block', 'newCase'],
    'qa-number-without-answer.json': ['Block', 'numberAnswer'],
    'qa-number-hint-key-not-number.json': ['Block', 'wrongHints'],
    'knowledge-builds-on-not-list.json': ['Knowledge', 'buildsOn'],
    'section-expected-seconds-zero.json': ['Knowledge', 'expectedSeconds'],
  };
  const onDisk = fs.readdirSync(path.join(dir, 'invalid')).filter((f) => f.endsWith('.json')).sort();
  if (JSON.stringify(onDisk) !== JSON.stringify(Object.keys(invalid).sort())) logError(`examples/knowledge-api/invalid does not match the test list: ${onDisk.join(', ')}`);
  for (const [file, [definition, field]] of Object.entries(invalid)) {
    const data = loadJSON(path.join(dir, 'invalid', file));
    if (check(definition, data)) logError(`2.22.0 invalid example ${file} was accepted`);
    else if (!ajv.errors.some((e) => e.instancePath.split('/').includes(field) || e.params?.missingProperty === field || e.params?.additionalProperty === field))
      logError(`2.22.0 invalid example ${file} rejected, but not for "${field}": ${ajv.errorsText(ajv.errors)}`);
    else logSuccess(`2.22.0 invalid example rejected for ${field}: ${file}`);
  }
  // all-optional: a plain qa, a plain callout and a Knowledge with none of the new fields stay valid
  const plain = [
    ['Block', { id: 'q1', type: 'qa', kind: 'mcq', text: 'Which?', options: ['a', 'b'], answer: 'a' }],
    ['Block', { id: 'c1', type: 'callout', variant: 'mix-up', text: 'A common mix-up.' }],
    ['Block', { id: 'q2', type: 'qa', kind: 'check', text: 'Before you start?', answer: 'Read s1.', sectionRefs: ['s1'] }],
  ];
  for (const [definition, data] of plain) {
    if (check(definition, data)) logSuccess(`older shape still valid: ${data.id}`);
    else logError(`older shape ${data.id} rejected: ${ajv.errorsText(ajv.errors)}`);
  }
  for (const t of ['gets-it', 'remembers', 'can-use']) {
    if (!check('QuestionTest', t)) logError(`QuestionTest rejects ${t}`);
  }
  if (check('QuestionTest', 'understands')) logError('QuestionTest accepts an unknown value');
  const activityProps = Object.keys(schema.definitions.Activity.properties);
  const photoLike = activityProps.filter((p) => /image|photo|picture|media|child|video/i.test(p));
  if (photoLike.length) logError(`Activity has image-like fields: ${photoLike.join(', ')}`);
  else logSuccess('Activity has no image, photo or child field');
}

function validatePackageFilesAllowlist(packageJson) {
  const files = packageJson.files || [];
  const required = ['knowledge-api.schema.json', 'types/knowledge-api', 'examples/knowledge-api'];

  for (const entry of required) {
    if (files.includes(entry)) {
      logSuccess(`package.json "files" includes ${entry}`);
    } else {
      logError(
        `package.json "files" is missing "${entry}" — the published npm tarball will silently omit it (this is the exact regression AGB-586 fixed)`
      );
    }
  }
}

function validateGeneratedTypesExist(typesDir) {
  if (!fs.existsSync(typesDir)) {
    logError(`Generated types directory not found: ${typesDir}. Run "npm run generate:types".`);
    return;
  }
  const files = fs.readdirSync(typesDir).filter((f) => f.endsWith('.d.ts'));
  if (files.length === 0) {
    logError(`Generated types directory has no .d.ts files: ${typesDir}. Run "npm run generate:types".`);
    return;
  }
  if (!files.includes('index.d.ts')) {
    logError(`Generated types directory is missing its barrel index.d.ts: ${typesDir}`);
    return;
  }

  let allNonEmpty = true;
  for (const file of files) {
    const stats = fs.statSync(path.join(typesDir, file));
    if (stats.size === 0) {
      logError(`Generated types file is empty: ${file}`);
      allNonEmpty = false;
    }
  }
  if (allNonEmpty) {
    logSuccess(`Generated types split present and non-empty (${files.length} files: ${files.sort().join(', ')})`);
  }
}

/** 2.32.0 (AGB-1196): the college block fields and the textbook style. Additive: a block without them is still valid. */
function validateCollege232(schema) {
  const ajv = new Ajv({ strict: false, logger: false, allErrors: true });
  ajv.addSchema(schema, 'knowledge-api');
  const block = (b) => ajv.validate('knowledge-api#/definitions/Block', b);
  const style = (v) => ajv.validate('knowledge-api#/definitions/StyleId', v);
  const example = loadJSON(path.join(__dirname, '..', 'examples', 'knowledge-api', 'block-college-part.json'));
  if (block(example)) logSuccess('2.32.0 example accepted: block-college-part.json');
  else logError(`2.32.0 example block-college-part.json rejected: ${ajv.errorsText(ajv.errors)}`);
  for (const part of ['why', 'explain', 'example', 'check', 'try', 'exam', 'work', 'idea']) {
    if (!block({ id: 'b1', type: 'paragraph', text: 'x', part })) logError(`2.32.0: part ${part} rejected`);
  }
  if (block({ id: 'b1', type: 'paragraph', text: 'x' })) logSuccess('2.32.0: a block without part and added is still valid');
  else logError('2.32.0: a plain block was rejected');
  if (block({ id: 'b1', type: 'paragraph', text: 'x', part: 'use' })) logError('2.32.0: an unknown part was accepted');
  if (block({ id: 'b1', type: 'paragraph', text: 'x', added: 'yes' })) logError('2.32.0: added must be a boolean');
  if (style('textbook') && ['simple', 'favorite-teacher', 'professional', 'friend'].every(style) && !style('textbooks')) logSuccess('2.32.0: style textbook added; the four earlier styles unchanged');
  else logError('2.32.0: StyleId is wrong');
}

/** 2.33.0 (AGB-1206): the published `exam-prep.json` sidecar of a college lesson. Additive: a new definition, nothing else changes. */
function validateExamPrep233(schema) {
  const ajv = new Ajv({ strict: false, logger: false, allErrors: true });
  ajv.addSchema(schema, 'knowledge-api');
  const ok = (d) => ajv.validate('knowledge-api#/definitions/ExamPrep', d);
  const example = loadJSON(path.join(__dirname, '..', 'examples', 'knowledge-api', 'exam-prep.json'));
  if (ok(example)) logSuccess('2.33.0 example accepted: exam-prep.json');
  else logError(`2.33.0 example exam-prep.json rejected: ${ajv.errorsText(ajv.errors)}`);
  const base = () => JSON.parse(JSON.stringify(example));
  const mutate = (label, fn) => {
    const d = base();
    fn(d);
    if (ok(d)) logError(`2.33.0: ${label} was accepted`);
    else logSuccess(`2.33.0: rejects ${label}`);
  };
  mutate('an unknown top-level key', (d) => { d.extra = 1; });
  mutate('a missing revisionSheet', (d) => { delete d.revisionSheet; });
  mutate('a missing markAnswers', (d) => { delete d.markAnswers; });
  mutate('an unknown language', (d) => { d.language = 'xx'; });
  mutate('a 4-mark answer', (d) => { d.markAnswers.answers[0] = { id: 'ma-4', marks: 4, text: 'x' }; });
  mutate('an answer id that is not ma-<marks>', (d) => { d.markAnswers.answers[0].id = 'answer-1'; });
  mutate('an empty answers list', (d) => { d.markAnswers.answers = []; });
  mutate('a term with no definition', (d) => { delete d.revisionSheet.terms[0].definition; });
  mutate('a page number of 0', (d) => { d.revisionSheet.terms[0].pages = [0]; });
  mutate('added: false (present only when true)', (d) => { d.markAnswers.answers[2].added = false; });
  mutate('a table with no blockId', (d) => { delete d.revisionSheet.tables[0].blockId; });
  mutate('a point with no sectionId', (d) => { delete d.revisionSheet.points[0].sectionId; });
  mutate('an outline step with 0 marks', (d) => { d.markAnswers.answers[1].outline[0].marks = 0; });
  const minimal = { knowledgeId: 'k', language: 'kn', revisionSheet: { terms: [], tables: [], points: [] }, markAnswers: { topic: 't', question: 'q', answers: [{ id: 'ma-3', marks: 3, text: 'x' }] } };
  if (ok(minimal)) logSuccess('2.33.0: a sheet with no terms and a single 3-mark answer is valid (answers ordered 1,2,3,5 and only those present)');
  else logError(`2.33.0: a minimal exam-prep was rejected: ${ajv.errorsText(ajv.errors)}`);
}

/** 2.35.0 (AGB-1228): a Study Jam chapter may carry audience `adult` (college or adult lessons). Additive: `professional` stays valid. */
function validateStudyJamAdult235(schema) {
  const ajv = new Ajv({ strict: false, logger: false, allErrors: true });
  ajv.addSchema(schema, 'knowledge-api');
  const ok = (d) => ajv.validate('knowledge-api#/definitions/ExplanationContent', d);
  const example = loadJSON(path.join(__dirname, '..', 'examples', 'knowledge-api', 'explanation-content-studyjam-adult.json'));
  if (ok(example)) logSuccess('2.35.0 example accepted: explanation-content-studyjam-adult.json');
  else logError(`2.35.0 example explanation-content-studyjam-adult.json rejected: ${ajv.errorsText(ajv.errors)}`);
  const withAudience = (a) => {
    const d = JSON.parse(JSON.stringify(example));
    if (a === undefined) delete d.studyJam.chapter.audience;
    else d.studyJam.chapter.audience = a;
    return d;
  };
  if (example.studyJam.chapter.audience !== 'adult') logError('2.35.0: the example must be an adult Study Jam');
  if (ok(withAudience('professional'))) logSuccess('2.35.0: audience professional is still valid');
  else logError('2.35.0: audience professional was rejected');
  if (ok(withAudience(undefined))) logSuccess('2.35.0: a chapter with no audience is still valid');
  else logError('2.35.0: a chapter with no audience was rejected');
  // the choice activities of a college Study Jam are tagged what / which as well as predict, evidence, why, connect
  const choice = (d) => d.studyJam.sections.flatMap((x) => x.exchanges).map((x) => x.act).find((a) => a && a.type === 'choice');
  for (const kind of ['predict', 'evidence', 'why', 'connect', 'what', 'which']) {
    const d = withAudience('adult');
    choice(d).kind = kind;
    if (!ok(d)) logError(`2.35.0: choice kind ${kind} was rejected: ${ajv.errorsText(ajv.errors)}`);
  }
  const badKind = withAudience('adult');
  choice(badKind).kind = 'who';
  if (ok(badKind)) logError('2.35.0: an unknown choice kind was accepted');
  else logSuccess('2.35.0: choice kinds what and which accepted; an unknown kind is rejected');
  for (const bad of ['child', 'Adult', '']) {
    if (ok(withAudience(bad))) logError(`2.35.0: audience ${JSON.stringify(bad)} was accepted`);
    else logSuccess(`2.35.0: rejects audience ${JSON.stringify(bad)}`);
  }
}

function validateKnowledgeApiSchema() {
  const schemaPath = path.join(__dirname, '..', 'knowledge-api.schema.json');
  const packageJsonPath = path.join(__dirname, '..', 'package.json');
  const typesPath = path.join(__dirname, '..', 'types', 'knowledge-api');

  console.log('🔍 Validating knowledge-api.schema.json...\n');

  const schema = loadJSON(schemaPath);
  const packageJson = loadJSON(packageJsonPath);

  logSuccess('JSON syntax is valid');

  if (schema.$schema === DRAFT_07_SCHEMA_URI) {
    logSuccess('$schema is draft-07');
  } else {
    logError(`$schema must be "${DRAFT_07_SCHEMA_URI}", got "${schema.$schema}"`);
  }

  validateDefinitionsPresent(schema);
  validateVariantStatusEnum(schema);
  validateAjvCompiles(schema);
  validateSamples(schema, loadJSON(path.join(__dirname, 'contract-samples.json')));
  validateStudyJamIsLanguageNeutral(schema);
  validateExamples222(schema);
  validateCollege232(schema);
  validateExamPrep233(schema);
  validateStudyJamAdult235(schema);
  validatePackageFilesAllowlist(packageJson);
  validateGeneratedTypesExist(typesPath);

  if (hasErrors) {
    console.log('\n❌ Validation FAILED\n');
    process.exit(1);
  } else {
    console.log('\n✅ All validations PASSED\n');
    process.exit(0);
  }
}

validateKnowledgeApiSchema();
