export const V2_DEFAULT_FOREST_PROMPTS=Object.freeze({
  networkPrompt:"What is a computer network, why is it needed, and where is it used? What example can you find that helps you explain it in your own words?",
  cachePrompt:"What is caching, why is it useful, and where is it used? What example can you find that shows how it helps and when it might cause a problem?",
  connectionPrompt:"How could a network and a cache work together? What example can you find, and how would you explain the role of each in your own words?",
});

export const V2_DEFAULT_DISCUSSION_QUESTIONS=Object.freeze([
  "What did you find about networks and caching?",
  "How does your own example help you explain the topic?",
  "Did anyone find something different?",
  "How could networks and caching work together?",
  "What are you still unsure about?",
  "After this discussion, what would you change in your explanation?",
]);
export const V2_DEFAULT_DISCUSSION_GUIDE=V2_DEFAULT_DISCUSSION_QUESTIONS.map((question,index)=>`${index+1}. ${question}`).join("\n\n");
