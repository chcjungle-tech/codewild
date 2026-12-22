export const V2_GAMER_RULES=Object.freeze([
  "Use your own account. Keep your password private.",
  "Do your own work. Use AI as the activity allows, and check its answers.",
  "Share honest findings. Say when someone helped you.",
  "Respect your teammates. Listen and take turns.",
  "Follow the instructions and finish on time.",
  "Ask MC when you need help.",
  "Follow the rules for energy and credits.",
  "Share what you learned and where you got stuck.",
]);
export const V2_DEFAULT_GAMER_CODE=`VOW Gamer Code\n${V2_GAMER_RULES.map((rule,index)=>`${index+1}. ${rule}`).join("\n")}`;
export function v2GamerCodeItems(text){
  const lines=(text||"").trim().split(/\r?\n/);if(lines[0]==="VOW Gamer Code")lines.shift();
  return lines.length&&lines.every((line,index)=>new RegExp(`^${index+1}\\.\\s+\\S`).test(line))?lines.map(line=>line.replace(/^\d+\.\s+/,"")):null;
}
