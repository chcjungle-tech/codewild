"use client";
import {useEffect,useRef} from 'react';
import {Clock3} from 'lucide-react';
import {playerAdvanceTiming} from '@/lib/bub-v2-advance-ui.js';
import {useDiscoveryRemaining,v2DiscoveryClock} from './BubV2DiscoveryPanel';
import {v2DayTime} from './BubV2DayPanel';

export default function BubV2PlayerStageTiming({detail,stopId,activityKey='',active=true,busy,onRefresh}){
 const timing=playerAdvanceTiming(detail,stopId,activityKey),refreshed=useRef('');
 const remaining=useDiscoveryRemaining(timing?.waitForTime?timing.opensAt:null,detail?.day?.serverTime,active);
 useEffect(()=>{const key=`${stopId}:${activityKey}:${timing?.opensAt}`;if(active&&!busy&&timing?.waitForTime&&remaining===0&&refreshed.current!==key){refreshed.current=key;onRefresh?.();}},[active,busy,timing?.waitForTime,timing?.opensAt,remaining,stopId,activityKey,onRefresh]);
 if(!timing)return null;
 if(detail?.testingTime?.active)return <aside className="v2-player-stage-time" aria-label="Temporary testing timing"><Clock3 size={19} aria-hidden="true"/><div><strong>Testing mode · no time limits</strong><small>Clock waits are paused. Required work and MC approvals still apply.</small></div></aside>;
 const zone=detail.day.schedule.timeZone;
 return <aside className="v2-player-stage-time" aria-label={`${timing.label} timing`}><Clock3 size={19} aria-hidden="true"/><div><strong>{timing.status}</strong><p>{timing.status==='Waiting for prerequisites'||timing.status==='Waiting for MC'?'Not before':'Opens'} {v2DayTime(timing.opensAt,zone)}{timing.deadline?` · ${timing.deadlineLabel} ${v2DayTime(timing.deadline,zone)}`:''}{timing.windowNote?` · ${timing.windowNote}`:''}{timing.waitForTime&&remaining>0?` · Opens in ${v2DiscoveryClock(remaining)}`:''}</p><small>{timing.reason}</small></div></aside>;
}
