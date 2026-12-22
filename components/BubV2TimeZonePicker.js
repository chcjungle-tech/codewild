"use client";
import {useMemo} from "react";
import WorkspaceSelect from "./WorkspaceSelect";
import {V2_DEFAULT_TIME_ZONE,v2TimeZoneOptions} from "@/lib/bub-v2-time-zones.js";

export default function BubV2TimeZonePicker({value,onChange,readOnly=false,busy=false}){
  const selected=value||V2_DEFAULT_TIME_ZONE,options=useMemo(()=>v2TimeZoneOptions(selected),[selected]);
  return <div className="bubv2-time-zone"><WorkspaceSelect key={`${readOnly}:${busy}`} label="Classroom time zone" value={selected} options={options} disabled={readOnly||busy} onChange={zone=>{if(zone!==selected)onChange(zone);}}/><small>{readOnly?"Saved classroom time zone. The schedule is read-only.":"Search by country, city or time-zone name. Class times use the selected zone."}</small></div>;
}
