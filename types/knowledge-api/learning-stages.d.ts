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
import type { Activity } from './content-blocks';

/**
 * 2.42.0 (AGB-1551): authored Recall, Rewind and Apply content of one chapter in one language. A layer over the lesson: no learner data, no progress model. `status: draft` content is not reviewed and readers must not show it to learners.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "LearningStages".
 */
export interface LearningStages {
  schema: 1;
  knowledgeId: string;
  language: LanguageCode;
  status: 'draft' | 'reviewed';
  recall: LearningRecallPrompt[];
  rewind: LearningRewindConcept[];
  apply: Activity[];
}
/**
 * 2.42.0 (AGB-1551): one open question the learner answers in their own words before the lesson is reopened. It deliberately has no answer, hint or lesson-text field.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "LearningRecallPrompt".
 */
export interface LearningRecallPrompt {
  id: string;
  sectionId: string;
  question: string;
}
/**
 * 2.42.0 (AGB-1551): one concept of a section and the block where it is explained, so a learner goes back to that place only. `label` names the concept without answering it.
 *
 * This interface was referenced by `GnanoraKnowledgeAPIContract`'s JSON-Schema
 * via the `definition` "LearningRewindConcept".
 */
export interface LearningRewindConcept {
  id: string;
  sectionId: string;
  blockId: string;
  label: string;
}
