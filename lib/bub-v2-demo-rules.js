// Shared presentation and completion rules. The server chooses the approved example index.
const flows=[
 {id:'DISCOVERY',label:'Discovery demonstration',short:'Discovery',chatRequired:true,findingsLabel:'Individual findings',guidance:'Explore the approved question with ChatGPT. Share the full conversation and explain what you found in your own words.',understandingHint:'Explain what you found, how you checked it, and what remains uncertain.'},
 {id:'FOREST',label:'Forest demonstration',short:'Forest',chatRequired:false,findingsLabel:'Your independent explanation',guidance:'Research the approved topic and write your own explanation, including an example you discovered yourself.',understandingHint:'Explain it in your own words and include an example you discovered yourself.'},
];
export function v2DemoFlow(index){return flows[index];}
export function v2DemoFinishIssues(draft,index){
 const flow=v2DemoFlow(index);if(!flow)return ['Choose an approved worked example.'];
 const issues=[];
 if(!draft?.understanding?.trim())issues.push('Save your understanding before finishing.');
 if(flow.chatRequired&&!draft?.chatLink?.trim())issues.push('Example 1 follows Discovery: save a ChatGPT conversation link before finishing.');
 return issues;
}
export function v2DemoPublishIssues(draft,index){return v2DemoFinishIssues(draft,index).map(message=>message.replaceAll('finishing','publishing'));}
