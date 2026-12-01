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

import type { LanguageCode } from './primitives';

/**
 * 2.33.0 (AGB-1206). A college lesson's exam preparation for one language: the unit's revision sheet and one topic answered at 1, 2, 3 and 5 marks. Published as its own file next to the lesson (`knowledge/{knowledgeId}/{language}/exam-prep.json`) and served by content-access like any other file of the lesson; only the entries the teacher approved are in it. A lesson with no unit material has no such file (and the app shows nothing for it). Not part of `ExplanationContent`: it is never inside a style file.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExamPrep".
 */
export interface ExamPrep {
  /**
   * The lesson's id.
   */
  knowledgeId: string;
  language: LanguageCode;
  revisionSheet: ExamPrepRevisionSheet;
  markAnswers: ExamPrepMarkAnswers;
}
/**
 * The unit's terms with the book's definitions, its tables and the points to remember. Any list may be empty (a unit without tables has none).
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExamPrepRevisionSheet".
 */
export interface ExamPrepRevisionSheet {
  terms: ExamPrepTerm[];
  tables: ExamPrepTable[];
  points: ExamPrepPoint[];
}
/**
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExamPrepTerm".
 */
export interface ExamPrepTerm {
  /**
   * `rs-t1`, `rs-t2`, ... in sheet order.
   */
  id: string;
  term: string;
  /**
   * The book's definition (or the master's defining sentence).
   */
  definition: string;
  /**
   * The scan pages of the book item the definition comes from, when known. Absent when unknown.
   */
  pages?: number[];
}
/**
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExamPrepTable".
 */
export interface ExamPrepTable {
  /**
   * `rs-tb1`, ... in sheet order.
   */
  id: string;
  /**
   * The `table` block of the lesson the Reader shows.
   */
  blockId: string;
}
/**
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExamPrepPoint".
 */
export interface ExamPrepPoint {
  /**
   * `rs-p1`, ... in sheet order.
   */
  id: string;
  /**
   * The concept (teaching section) the point belongs to.
   */
  sectionId: string;
  text: string;
  /**
   * The block of the lesson the point comes from.
   */
  blockId: string;
}
/**
 * One topic of the unit, asked once and answered at 1, 2, 3 and 5 marks.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExamPrepMarkAnswers".
 */
export interface ExamPrepMarkAnswers {
  topic: string;
  question: string;
  /**
   * Ordered 1, 2, 3, 5 marks, and only the answers that are published.
   *
   * @minItems 1
   */
  answers: [ExamPrepAnswer, ...ExamPrepAnswer[]];
}
/**
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExamPrepAnswer".
 */
export interface ExamPrepAnswer {
  /**
   * `ma-<marks>`.
   */
  id: string;
  marks: 1 | 2 | 3 | 5;
  text: string;
  /**
   * The marking outline: its steps' marks add up to `marks`. Absent when the answer has none.
   */
  outline?: ExamPrepOutlineStep[];
  /**
   * Present only when true: the answer is not from the textbook and the teacher approved it as an addition.
   */
  added?: true;
}
/**
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "ExamPrepOutlineStep".
 */
export interface ExamPrepOutlineStep {
  step: string;
  marks: number;
}
