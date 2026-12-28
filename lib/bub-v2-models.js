import mongoose from "mongoose";
import { registerModel } from "./model-registry.js";
import { connect } from "./db.js";
import { collegeContext } from "./college-context.js";
import { finalV2Definitions } from "./bub-v2-final-models.js";
import {
  BUB_V2_PROGRAMME, BUB_V2_POLICIES,
} from "./bub-v2-policy.js";

const { Schema } = mongoose;
const requiredString = { type: String, required: true };
const integer = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
const policyFields = Object.fromEntries(Object.entries(BUB_V2_POLICIES).map(([key, value]) =>
  [key, { ...requiredString, enum: [value] }]));
const common = {
  _id: requiredString,
  cohortId: requiredString,
  programmeId: { ...requiredString, enum: [BUB_V2_PROGRAMME] },
  programmeVersion: { type: Number, required: true, enum: [2] },
};
const runFields = { ...common, runId: requiredString };
const definitions = {
  BubV2InboxRead: {
    fields: {...runFields,userId:requiredString,messageId:requiredString,readAt:{type:Date,required:true}},
    indexes: [[{cohortId:1,runId:1,userId:1,messageId:1},{unique:true}]],
  },
  BubV2StageProgress: {
    fields: {...runFields,userId:requiredString,groupId:requiredString,stage:{...requiredString,enum:['DISCUSSION','PRACTICE_1','PRACTICE_2']},
      contentVersion:integer,packVersion:integer,actorId:requiredString,requestId:requiredString,text:requiredString,
      exampleId:String,publicationKey:String,publication:Schema.Types.Mixed,evidenceIds:[String],completedAt:{type:Date,required:true}},
    indexes: [[{cohortId:1,runId:1,userId:1,stage:1},{unique:true}]],
  },
  BubV2AdvanceRelease: {
    fields: {...runFields,groupId:requiredString,stage:requiredString,contentVersion:integer,packVersion:Number,actorId:requiredString,authorizedAt:{type:Date,required:true}},
    indexes: [[{cohortId:1,runId:1,groupId:1,stage:1},{unique:true}]],
  },
  BubV2AdvanceEvent: {
    fields: {...runFields,actorId:requiredString,requestId:requiredString,payloadHash:requiredString,receipt:Schema.Types.Mixed,at:{type:Date,required:true}},
    indexes: [[{cohortId:1,runId:1,actorId:1,requestId:1},{unique:true}]],
  },
  ...finalV2Definitions({ runFields, integer, requiredString, Schema }),
  BubV2GenreChoices: {
    fields: { ...runFields, contentVersion: integer, groupId: requiredString, bankVersion: requiredString,
      revision: integer, offers: { type: [Schema.Types.Mixed], default: [] }, claims: { type: [Schema.Types.Mixed], default: [] } },
    indexes: [[{ cohortId: 1, runId: 1, contentVersion: 1, groupId: 1 }, { unique: true }]],
  },
  BubV2DailyPack: {
    fields: { ...runFields, packVersion: integer, state: { ...requiredString, enum: ["DRAFT", "APPROVED", "RELEASED"] }, approval: Schema.Types.Mixed },
    indexes: [[{ cohortId: 1, runId: 1 }, { unique: true }]],
  },
  BubV2Demo: {
    fields: {...runFields,packVersion:integer,groupId:requiredString,exampleId:requiredString,revision:integer,draft:Schema.Types.Mixed,shared:Schema.Types.Mixed,startedAt:Date,startedBy:String,finishedAt:Date,finishedBy:String,savedAt:Date},
    indexes: [[{cohortId:1,runId:1,packVersion:1,groupId:1,exampleId:1},{unique:true}]],
  },
  BubV2TeachingDemo: {
    fields:{...runFields,packVersion:integer,ownerId:requiredString,exampleId:requiredString,revision:integer,draft:Schema.Types.Mixed,shared:Schema.Types.Mixed,publications:{type:[Schema.Types.Mixed],default:[]},startedAt:Date,finishedAt:Date,savedAt:Date},
    indexes:[[{cohortId:1,runId:1,packVersion:1,ownerId:1,exampleId:1},{unique:true}]],
  },
  BubV2TeachingEvent: {
    fields:{...runFields,actorId:requiredString,requestId:requiredString,action:requiredString,payloadHash:requiredString,receipt:Schema.Types.Mixed,snapshot:Schema.Types.Mixed,at:{type:Date,required:true}},
    indexes:[[{cohortId:1,runId:1,actorId:1,requestId:1},{unique:true}]],
  },
  BubV2DemoEvent: {
    fields: {...runFields,actorId:requiredString,groupId:requiredString,requestId:requiredString,action:requiredString,payloadHash:requiredString,receipt:Schema.Types.Mixed,snapshot:Schema.Types.Mixed,at:{type:Date,required:true}},
    indexes: [[{cohortId:1,runId:1,actorId:1,requestId:1},{unique:true}]],
  },
  BubV2DailyContent: {
    fields: { ...runFields, packVersion: integer, content: { type: Schema.Types.Mixed, required: true }, payloadHash: requiredString, actorId: requiredString, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, packVersion: 1 }, { unique: true }]],
  },
  BubV2DailyRelease: {
    fields: { ...runFields, testingOnly:Boolean, packVersion: integer, groupId: requiredString, stage: { ...requiredString, enum: ["EXAMPLE_1", "EXAMPLE_2", "QUIZ"] }, actorId: requiredString, at: { type: Date, required: true }, deadline: Date },
    indexes: [[{ cohortId: 1, runId: 1, groupId: 1, stage: 1 }, { unique: true }]],
  },
  BubV2DailySession: {
    fields: { ...runFields, userId: requiredString, groupId: requiredString, tokenHash: requiredString, code: requiredString, authVersion: integer,
      state: { ...requiredString, enum: ["REQUESTED", "APPROVED", "REVOKED"] }, requestedAt: { type: Date, required: true }, approvedAt: Date, approvedBy: String, revokedAt: Date, revokedBy: String },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1, tokenHash: 1 }, { unique: true }]],
  },
  BubV2DailyAttempt: {
    fields: { ...runFields, packVersion: integer, userId: requiredString, groupId: requiredString, releaseId: requiredString, policy: requiredString,
      startedAt: { type: Date, required: true }, deadline: { type: Date, required: true }, draftVersion: integer, answers: Schema.Types.Mixed, savedAt: Date,
      submittedAt: Date, submissionId: String, submissionHash: String, reviewVersion: integer },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1 }, { unique: true }]],
  },
  BubV2DailyRevision: {
    fields: { ...runFields, packVersion: integer, userId: requiredString, groupId: requiredString, revision: integer,
      kind: { ...requiredString, enum: ["DRAFT", "SUBMISSION"] }, answers: { type: Schema.Types.Mixed, required: true }, provisional: Schema.Types.Mixed, payloadHash: requiredString, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1, revision: 1 }, { unique: true }]],
  },
  BubV2DailyReview: {
    fields: { ...runFields, userId: requiredString, groupId: requiredString, submissionId: String, questionId: String, revision: integer,
      kind: { ...requiredString, enum: ["ANSWER", "EXPIRY"] }, verdict: { ...requiredString, enum: ["CORRECT", "INCORRECT", "NOTE"] },
      reason: requiredString, actorId: requiredString, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1, revision: 1 }, { unique: true }]],
  },
  BubV2DailyEvent: {
    fields: { ...runFields, actorId: requiredString, userId: String, groupId: String, requestId: requiredString, action: requiredString,
      payloadHash: requiredString, receipt: Schema.Types.Mixed, reason: String, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, actorId: 1, requestId: 1 }, { unique: true }]],
  },
  BubV2ForestPack: {
    fields: { ...runFields, packVersion: integer, state: { ...requiredString, enum: ["DRAFT", "APPROVED", "RELEASED"] }, approval: Schema.Types.Mixed },
    indexes: [[{ cohortId: 1, runId: 1 }, { unique: true }]],
  },
  BubV2ForestContent: {
    fields: { ...runFields, packVersion: integer, content: { type: Schema.Types.Mixed, required: true }, payloadHash: requiredString, actorId: requiredString, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, packVersion: 1 }, { unique: true }]],
  },
  BubV2ForestRelease: {
    fields: { ...runFields, testingOnly:Boolean, packVersion: integer, groupId: requiredString, stage: { ...requiredString, enum: ["FOREST", "CONNECTION", "DISCUSSION"] }, actorId: requiredString, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, groupId: 1, stage: 1 }, { unique: true }]],
  },
  BubV2ForestResponse: {
    fields: { ...runFields, packVersion: integer, userId: requiredString, groupId: requiredString, activity: { ...requiredString, enum: ["NETWORK", "CACHE", "CONNECTION"] },
      draftVersion: integer, draft: String, draftKind: String, originalId: String, originalText: String, originalAt: Date, latestRevisionId: String, latestRevisionText: String, latestRevisionAt: Date },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1, activity: 1 }, { unique: true }]],
  },
  BubV2ForestEvidence: {
    fields: { ...runFields, packVersion: integer, userId: requiredString, groupId: requiredString, activity: requiredString,
      kind: { ...requiredString, enum: ["DRAFT", "ORIGINAL", "SUPPORTED", "FEEDBACK"] }, text: { type: String, default: "" }, evidenceId: String, actorId: requiredString, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1, activity: 1, at: 1 }, {}]],
  },
  BubV2ForestDiscovery: {
    fields: { ...runFields, packVersion: integer, userId: requiredString, groupId: requiredString, itemId: requiredString, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1, itemId: 1 }, { unique: true }]],
  },
  BubV2ForestEvent: {
    fields: { ...runFields, packVersion: integer, contentVersion: integer, actorId: requiredString, userId: String, groupId: String, requestId: requiredString,
      action: requiredString, payloadHash: requiredString, receipt: Schema.Types.Mixed, reason: String, at: { type: Date, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, actorId: 1, requestId: 1 }, { unique: true }]],
  },
  BubV2DiscoveryAttempt: {
    fields: {
      ...runFields, userId: requiredString, groupId: requiredString, contentVersion: integer,
      policy: requiredString, genreId: requiredString, choiceVersion: integer, changesUsed: integer,
      missionAckAt: Date, freshChatDeclaredAt: Date, startedAt: Date, deadline: Date,
      scenario: Schema.Types.Mixed, questionChosenAt: Date, bankVersion: String, draftVersion: integer, draft: Schema.Types.Mixed, reviewVersion: integer,
      submittedAt: Date, submissionId: String, submissionHash: String,
    },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1 }, { unique: true }]],
  },
  BubV2DiscoveryRevision: {
    fields: {
      ...runFields, userId: requiredString, contentVersion: integer, revision: integer,
      kind: { ...requiredString, enum: ["DRAFT", "SUBMISSION"] },
      data: { type: Schema.Types.Mixed, required: true }, payloadHash: requiredString, at: { type: Date, required: true },
    },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1, revision: 1 }, { unique: true }]],
  },
  BubV2DiscoveryEvent: {
    fields: {
      ...runFields, userId: requiredString, actorId: requiredString, requestId: requiredString,
      action: requiredString, payloadHash: requiredString, details: Schema.Types.Mixed,
      receipt: Schema.Types.Mixed, at: { type: Date, required: true },
    },
    indexes: [[{ cohortId: 1, runId: 1, actorId: 1, requestId: 1 }, { unique: true }]],
  },
  BubV2DiscoveryReview: {
    fields: {
      ...runFields, userId: requiredString, submissionId: requiredString, requestId: requiredString, revision: integer,
      verdict: { ...requiredString, enum: ["USABLE", "INACCESSIBLE", "NEEDS_CLARIFICATION"] },
      reason: requiredString, actorId: requiredString, at: { type: Date, required: true },
    },
    indexes: [[{ cohortId: 1, runId: 1, requestId: 1 }, { unique: true }]],
  },
  BubV2Day: {
    fields: {
      ...runFields, state: { ...requiredString, enum: ["DRAFT", "APPROVED", "OPEN", "CLOSED"] },
      contentVersion: integer, fence: { type: Number, default: 0 },
      approval: Schema.Types.Mixed, openedAt: Date, openedBy: String, sod: Schema.Types.Mixed,
      testingOpened:Boolean,testingSod:Boolean,
    },
    indexes: [[{ cohortId: 1, runId: 1 }, { unique: true }]],
  },
  BubV2ContentRevision: {
    fields: {
      ...runFields, contentVersion: integer, content: { type: Schema.Types.Mixed, required: true },
      contentHash: requiredString, savedBy: requiredString, savedAt: { type: Date, required: true },
    },
    indexes: [[{ cohortId: 1, runId: 1, contentVersion: 1 }, { unique: true }]],
  },
  BubV2LearnerDay: {
    fields: {
      ...runFields, userId: requiredString, groupId: requiredString, contentVersion: integer,
      clockAt: Date, handbookViewedAt: Date, handbookAckAt: Date,
      sodViewedAt: Date, sodAckAt: Date, sodReleaseId: String,
    },
    indexes: [[{ cohortId: 1, runId: 1, userId: 1 }, { unique: true }]],
  },
  BubV2DayEvent: {
    fields: {
      ...runFields, eventKey: requiredString, action: requiredString, actorId: requiredString,
      userId: String, contentVersion: integer, at: { type: Date, required: true },
      reason: String, issueId: String,
    },
    indexes: [[{ cohortId: 1, runId: 1, eventKey: 1 }, { unique: true }]],
  },
  BubV2InductionIssue: {
    fields: {
      ...runFields, userId: requiredString, groupId: requiredString, requestId: requiredString,
      contentVersion: integer, status: { ...requiredString, enum: ["OPEN", "RESOLVED"] },
      reason: requiredString, openedBy: requiredString, openedAt: { type: Date, required: true },
      resolution: String, resolvedBy: String, resolvedAt: Date,
    },
    indexes: [[{ cohortId: 1, runId: 1, requestId: 1 }, { unique: true }]],
  },
  BubV2Run: {
    fields: {
      ...common, key: requiredString, name: requiredString,
      state: { ...requiredString, enum: ["PREPARED", "DELETED"] },
      lifecycleFence: {type:Number,min:0,default:0,validate:Number.isSafeInteger},
      rosterMode: {type:String,enum:["SESSION"]},
      // Intentionally no default: legacy sessions cannot inherit advance release.
      timingPolicy: {type:String,enum:["scheduled-player-openings-v1"]},
      testingTime: Schema.Types.Mixed,
      // No schema default: existing runs must keep their original empty draft.
      gamerCodeDefault: {type:String,maxlength:8000},
      sodDefault: {type:String,maxlength:4000},
      forestPromptDefaults: Schema.Types.Mixed,
      forestDiscussionDefault: {type:String,maxlength:6000},
      deletedAt: Date, deletedBy: String, deletionReason: String,
      policies: policyFields, preparationHash: requiredString,
      genres: [{ _id: false, id: requiredString, name: requiredString }],
      createdBy: requiredString, createdAt: { type: Date, required: true },
    },
    indexes: [[{ cohortId: 1, programmeId: 1, key: 1 }, { unique: true }]],
  },
  BubV2Enrollment: {
    fields: {
      ...runFields, userId: requiredString, groupId: requiredString,
      retainedAccess: Schema.Types.Mixed,
      policies: policyFields, createdAt: { type: Date, required: true },
    },
    indexes: [
      [{ cohortId: 1, runId: 1, userId: 1 }, { unique: true }],
      [{ cohortId: 1, userId: 1, runId: 1 }, {}],
    ],
  },
  BubV2SessionName: {
    fields: {...runFields,nameKey:requiredString},
    indexes: [[{cohortId:1,programmeId:1,nameKey:1},{unique:true}]],
  },
  BubV2RosterEvent: {
    fields: {...runFields,actorId:requiredString,requestId:requiredString,kind:{...requiredString,enum:["PREPARED","UPDATED"]},
      payloadHash:requiredString,reason:requiredString,before:{type:[Schema.Types.Mixed],required:true},after:{type:[Schema.Types.Mixed],required:true},at:{type:Date,required:true},receipt:{type:Schema.Types.Mixed,required:true}},
    indexes: [[{cohortId:1,runId:1,actorId:1,requestId:1},{unique:true}]],
  },
  BubV2SessionEvent: {
    fields: {...runFields,actorId:requiredString,requestId:requiredString,kind:{...requiredString,enum:["DELETED"]},
      payloadHash:requiredString,reason:requiredString,at:{type:Date,required:true},receipt:{type:Schema.Types.Mixed,required:true}},
    indexes: [[{cohortId:1,runId:1,actorId:1,requestId:1},{unique:true}]],
  },
  BubV2Group: {
    fields: {
      ...runFields, key: requiredString, name: requiredString,
      members: { type: [String], required: true }, commanderId: requiredString,
      sourceTeamId: String, sourceRosterRevision: String, labelVersion: { type: Number, min: 0, default: 0, validate: Number.isSafeInteger },
      createdAt: { type: Date, required: true },
    },
    indexes: [[{ cohortId: 1, runId: 1, key: 1 }, { unique: true }]],
  },
  BubV2GroupLabelEvent: {
    fields: { ...runFields, groupId: requiredString, sourceTeamId: requiredString, actorId: requiredString,
      requestId: requiredString, payloadHash: requiredString, reason: requiredString,
      at: { type: Date, required: true }, receipt: { type: Schema.Types.Mixed, required: true } },
    indexes: [[{ cohortId: 1, runId: 1, actorId: 1, requestId: 1 }, { unique: true }]],
  },
  BubV2Account: {
    fields: {
      ...runFields, asset: { ...requiredString, enum: ["ENERGY", "QUESTION_CREDITS", "TROPHIES", "SEEDS"] },
      subjectType: { ...requiredString, enum: ["LEARNER", "GROUP"] },
      subjectId: requiredString, policy: requiredString, balance: integer, correctionDebt: { type: Number, min: 0, default: 0, validate: Number.isSafeInteger },
      createdAt: { type: Date, required: true },
    },
    indexes: [[{ cohortId: 1, runId: 1, asset: 1, subjectId: 1 }, { unique: true }]],
  },
  BubV2Ledger: {
    fields: {
      ...runFields, accountId: requiredString, eventKey: requiredString,
      kind: { ...requiredString, enum: ["OPENING", "STAKE", "GOOD_AWARD", "CREDIT_CORRECTION", "REWARD", "REWARD_REVERSAL"] },
      asset: { ...requiredString, enum: ["ENERGY", "QUESTION_CREDITS", "TROPHIES", "SEEDS"] },
      amount: { type: Number, required: true, validate: Number.isSafeInteger }, balanceAfter: integer, policy: requiredString,
      nominalAmount: { type: Number, validate: Number.isSafeInteger }, debtDelta: { type: Number, validate: Number.isSafeInteger }, debtAfter: { type: Number, min: 0, validate: Number.isSafeInteger }, referenceId: String,
      actorId: requiredString, reason: requiredString,
      createdAt: { type: Date, required: true },
    },
    indexes: [[{ accountId: 1, eventKey: 1 }, { unique: true }]],
  },
  BubV2Audit: {
    fields: {
      ...runFields, kind: { ...requiredString, enum: ["PREPARED"] },
      actorId: requiredString, reason: requiredString,
      preparationHash: requiredString, createdAt: { type: Date, required: true },
    },
    indexes: [[{ cohortId: 1, runId: 1, kind: 1 }, { unique: true }]],
  },
};

const modelSets = new WeakMap();
export function createBubV2Models(connection) {
  if (modelSets.has(connection)) return modelSets.get(connection);
  const result = {};
  for (const [name, { fields, indexes }] of Object.entries(definitions)) {
    const schema = new Schema(fields, {
      strict: "throw", versionKey: false,
      collection: `cw${name}`,
    });
    for (const [keys, options] of indexes) schema.index(keys, options);
    result[name] = registerModel(connection, name, schema);
  }
  modelSets.set(connection, result);
  return result;
}

export async function bubV2Models() {
  const connected = await connect();
  return createBubV2Models(collegeContext()?.connection || connected.connection || connected);
}
