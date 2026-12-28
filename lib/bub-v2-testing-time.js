import {AsyncLocalStorage} from 'node:async_hooks';
const timing=new AsyncLocalStorage();
// Set only from a persisted run selected by the authenticated V2 entry point.
// No request body, query string or browser clock can enable this mode.
export function v2TestingTime(run,now=new Date()){
 const rule=run?.testingTime;
 return Boolean(rule?.enabled===true&&rule.reason&&rule.enabledBy&&Number.isFinite(Date.parse(rule.expiresAt))&&+new Date(rule.enabledAt)<=+now&&+now<Date.parse(rule.expiresAt));
}
export const v2TestingTimeActive=()=>timing.getStore()?.active===true;
export const v2ClockAllowed=value=>v2TestingTimeActive()||Boolean(value);
export function withV2TestingTime(run,now,work){return timing.run({active:v2TestingTime(run,now),runId:run?._id,expiresAt:run?.testingTime?.expiresAt},work);}
