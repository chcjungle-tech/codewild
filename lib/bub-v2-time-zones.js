export const V2_DEFAULT_TIME_ZONE="Asia/Kolkata";
const friendly={
  "Asia/Kolkata":"India — IST",UTC:"Coordinated Universal Time — UTC",
  "Asia/Dubai":"United Arab Emirates — Dubai","Asia/Singapore":"Singapore",
  "Asia/Tokyo":"Japan — Tokyo","Asia/Shanghai":"China — Shanghai",
  "Asia/Kathmandu":"Nepal — Kathmandu","Asia/Katmandu":"Nepal — Kathmandu",
  "Asia/Colombo":"Sri Lanka — Colombo","Asia/Dhaka":"Bangladesh — Dhaka",
  "Europe/London":"United Kingdom — London","Europe/Paris":"France — Paris",
  "Europe/Berlin":"Germany — Berlin","America/New_York":"United States — New York",
  "America/Chicago":"United States — Chicago","America/Denver":"United States — Denver",
  "America/Los_Angeles":"United States — Los Angeles","Australia/Sydney":"Australia — Sydney",
};
export function v2TimeZoneLabel(zone){return `${friendly[zone]||zone.replaceAll("_"," ").replaceAll("/"," — ")} (${zone})`;}
export function v2TimeZoneOptions(selected){
  let supported=[];try{supported=Intl.supportedValuesOf("timeZone");}catch{/* Common zones also work on older browsers. */}
  const values=new Set([V2_DEFAULT_TIME_ZONE,"UTC",...Object.keys(friendly),...supported]);
  // Offer the modern India name by default, while preserving a saved alias.
  if(selected!=="Asia/Calcutta")values.delete("Asia/Calcutta");
  if(selected)values.add(selected);
  const rank=zone=>zone===V2_DEFAULT_TIME_ZONE?0:zone==="UTC"?1:2;
  return [...values].map(value=>({value,label:v2TimeZoneLabel(value)})).sort((a,b)=>rank(a.value)-rank(b.value)||a.label.localeCompare(b.label,"en"));
}
