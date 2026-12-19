"use client";

import { Panel, Badge, Form } from "./ui";
import Link from "./WorkspaceLink";
import FirstPartLaunch from "./FirstPartLaunch";
import { programmePath } from "@/lib/workspace-navigation.js";

export default function WeekOneRelease({ data, act, now }) {
  const release = data.weekOne;
  if (!release || data.user.role === "GAMER") return null;
  if(data.user.role==="CENTRE_COMMAND")return <><FirstPartLaunch data={data} act={act}/><ScheduledRelease data={data} act={act} now={now}/></>;
  return <ScheduledRelease data={data} act={act} now={now}/>;
}
function ScheduledRelease({data,act,now}) {
  const release=data.weekOne;
  if (release.progressionMode === "COMPLETION")
    return (
      <Panel title="Automatic level progression" kicker="PLAYER PROGRESS">
        <p>
          Players unlock the next level by completing their current mission. No
          day opening, closing or CC release is needed.
        </p>
        <p className="muted">
          Prepare level content once in Game Configuration. MC/CC can still
          review work and manage Level 1 results or replay.
        </p>
      </Panel>
    );
  const current = release.days.find((d) => d.state === "OPEN");
  const cc = data.user.role === "CENTRE_COMMAND" &&
    (!Array.isArray(data.user.permissions) || data.user.permissions.includes("game:write"));
  const original = release.originalLevelOne === true;
  const canRelease = day => cc || (original && day <= 2 && data.user.role === "MISSION_COMMANDER" &&
    (!Array.isArray(data.user.permissions) || data.user.permissions.includes("game:write")));
  const next = release.days.find((d) => d.state !== "CLOSED");
  const run = (action, day, values = {}) =>
    act(`week1/${action}`, {
      ...values,
      day,
      revision: release.revision,
    });
  return (
    <Panel title="Week 1 day release" kicker={original ? "ORIGINAL LEVEL 1 · MC / CC RELEASE" : "CC RELEASE · MC REVIEW"}>
      <p className="muted">
        {original ? "CC configures Level 1. MC or CC opens Day 1, publishes its agenda and closes it after the scheduled window. Either may explicitly open prepared Day 2; research submission does not unlock it. Baseline marking may remain pending." : "MC teaches, monitors and reviews evidence. CC prepares and releases each day, publishes its agenda and closes it after scheduled activities end. Assessment reviews can remain pending."}
      </p>
      {!release.rulesVersion && (
        <p role="status">
          Centre Command must publish Game Rules before opening a day.
          {current &&
            " This open day is missing its published Game Rules."}{" "}
          <Link
            href={programmePath(
              data.user.role,
              data.user.role === "CENTRE_COMMAND"
                ? "rules-approvals"
                : "behaviour",
            )}
          >
            Review Game Rules
          </Link>
        </p>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th>Status</th>
              <th>Content version</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {release.days.map((day) => (
              <tr key={day.day}>
                <td>
                  Day {day.day} · {day.title}
                </td>
                <td>
                  <Badge>{day.state}</Badge>
                </td>
                <td>{day.contentVersion || "Not prepared"}</td>
                <td>
                  {canRelease(day.day) && day.state === "PREPARED" && (
                    <button
                      className="btn small primary"
                      disabled={
                        !release.rulesVersion ||
                        Boolean(current) ||
                        next?.day !== day.day
                      }
                      onClick={() => run("open", day.day)}
                    >
                      Open Day {day.day}
                    </button>
                  )}
                  {canRelease(day.day) && day.state === "OPEN" && (
                    <button
                      className="btn small"
                      disabled={new Date(now) < new Date(day.scheduledEnd)}
                      onClick={() => run("close", day.day)}
                    >
                      Close Day {day.day}
                    </button>
                  )}
                  {day.state === "DRAFT" && (
                    <span className="muted">Content preparation required</span>
                  )}
                  {day.state === "CLOSED" && (
                    <span className="muted">Read-only</span>
                  )}
                  {!canRelease(day.day) && ["PREPARED", "OPEN"].includes(day.state) && <span className="muted">CC controls release</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {current && canRelease(current.day) && !current.agenda && (
        <Form
          key={`agenda-${current.day}`}
          fields={[
            {
              name: "text",
              label: `Day ${current.day} agenda`,
              type: "textarea",
              min: 10,
            },
          ]}
          submit="Publish agenda to Announcements"
          onSubmit={(values) => run("publish-agenda", current.day, values)}
        />
      )}
      {current?.agenda && (
        <p className="muted">
          Today's agenda is published. Learners find it independently.
        </p>
      )}
      {release.events?.length > 0 && (
        <section aria-label="Day release history">
          <h3>Day release history</h3>
          {release.events.map((event) => (
            <p key={event._id} className="muted">
              Day {event.details.day} · {event.kind} · {event.actorId} ·{" "}
              {new Date(event.createdAt).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}
              {event.details.contentVersion
                ? ` · Content v${event.details.contentVersion}`
                : ""}
            </p>
          ))}
        </section>
      )}
    </Panel>
  );
}
