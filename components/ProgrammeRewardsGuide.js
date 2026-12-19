"use client";

import { useState } from "react";
import { questPoints } from "../lib/question-quest-rules.js";
import { scheduledBaseline } from "../lib/day-one-policy.js";

function RuleTable({ rows }) {
  return <div className="table-scroll"><table>
    <thead><tr><th>Action</th><th>Reward or consequence</th><th>When it applies</th></tr></thead>
    <tbody>{rows.map(([action, value, condition]) => <tr key={action}><th scope="row">{action}</th><td>{value}</td><td>{condition}</td></tr>)}</tbody>
  </table></div>;
}

// Public explanations only. Never import private baseline criteria or derive
// marks/charges here; saved server decisions remain the source of balances.
export default function ProgrammeRewardsGuide({ data, user = data?.user, attendance = data?.playSession, sprintOnly = false, initialSection }) {
  const [section, setSection] = useState(initialSection || (sprintOnly ? "sprints" : "day1"));
  const programme = data?.weekOneProgram;
  const own = user?.role === "GAMER" ? data?.dayOne?.records?.find(record => record.userId === user._id) : null;
  if (!sprintOnly && (programme?.progression?.mode !== "SCHEDULED" || own?.levelOne)) return null;
  const config = own?.config || data?.dayOne?.config;
  const currentReward = config?.rewardVersion === "day1-v1.2";
  const time = value => {
    const date = new Date(value);
    if (!value || !Number.isFinite(+date)) return "not configured";
    try { return date.toLocaleString("en-IN", { timeZone: config?.timeZone || "Asia/Kolkata" }); }
    catch { return date.toISOString(); }
  };
  const shift = attendance?.schedule;
  const sections = [
    ...(!sprintOnly ? [["day1", "Day 1"], ["week1", "Days 2–5"]] : []),
    ["sprints", "Weeks 2–6"], ["quest", "Question Quest"], ["attendance", "Attendance and penalties"], ["final", "Final awards"],
  ];
  return <section className="panel" aria-label="Programme rewards and penalties">
    <h2>Rewards and penalties</h2>
    <p>Scheduled six-week programme: Week 1 is foundation; Weeks 2–6 are Sprints 1–5. Your saved release, clock-in policy and assigned deadlines apply. Completion flight and Academy keep their own reward guides.</p>
    <p>Trophies, Quest points, Spark stars, support credits, energy and competency marks are separate. A report or award does not automatically change another balance.</p>
    <nav className="button-row" aria-label="Reward rule sections">
      {sections.map(([value, label]) => <button key={value} type="button" className={`btn ${section === value ? "primary" : ""}`} aria-pressed={section === value} onClick={() => setSection(value)}>{label}</button>)}
    </nav>
    {section === "day1" && !sprintOnly && <section aria-label="Day 1 reward rules">
      <h3>Day 1 operational trophies</h3>
      {!config ? <p>The Day 1 pack has not supplied a saved reward policy yet. CC must prepare and release it before your exact trophy eligibility is available.</p> : <>
        <p>Saved reward policy: <strong>{config.rewardVersion || "Retained SOD-based policy"}</strong>. Maximum 20 operational trophies, separate from private research marking.</p>
        <p>Official start: {time(config.officialStart)} · Check-in trophy cutoff: {time(config.clockCutoff)} · Closing/EOD cutoff: {time(config.closingCutoff)} ({config.timeZone || "Asia/Kolkata"}). {user?.role !== "GAMER" && "Staff reference uses the released cohort pack; a player's pinned pack can differ."}</p>
        <RuleTable rows={[
          ["Check-in", "+1 trophy", "Clock in at or before the saved Day 1 check-in cutoff; attendance grace is a separate rule."],
          ...(currentReward ? [
            ["SOD plan", "No separate trophy bonus", "Save your own plan before research Start; it records your preparation."],
            ["Published agenda", "+4 trophies", "View and acknowledge it from official start through 30 minutes after official start."],
          ] : [
            ["SOD plan", "+4 trophies under this retained policy", "Submit before research Start. This is not the newer agenda-based reward."],
            ["Published agenda", "No separate agenda trophy bonus under this policy", "Read and acknowledge the published agenda as required."],
          ]),
          ["Research acknowledgement", "+5 or +2 trophies", "Within 30 working minutes of availability: +5; more than 30 through 60: +2; after 60: no acknowledgement trophy."],
          ["Research submission", "+6 trophies", "Qualifying on-time evidence must have current CC verification. Later staff verification does not make your on-time submission late."],
          ["EOD", "+4 trophies", "Submit by the saved closing cutoff. Late or missing EOD does not earn this reward."],
        ]}/>
        <p>Saved research duration: {config.durationMinutes ?? "check the mission timer"}{config.durationMinutes ? " minutes" : ""} from Start. Refreshing or pressing Start again does not reset the deadline.</p>
        <p>{scheduledBaseline(config) ? "After the baseline deadline, new draft/submission writes stop. Your evidence is retained; ask CC for an authorised extension." : "This release keeps its saved timing and submission policy. Do not substitute a new cohort's timer or reward version."}</p>
        <p>Repeated clicks do not earn duplicate rewards. Corrections retain earlier ledger entries. Low marks do not automatically remove or deactivate a player.</p>
      </>}
    </section>}
    {section === "week1" && !sprintOnly && <section aria-label="Week 1 daily reward rules">
      <h3>Days 2–5: up to 30 operational trophies per day</h3>
      <RuleTable rows={[
        ["Check-in", "+1", "At or before that day's official start."],
        ["SOD", "No separate trophy bonus", "Save your own plan; it is distinct from agenda acknowledgement."],
        ["Agenda acknowledgement", "+4", "By 30 minutes after official start."],
        ["Each class recap", "+4 each; two recaps", "Acknowledge by its published deadline, currently 20 minutes from publication."],
        ["EOD", "+4", "Submit by the day's scheduled end."],
        ["Days 2–4 general and technical activities", "+6 each", "Complete qualifying evidence within the assigned attempt deadline."],
        ["Days 2–4 Daily Discovery", "+1", "Genuine staff-reviewed attempt submitted by day end; an honest failed experiment can still be genuine."],
        ["Day 5 fitness/research", "+6", "Qualifying on-time evidence."],
        ["Day 5 quiz", "+4 for a recorded submission", "Expiry finalizes saved answers under the current rule. Correct answers must actually be saved; expiry does not create them."],
        ["Day 5 comparison/reflection", "+3", "A recorded reflection in the fitness submission."],
      ]}/>
      <p>The standard operational schedule totals 140 programme trophies including Day 1. These are not readiness marks or a universal account-wide daily trophy cap.</p>
      <h3>Professionalism and late work</h3>
      <p>The professional component totals up to 10 over Week 1, based on evidenced events. Missing an event loses its share. If you neither open nor acknowledge the agenda on three consecutive days, a one-point professional deduction applies when that streak first reaches three. Each unexcused missing required Daily Discovery adds a half-point professional deduction. The professional total cannot fall below zero.</p>
      <p>Late activity saves are blocked. A late scheduled submission may preserve the previously saved draft for human review, without a new on-time activity reward. Closed attempts need an applicable authorised extension. A timed-out quiz is graded from saved answers.</p>
      <p>The approved readiness route uses 60% and human-reviewed recovery where needed. SOD, trophy totals and the Day 1 research rank cannot replace that readiness decision; there is no automatic expulsion for a low score.</p>
    </section>}
    {section === "sprints" && <section aria-label="Sprint reward rules">
      <h3>Weeks 2–6: sprint evidence and recognition</h3>
      <RuleTable rows={[
        ["SOD, EOD, journal and acknowledgements", "No automatic trophy or XP payment just for saving", "Records retain attribution/history. A CLOCK note is not a clock-in."],
        ["Daily hygiene", "Up to 10; separate from competency marks", "Stage movement +4, evidence +3, truthful blocker/status update +2, timely EOD +1. Staff verifies the evidence."],
        ["Daily Spark", "One star per correct player/day", "During active working time. Every fifth Spark star earns a cosmetic milestone; these do not raise competency marks."],
        ["Named trophy recognitions", "Staff-reviewed award entries", "On-time work, Perfect Day, Comeback, Helping Hand, Innovation, Problem Solver, Initiative, Discovery, Weekly research Quest, GOAT, TL Star and CC-selected Best TL. No fixed numeric payout is promised by a category alone."],
        ["Sprint key", "CC acceptance after seven current gates", "Accepted cards alone do not pass independent gates. Current evidence, reviews and required assessments must be complete."],
        ["Core competency", "Approved marks out of 100", "Human-reviewed results; bonuses, trophies and stars stay separate."],
        ["Essential Help Desk", "Free", "A personal optional-help balance is not required for essential support."],
        ["Optional assistance", "Uses explicitly granted Help Passes", "CC must publish prices and grants. A balance is not automatically three passes just because a sprint starts."],
        ["Small-team support", "Three players: 2 shared credits/day; four: 1/day", "Requires the approved support plan; unused credits do not carry. This is support, not extra marks."],
        ["Earned guided AI help", "One qualifying credit/player/week from Week 5", "After exhausting three granted personal passes: one reviewed successful Weekly research Quest or three reviewed Discoveries on distinct dates. Use in the earning or next week."],
      ]}/>
      <p>The optional Weekly research Quest above is different from Question Quest competition points.</p>
      <p>Standard five-player crews do not receive the small-team fallback credits. One/two-player crews need a separate CC exception and explicit support allowance.</p>
      <p>Optional challenge submissions received after their target are labelled expired and remain reviewable. Under the current workflow, a staff PASS can still record recognition; an expired label is not automatically a fixed marks deduction.</p>
      <p>Starting an overdue Ready card may require an approved revised target. Due warnings, overdue reviews and ordinary rework do not automatically subtract a universal number of marks, trophies or energy. Preserve and report the evidence; request the appropriate staff decision.</p>
      <p>Up to three player-requested formal reassessments across the game. A CC audit is separate. Client interruptions start in Week 3, with at most two active per team; the usual weekly cap is three, or five when all actual members' prior core scores exist and their average is strictly above 82.</p>
    </section>}
    {section === "quest" && <section aria-label="Question Quest point rules">
      <h3>Question Quest points</h3>
      <RuleTable rows={questPoints.map((points, index) => [
        `Week ${index + 1}`, `Zero ${points[0]} · Good ${points[1]} · Strong ${points[2]} · Outstanding ${points[3]}`, `Two competition slots; maximum ${points[3] * 2} points per player this week.`,
      ])}/>
      <p>MC judges and CC reviews corrections/final results. A sincere zero can count as genuine participation; spam cannot earn points. A successfully submitted zero uses its slot. Failed requests and private help questions do not use competition slots. Private help questions do not earn competition points.</p>
      <p>Baseline sealing, current CC usability verification and an open Quest are required; a minimum baseline mark is not. Week 1 temporary groups stay separate from Weeks 2–6 formal-team totals. Small-Crew recognition uses exact percentages, requires all-member genuine participation and adds no extra points. Exact ties are shared winners.</p>
    </section>}
    {section === "attendance" && <section aria-label="Attendance penalty rules">
      <h3>Your attendance and energy rules</h3>
      {shift ? <>
        <p>{shift.name}: {shift.startTime}–{shift.endTime}; grace {shift.graceMinutes} minutes. These shift thresholds are separate from a programme trophy's punctuality cutoff.</p>
        {shift.energy?.enabled ? <p>Late check-in: base {shift.energy.base} energy, capped at {shift.energy.cap} per day. {shift.energy.doubleConsecutive ? "Consecutive late check-ins double the base charge each time, up to that cap." : "Consecutive late check-ins do not double the base charge."} An on-time check-in resets the late streak. Approved attendance corrections and exclusions retain their audit history.</p> : <p>Late check-in energy loss is disabled for this saved shift.</p>}
      </> : <p>Your configured shift policy is not available in this view. Players can open attendance check-in; staff can inspect the player's saved shift in the attendance register. Check the actual schedule, grace and applicable charge. Do not assume a universal −1 energy charge.</p>}
      <p>Shared defaults are five lives and three energy. Spending the third energy costs one life and refills energy while lives remain. Zero opens recovery support; it does not delete saved work or automatically deactivate your account. Starting a normal mission, saving, wrong answers and essential help do not themselves cost energy.</p>
      <p>Other sprint energy adjustments need the approved policy, staff evidence and an independent CC decision. Three unused verified 10/10 clean working days can restore one energy, capped at three, subject to no intervening relevant loss and the recovery rules. Human-verified recovery is a separate action.</p>
      <p>An unacknowledged rulebook can produce reminders every two working hours. At an approved Week 3 consequence time, after a recorded explanation, CC may record one −1 accountability adjustment. This is not an automatic trophy or energy debit.</p>
      <p>Legacy project deadline and attendance rules can differ from scheduled sprint rules. Your saved programme/policy determines which applies; a warning is not proof of a confirmed penalty.</p>
    </section>}
    {section === "final" && <section aria-label="Final recognition rules">
      <h3>Week 6: marks, honours and private documents</h3>
      <p>Final core marks remain out of 100 and separate from bonuses. The frozen recognition categories are 13 criterion honours, Corporate Communication Excellence, Application Knowledge Excellence, Delivery Champions, Quality Guardians, One-Team Award, Client Champions and overall VOW GOAT.</p>
      <p>Normally one criterion honour per player; specials and GOAT can overlap. Staff must retain evidence and reasons for allocation or overrides without rewriting the underlying scores.</p>
      <p>The voluntary Administrator's Chair can earn 0–5 separate bonus points, one per evidenced criterion after its booked independent assessment and CC verification. Other optional extension bonuses require an explicit approved cap and accepted attributable work. Optional work is not required for core completion.</p>
      <p>Passports and certificates require the actual final evidence, reviews, core acceptance and CC issuance. Attendance trophies or a Spark total alone cannot issue a certificate.</p>
    </section>}
  </section>;
}
