import { v2Require as need } from "./bub-v2-policy.js";
import { v2ExactKeys, v2Text } from "./bub-v2-content-rules.js";
import { chatGptConversationStatus } from "./conversation-link.js";

export const V2_DISCOVERY_POLICY = "bub-v2-day1-baseline-90m-v1";
export const V2_DISCOVERY_DURATION_MS = 90 * 60 * 1000;
export const V2_DISCOVERY_MAX_CHANGES = 1;

export function v2Evidence(value, complete = false) {
  v2ExactKeys(value, ["conversationUrl", "findings"]);
  const data = { conversationUrl: v2Text(value.conversationUrl, "Conversation link", 2048), findings: v2Text(value.findings, "Individual findings", 12000) };
  if (complete) {
    const link = chatGptConversationStatus(data.conversationUrl);
    need(link.valid, link.message);
    need(data.findings.length > 0, "Write your individual findings before submitting.");
    data.conversationUrl = link.url;
  }
  return data;
}

export function v2DiscoveryState(attempt, now = new Date()) {
  if (!attempt) return "NOT_SELECTED";
  if (attempt.submittedAt) return "SUBMITTED";
  if (attempt.startedAt) return now >= new Date(attempt.deadline) ? "EXPIRED" : "RUNNING";
  return attempt.missionAckAt ? "READY" : "SELECTED";
}
