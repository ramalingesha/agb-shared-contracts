/**
 * AUTO-GENERATED — do not edit by hand.
 * Generated from knowledge-api.schema.json by scripts/generate-knowledge-types.js.
 * Run `npm run generate:types` after changing the schema, then commit the result.
 * Source of truth: Confluence UPDS -> Knowledge Platform -> K3.
 *
 * One file of the types/knowledge-api/ split — import from the package root
 * (`@ramalingesha/shared-contracts/types/knowledge-api`, i.e. this directory's
 * index.d.ts barrel) rather than from an individual file.
 */

/**
 * BCP-47 primary subtag. The set is configuration, not a product limit.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "LanguageCode".
 */
export type LanguageCode = 'en' | 'kn' | 'hi' | 'ta' | 'te';
/**
 * A derived text Explanation. Redefined per AGB-649 — four voice/register options (Simple, Favorite Teacher, Professional/Domain Expert, Friend), documented in gnanora-content's README. Applies to master content only (G4 Part 3). 2.32.0 (AGB-1196): `textbook` is the book's own wording, read as it is (a college template's style); no other template makes it.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "StyleId".
 */
export type StyleId = 'simple' | 'favorite-teacher' | 'professional' | 'friend' | 'textbook';
/**
 * G2. Every form carries a text spine (G3/D35).
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExplanationForm".
 */
export type ExplanationForm = 'text' | 'presentation' | 'video' | 'audio';
/**
 * G2. Only `master` may be style-derived (G4 Part 3).
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExplanationOrigin".
 */
export type ExplanationOrigin = 'master' | 'derived' | 'contributed';
/**
 * How this Explanation maps onto the master structure, and therefore how reading position survives a switch (G3/D36).
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "Anchoring".
 */
export type Anchoring = 'full' | 'sectioned' | 'whole';
/**
 * Drives the calm inline generating state in G7. Adapters MUST be able to return every value — a mock that only returns `ready` hides a required UI state.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "VariantStatus".
 */
export type VariantStatus = 'ready' | 'generating' | 'unavailable';
/**
 * Set per Explanation, not per Knowledge (G5/D40).
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "Visibility".
 */
export type Visibility = 'private' | 'circle' | 'public';
/**
 * `activity` (2.22.0, AGB-1099): a hands-on home activity card, carried in the block's `activity` object. An older reader that does not know the type must ignore or hide the block (not yet verified in the reader, see the 2.22.0 changelog).
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "BlockType".
 */
export type BlockType =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'listItem'
  | 'quote'
  | 'image'
  | 'table'
  | 'divider'
  | 'reference'
  | 'example'
  | 'callout'
  | 'qa'
  | 'takeaways'
  | 'code'
  | 'activity';
/**
 * What a `callout` block is (AGB-672). `did-you-know`: a surprising fact. `book-note`: the source book's words kept as they are, with what is more accurate (never a silent fix). `mix-up`: a common misunderstanding and the correction. `another-way`: an everyday comparison for a hard idea. `example`: a worked example. The app shows the label for the variant; the text itself is plain. `summary` (AGB-720): a section's Quick-track "In one breath" summary. `pattern` (AGB-720): a pattern card (intent, use when, smell, avoid when, as text); its template code is the `code` block that follows.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "CalloutVariant".
 */
export type CalloutVariant =
  'did-you-know' | 'book-note' | 'mix-up' | 'another-way' | 'example' | 'summary' | 'pattern';
/**
 * What a `qa` block asks for (AGB-672). `number` (2.41.0, AGB-1442): the learner types a number, checked exactly against `numberAnswer`; `answer` is still the model answer in words. `check`: a 'Before you start' question whose answer says where to read if unsure. `explain-back`: the learner explains it in their own words, with `listenFor` as the checklist. The rest follow the source book's question types. Absent: an in-section practice question.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "QaKind".
 */
export type QaKind =
  | 'check'
  | 'explain-back'
  | 'mcq'
  | 'odd-one-out'
  | 'fill-blank'
  | 'true-false'
  | 'short'
  | 'long'
  | 'activity'
  | 'personal'
  | 'number';
/**
 * Who a block is for (AGB-672). `parent`: the parent guide, shown in the parent view. `trainer` (AGB-720): lecturer-only notes, such as a slide's "Watch for" or a trainer guide. Both are hidden from learners. Absent means `learner`.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "Audience".
 */
export type Audience = 'learner' | 'parent' | 'trainer';
/**
 * How far into a lesson a block goes (AGB-720). `deep`: shown only in the Deep-dive track. Absent means `core`, shown in every track.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "Depth".
 */
export type Depth = 'core' | 'deep';
/**
 * Which device class a media rendition is made for (AGB-672), so a player can pick the right one.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "RenditionQuality".
 */
export type RenditionQuality = 'phone' | 'tablet' | 'desktop';
/**
 * 2.22.0 (AGB-1099): what a question tests, in the ladder's words. `gets-it` feeds step 3, `remembers` feeds step 5 (asked again after a gap), `can-use` feeds step 6. Content tag only: the progress service does not read it yet.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "QuestionTest".
 */
export type QuestionTest = 'gets-it' | 'remembers' | 'can-use';
