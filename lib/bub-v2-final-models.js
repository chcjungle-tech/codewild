export function finalV2Definitions({ runFields, integer, requiredString, Schema }) {
  const collection = (fields, index) => ({ fields: { ...runFields, ...fields }, indexes: index._id ? [] : [[{ cohortId: 1, runId: 1, ...index }, { unique: true }]] });
  const date = { type: Date, required: true }, mixed = Schema.Types.Mixed;
  const event = () => collection({ actorId: requiredString, userId: String, groupId: String, requestId: requiredString, action: requiredString, payloadHash: requiredString, receipt: mixed, reason: String, at: date }, { actorId: 1, requestId: 1 });
  return {
    BubV2QuestRelease: collection({ testingOnly:Boolean, groupId: requiredString, at: date, actorId: requiredString, publicEntryId: String }, { groupId: 1 }),
    BubV2QuestEntry: collection({ userId: requiredString, groupId: requiredString, kind: { ...requiredString, enum: ["HELP", "COMPETITION"] }, text: requiredString, publicConsent: Boolean, state: { ...requiredString, enum: ["PENDING", "GOOD", "NOT_GOOD"] }, judgmentVersion: integer, at: date, judgedAt: Date, judgedBy: String }, { _id: 1 }),
    BubV2QuestReply: collection({ entryId: requiredString, userId: requiredString, groupId: requiredString, text: requiredString, actorId: requiredString, at: date }, { _id: 1 }),
    BubV2QuestEvent: event(),
    BubV2CompletionGroup: collection({ testingOnly:Boolean, groupId: requiredString, eodAt: Date, eodBy: String, closedAt: Date, closedBy: String }, { groupId: 1 }),
    BubV2Eod: collection({ userId: requiredString, groupId: requiredString, draftVersion: integer, data: mixed, submittedAt: Date, submittedHash: String }, { userId: 1 }),
    BubV2CompletionPolicy: collection({ policyVersion: integer, state: { ...requiredString, enum: ["DRAFT", "APPROVED"] }, frozen: Boolean, approval: mixed }, {}),
    BubV2CompletionPolicyRevision: collection({ policyVersion: integer, data: { type: mixed, required: true }, payloadHash: requiredString, actorId: requiredString, at: date }, { policyVersion: 1 }),
    BubV2Assessment: collection({ userId: requiredString, groupId: requiredString, assessmentVersion: integer, policyVersion: integer, state: { ...requiredString, enum: ["DRAFT", "APPROVED"] }, submissionId: requiredString, approvedAt: Date, approvedBy: String }, { userId: 1 }),
    BubV2AssessmentRevision: collection({ userId: requiredString, assessmentVersion: integer, policyVersion: integer, submissionId: requiredString, data: mixed, actorId: requiredString, at: date, reason: requiredString }, { userId: 1, assessmentVersion: 1 }),
    BubV2EvidenceNote: collection({ userId: requiredString, groupId: requiredString, text: requiredString, actorId: requiredString, at: date }, { _id: 1 }),
    BubV2Mastery: collection({ userId: requiredString, groupId: requiredString, itemId: requiredString, evidenceId: requiredString, revision: integer, mastered: Boolean, reason: requiredString, actorId: requiredString, at: date }, { userId: 1, itemId: 1, revision: 1 }),
    BubV2RewardState: collection({ userId: requiredString, asset: requiredString, key: requiredString, amount: integer, revision: integer, policyVersion: integer, evidenceId: String }, { userId: 1, asset: 1, key: 1 }),
    BubV2ExplorationEvidence: collection({ userId: requiredString, groupId: requiredString, itemId: requiredString, text: requiredString, at: date }, { userId: 1, itemId: 1 }),
    BubV2CompletionEvent: event(),
  };
}
