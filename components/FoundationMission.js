"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "./WorkspaceLink";
import {
  Play,
  Save,
  Send,
  Check,
  RotateCcw,
  FolderCode,
  Info,
  Compass,
  ClipboardCheck,
  Files,
  AlertCircle,
} from "lucide-react";
import { collegeStorageKey } from "@/lib/college-fetch.js";
import { foundationRoleLabels } from "@/lib/academy-foundation.js";
import { isPrivateFoundation } from "@/lib/academy-foundation.js";
import {
  draftIdentity,
  readFoundationDraft,
  writeFoundationDraft,
} from "@/lib/foundation-drafts.js";
import { mergeTeamFiles } from "@/lib/team-lab-merge.js";
import { repairSubmissionStatus } from "@/lib/academy-submit-status.js";
import CodeFieldErrors, { codeCheckErrors } from "./CodeFieldErrors";
import FoundationPanel from "./FoundationPanel";
import FoundationBrief from "./FoundationBrief";
import LabWorkspace from "./LabWorkspace";
import RequiredResult from "./RequiredResult";
import fetch from "@/lib/college-fetch.js";
import {
  guidedStarterMode,
  isLearningFoundation,
} from "@/lib/academy-foundation.js";
import FoundationConversation from "./FoundationConversation";
import { foundationFeedbackKey } from "@/lib/foundation-conversation.js";
import useRetryDiscard from "./useRetryDiscard";
import {retryWorkBlocked} from "@/lib/academy-retry-client.js";
import useAcademyInputSignals from "./useAcademyInputSignals";
import {
  foundationHintFiles,
  foundationFileGroup,
  foundationWalkthrough,
} from "@/lib/foundation-guide.js";
const Editor = dynamic(() => import("./TeamCodeEditor"), { ssr: false });
const Runtime = dynamic(() => import("./FoundationOutput"), { ssr: false });
const walkthroughConversation = { kind: "walkthrough" };

export default function FoundationMission({
  work,
  run,
  busy,
  staff,
  player,
  cue,
  teamId,
  onCrewProgress,
  workspaceOnly = false,
}) {
  const puzzle = work.puzzle;
  const assignedFile = puzzle?.investigation?.files.find(
    (file) => file.role === "repair",
  )?.path;
  const localFirst = isPrivateFoundation(work.assignmentVersion);
  const [files, setFiles] = useState(puzzle?.files || {}),
    [path, setPath] = useState(
      assignedFile || puzzle?.affectedFiles?.[0] || "public/index.html",
    ),
    [explanation, setExplanation] = useState(work.evidence?.explanation || ""),
    [result, setResult] = useState(work.result),
    [dirty, setDirty] = useState(false),
    [notice, setNotice] = useState(""),
    [panel, setPanel] = useState(null),
    [allFiles, setAllFiles] = useState(false),
    [guideStep, setGuideStep] = useState(null),
    [operation, setOperation] = useState(null),
    [runtimeEpoch, setRuntimeEpoch] = useState(0),
    [conflicts, setConflicts] = useState([]),
    [conversation, setConversation] = useState(null),
    [localReady, setLocalReady] = useState(!localFirst),
    [localConflict, setLocalConflict] = useState(false);
  const key = localFirst
      ? draftIdentity({
          scope: collegeStorageKey("foundation"),
          playerId: player?._id || work.userId,
          version: work.assignmentVersion,
          workId: work._id,
        })
      : collegeStorageKey(`academy-foundation:${work._id}`),
    latest = useRef(null),
    pending = useRef(false),
    mounted = useRef(true),
    revision = useRef(0);
  const baseVersion = useRef(work.version);
  const baseFiles = useRef(puzzle?.files || {});
  const debriefRef = useRef(null),
    lastAction = useRef(null),
    lastFeedback = useRef(null);
  const guidedBackupRef = useRef(work.guidedBackupId);
  guidedBackupRef.current = work.guidedBackupId || guidedBackupRef.current;
  const retryBlocked=useRetryDiscard(work._id);
  const readOnly = staff || !work.canWork || work.state !== "WORKING" || retryBlocked;
  const contextOnly = Boolean(assignedFile && path !== assignedFile);
  const reportInput = useAcademyInputSignals(work, !readOnly, () => {
    if (!conversation && guideStep === null && !panel) talk("input-policy");
  });
  const submission = repairSubmissionStatus(result, explanation, busy);
  const introKey = collegeStorageKey(
    `foundation-intro:${player?._id || work.userId}:level${work.level}`,
  );
  const hintFiles = foundationHintFiles(work, result);
  const guide = guideStep === null ? null : foundationWalkthrough[guideStep];
  const visibleFiles = Object.keys(files).filter(
    (file) =>
      allFiles ||
      !hintFiles.length ||
      hintFiles.includes(file) ||
      file === path,
  );
  function finishGuide() {
    setGuideStep(null);
    try {
      localStorage.setItem(introKey, "done");
    } catch {}
  }
  function talk(kind, outcome = result) {
    finishGuide();
    setPanel(null);
    setConversation({
      kind,
      result: outcome,
      files: latest.current?.files || files,
    });
  }
  function closeConversation() {
    finishGuide();
    setConversation(null);
  }
  function showChecks() {
    closeConversation();
    setPanel("checks");
  }
  function showDebrief() {
    closeConversation();
    setPanel("debrief");
  }
  function beginWalkthrough() {
    setConversation(null);
    setPanel(null);
    setGuideStep(0);
  }
  function openFile(file) {
    setPath(file);
    setPanel(null);
    closeConversation();
  }
  latest.current = {
    files,
    explanation,
    version: baseVersion.current,
    dirty,
    readOnly,
    busy,
    run,
  };
  useEffect(() => {
    if (work.version !== baseVersion.current && !busy && !pending.current)
      setNotice(
        "The saved task revision changed. Your local draft is retained. Refresh saved status and inspect the retained draft before merging; your code will not overwrite a newer checkpoint automatically.",
      );
  }, [work.version, busy]);
  useEffect(() => {
    if (cue?.targetWorkId === work._id && !staff) {
      setGuideStep(null);
      // The level companion owns completion celebrations, including the last task.
      setConversation(null);
    }
  }, [cue?.targetWorkId, work._id, staff]);
  useEffect(() => {
    if (
      staff ||
      workspaceOnly ||
      readOnly ||
      ![1, 2].includes(work.level) ||
      work.taskIndex !== 0
    )
      return;
    try {
      if (!localStorage.getItem(introKey)) setGuideStep(0);
    } catch {}
  }, []);
  useEffect(() => {
    mounted.current = true;
    if (localFirst) {
      const initialRevision = revision.current;
      readFoundationDraft(key)
        .then((draft) => {
          if (!mounted.current || readOnly || retryWorkBlocked(work._id) || !draft?.files) return;
          if (initialRevision !== revision.current) {
            writeFoundationDraft(key + ":retained", draft).catch(() => {});
            setNotice(
              "Your earlier local draft was retained separately. Your new edits are active.",
            );
            return;
          }
          setFiles(draft.files);
          setExplanation(draft.explanation || "");
          setDirty(true);
          setResult(null);
          if (draft.version !== work.version) {
            setLocalConflict(true);
            setNotice(
              "Your local draft is retained. Inspect the newer server checkpoint before saving.",
            );
          }
        })
        .catch(() =>
          setNotice(
            "Local storage is unavailable. Keep this tab open and use Save for a private server checkpoint.",
          ),
        )
        .finally(() => {
          if (mounted.current) setLocalReady(true);
        });
      return () => {
        mounted.current = false;
      };
    }
    try {
      const draft = JSON.parse(localStorage.getItem(key) || "null");
      if (!readOnly && draft?.files) {
        if (draft.version === work.version) {
          setFiles(draft.files);
          setExplanation(draft.explanation || "");
          setDirty(true);
          setResult(null);
        } else
          setNotice(
            "A draft from an older revision is retained on this device. Load it explicitly to inspect or merge your changes.",
          );
      }
    } catch {}
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if(retryWorkBlocked(work._id))return;
    if (localFirst) {
      if (readOnly || !localReady || operation === "RESTORE_DEFAULTS") return;
      writeFoundationDraft(key, {
        files,
        explanation,
        version: baseVersion.current,
        base: baseFiles.current,
      }).catch(() =>
        setNotice(
          "Local save failed. Use Save for a private server checkpoint before leaving.",
        ),
      );
      return;
    }
    if (!dirty || readOnly) return;
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          files,
          explanation,
          version: baseVersion.current,
          base: baseFiles.current,
        }),
      );
    } catch {
      setNotice(
        "Device storage is unavailable. Use Save progress before leaving.",
      );
    }
    if (panel === "restore") return;
    const timer = setTimeout(() => {
      if (
        !latest.current.busy &&
        !pending.current &&
        work.version === baseVersion.current
      )
        send("SAVE_REPAIR");
    }, 8000);
    return () => clearTimeout(timer);
  }, [
    files,
    explanation,
    dirty,
    readOnly,
    work.version,
    panel,
    localReady,
    operation,
  ]);
  function edit(source) {
    revision.current++;
    setFiles((previous) => ({ ...previous, [path]: source }));
    setDirty(true);
    setResult(null);
  }
  async function send(action) {
    if(retryWorkBlocked(work._id))return;
    const snapshot = latest.current;
    if (snapshot.busy || pending.current) {
      setNotice(
        "Another task request is in progress. Wait for its result before checking or submitting again.",
      );
      return;
    }
    if (snapshot.readOnly) {
      setNotice(
        "This task is locked or already submitted. Open your current unfinished task to continue.",
      );
      return;
    }
    if (localFirst && !localReady && action !== "RESTORE_DEFAULTS") {
      setNotice(
        "Your device draft is still loading. Wait for it to finish before saving, checking or submitting.",
      );
      return;
    }
    if (localConflict && action !== "RESTORE_DEFAULTS") {
      setNotice("Choose which draft to continue before saving or checking.");
      return;
    }
    pending.current = true;
    setOperation(action);
    setNotice(
      action === "RUN_REPAIR"
        ? "Checking your current repair…"
        : action === "SUBMIT"
          ? "Submitting your current repair…"
          : action === "SAVE_REPAIR"
            ? "Saving your private checkpoint…"
            : "Preparing your task…",
    );
    lastAction.current = action;
    const editRevision = revision.current;
    try {
      if (action === "ENABLE_GUIDED_STARTER")
        await writeFoundationDraft(key + ":before-guided", {
          files: snapshot.files,
          explanation: snapshot.explanation,
          version: snapshot.version,
        });
      if (action === "RESTORE_DEFAULTS" && localFirst) {
        revision.current++;
        const restored = puzzle.starterFiles;
        if (!restored)
          throw Error(
            "Starter code is unavailable. Refresh the task before restoring.",
          );
        await writeFoundationDraft(key, {
          files: restored,
          explanation: "",
          version: baseVersion.current,
          base: baseFiles.current,
        });
        if (!mounted.current) return;
        revision.current++;
        setFiles(restored);
        setExplanation("");
        setResult(null);
        setDirty(true);
        setConflicts([]);
        setConversation(null);
        lastFeedback.current = null;
        setRuntimeEpoch((value) => value + 1);
        setPanel(null);
        setLocalConflict(false);
        setNotice(
          "Starter code restored on this device. Other players and saved results were not changed.",
        );
        return;
      }
      const response = await snapshot.run({
        action,
        workId: work._id,
        version: snapshot.version,
        ...(action === "RESTORE_DEFAULTS"
          ? {}
          : {
              files: snapshot.files,
              evidence: { explanation: snapshot.explanation },
            }),
      });
      if (!response || !mounted.current) {
        if (mounted.current) {
          setNotice(
            action === "RESTORE_DEFAULTS"
              ? "Restore failed. Your current edits are still here. Check the connection or refresh to resolve a newer saved revision."
              : "The request could not finish. Your draft is retained; try again when the connection is ready.",
          );
          if (["RUN_REPAIR", "SUBMIT"].includes(action))
            talk("request-error", null);
        }
        return;
      }
      baseVersion.current = response.work.version;
      if (action === "ENABLE_GUIDED_STARTER") {
        guidedBackupRef.current = response.work.guidedBackupId;
        const restored = response.work.puzzle.files;
        baseFiles.current = restored;
        revision.current++;
        // Preserve edits typed while the request was in flight. The server
        // starter is a checkpoint, never authority to erase a newer draft.
        const active =
          editRevision === revision.current - 1
            ? restored
            : latest.current.files;
        await writeFoundationDraft(key, {
          files: active,
          explanation: latest.current.explanation,
          version: response.work.version,
          base: restored,
        });
        setFiles(active);
        setResult(null);
        setDirty(active !== restored);
        setPanel(null);
        setConversation(null);
        setConflicts([]);
        setLocalConflict(false);
        lastFeedback.current = null;
        setRuntimeEpoch((v) => v + 1);
        setPath(
          response.work.puzzle.investigation?.files.find(
            (file) => file.role === "repair",
          )?.path || response.work.puzzle.affectedFiles[0],
        );
        setNotice(
          "Lighter starter enabled for this task. Your earlier draft is retained; you can reopen it from Info.",
        );
        return response;
      }
      if (action === "RESTORE_DEFAULTS") {
        revision.current++;
        const restored = response.work.puzzle.files;
        baseFiles.current = restored;
        setFiles(restored);
        setExplanation("");
        setResult(null);
        setDirty(false);
        setConflicts([]);
        setConversation(null);
        lastFeedback.current = null;
        setPath(
          response.work.puzzle.affectedFiles?.[0] || Object.keys(restored)[0],
        );
        setRuntimeEpoch((value) => value + 1);
        setPanel(null);
        try {
          if (!localFirst) localStorage.removeItem(key);
          localStorage.removeItem(`${key}:before-merge`);
        } catch {}
        setNotice(
          "Starter code restored for this task. Previous edits were discarded. Run fresh checks after your repair.",
        );
        return response;
      }
      baseFiles.current = snapshot.files;
      if (snapshot.files === latest.current.files) {
        setDirty(snapshot.explanation !== latest.current.explanation);
        setResult(response.result || response.work?.result || null);
        try {
          if (!localFirst) localStorage.removeItem(key);
        } catch {}
        setNotice(
          action === "SAVE_REPAIR"
            ? "Progress saved."
            : action === "SUBMIT"
              ? response.work.state === "ACCEPTED"
                ? "Investigation accepted. Your completed task is saved."
                : "Investigation submitted. Check the saved task status."
              : "Checks finished.",
        );
      } else {
        try {
          if (localFirst)
            await writeFoundationDraft(key, {
              files: latest.current.files,
              explanation: latest.current.explanation,
              version: response.work.version,
              base: snapshot.files,
            });
          else
            localStorage.setItem(
              key,
              JSON.stringify({
                files: latest.current.files,
                explanation: latest.current.explanation,
                version: response.work.version,
                base: snapshot.files,
              }),
            );
        } catch {}
        setNotice(
          "Progress saved; your newer edits are still kept on this device.",
        );
      }
      if (action === "RUN_REPAIR" && snapshot.files === latest.current.files) {
        const outcome = response.result || response.work?.result;
        const feedback = foundationFeedbackKey(outcome, snapshot.files);
        if (outcome && feedback !== lastFeedback.current) {
          lastFeedback.current = feedback;
          talk(outcome.passed ? "passed" : "failed", outcome);
        } else setPanel("checks");
      }
      return response;
    } catch (error) {
      if (mounted.current)
        setNotice(`Your edits are retained. ${error.message}`);
    } finally {
      pending.current = false;
      if (mounted.current) setOperation(null);
    }
  }
  async function completeTask() {
    if (busy || operation) {
      setNotice(
        "A task request is already in progress. Wait for its result before submitting.",
      );
      return;
    }
    if (readOnly) {
      setNotice(
        "This task is locked or already submitted. Open your current unfinished task to continue.",
      );
      return;
    }
    if (result && !result.passed) {
      talk("failed", result);
      return;
    }
    if (!result?.passed) {
      await send("RUN_REPAIR");
      return;
    }
    if (explanation.trim().length < 30) {
      showDebrief();
      debriefRef.current?.focus();
      setNotice(
        "Tell us what you investigated and why the repair works before completing the task.",
      );
      return;
    }
    await send("SUBMIT");
  }
  const block = (e) => {
    if (!e.target.closest?.(".team-code-editor")) e.preventDefault();
  };
  async function restoreGuidedDraft() {
    if (busy || operation || readOnly || !localReady) return;
    setOperation("RESTORE_GUIDED_DRAFT");
    try {
      let backup = await readFoundationDraft(key + ":before-guided");
      if (!backup?.files && guidedBackupRef.current) {
        const response = await fetch(
          `/api/academy?view=submission&teamId=${encodeURIComponent(teamId || player?.teamId || "")}&workId=${encodeURIComponent(work._id)}&eventId=${encodeURIComponent(guidedBackupRef.current)}`,
          { cache: "no-store" },
        );
        const saved = await response.json();
        if (!response.ok)
          throw Error(saved.error || "The retained draft could not be loaded.");
        backup = saved.evidence;
      }
      if (!backup?.files)
        throw Error(
          "No earlier draft is available on this device or in the saved task history.",
        );
      await writeFoundationDraft(key + ":retained", {
        files,
        explanation,
        version: baseVersion.current,
      });
      await writeFoundationDraft(key, {
        files: backup.files,
        explanation: backup.explanation || "",
        version: baseVersion.current,
        base: baseFiles.current,
      });
      revision.current++;
      setFiles(backup.files);
      setExplanation(backup.explanation || "");
      setResult(null);
      setDirty(true);
      setPanel(null);
      setNotice(
        "Your earlier draft is open. The lighter draft was retained separately on this device.",
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setOperation(null);
    }
  }
  const blockShortcut = (e) => {
    if (e.target.closest?.(".team-code-editor")) return;
    if (
      ((e.ctrlKey || e.metaKey) &&
        ["c", "v", "x", "insert"].includes(e.key.toLowerCase())) ||
      (e.shiftKey && ["Insert", "Delete"].includes(e.key))
    )
      e.preventDefault();
  };
  if (!puzzle)
    return <p>Finish the previous task to open this investigation.</p>;
  return (
    <section
      className="foundation-mission"
      data-workspace-only={workspaceOnly || undefined}
      aria-label="Individual full-stack investigation"
    >
      <header className="foundation-mission-top">
        <div>
          <span className="eyebrow">
            LEVEL {work.level} / TASK {work.taskNumber ?? work.taskIndex + 1} OF {work.taskCount || work.expectedCoreTasks || 5}
          </span>
          <h3>{puzzle.title}</h3>
          <span className="foundation-duty">
            {puzzle.roleLabel || foundationRoleLabels[work.missionRole]}
          </span>
        </div>
        <span className="foundation-save-state" role="status">
          {operation === "SAVE_REPAIR"
            ? "Saving…"
            : localFirst
              ? localReady
                ? "Device draft"
                : "Opening device draft…"
              : dirty
                ? "Unsaved edits"
                : "Saved"}
        </span>
      </header>
      {!workspaceOnly && work.ownershipHistory?.length > 0 && work.ownershipHistory.at(-1)?.to === player?._id && (
        <p role="status">This task was transferred to you after a teammate became unavailable. Assignment follows accepted-task quality and recorded active task time. The saved code and original task order are preserved.</p>
      )}
      <div
        className="foundation-tools"
        role="toolbar"
        aria-label="Mission tools"
      >
        <div className="foundation-tool-context" role="group" aria-label="Task information">
        <button
          className="lab-tool"
          onClick={() => {
            closeConversation();
            setPanel("info");
          }}
          title="Mission information"
        >
          <Info size={17} />
          {workspaceOnly ? "Requirements" : "Info"}
        </button>
        {!staff && !workspaceOnly && (
          <button
            className="lab-tool"
            onClick={() => {
              talk(result?.passed ? "passed" : result ? "failed" : "welcome");
            }}
            title="Help me investigate"
          >
            <Compass size={17} />
            Guide
          </button>
        )}
        {!workspaceOnly && <button
          className="lab-tool"
          onClick={showChecks}
          title="View validation results"
        >
          <ClipboardCheck size={17} />
          Checks
          {result && (
            <span className={result.passed ? "lab-pass" : "lab-fail"}>
              {result.passed ? "Passed" : "Needs repair"}
            </span>
          )}
        </button>}
        </div>
        {!readOnly && (
          <div className="foundation-tool-actions" role="group" aria-label="Code actions">
            <button
              className="lab-tool"
              onClick={() => send("SAVE_REPAIR")}
              type="button"
              disabled={busy || Boolean(operation)}
            >
              <Save size={17} />
              Save
            </button>
            <button
              className="lab-tool"
              type="button"
              data-coach={guide?.target === "check" || undefined}
              onClick={() => send("RUN_REPAIR")}
              disabled={busy || Boolean(operation)}
            >
              <Play size={17} />
              {operation === "RUN_REPAIR" ? "Checking…" : "Check solution"}
            </button>
            <button
              className="lab-tool"
              onClick={() => {
                closeConversation();
                setPanel("restore");
              }}
              disabled={busy || Boolean(operation)}
              title="Discard edits and restore this task's starter code"
              type="button"
            >
              <RotateCcw size={17} />
              Restore default code
            </button>
            <button
              className="lab-tool lab-primary"
              type="button"
              onClick={showDebrief}
              disabled={busy || Boolean(operation)}
            >
              <Send size={17} />
              Submit task
            </button>
          </div>
        )}
      </div>
      {!staff && (
        <FoundationConversation
          player={player}
          work={work}
          conversation={
            conversation || (guide ? walkthroughConversation : null)
          }
          result={conversation?.result || result}
          stale={Boolean(conversation?.result && conversation.files !== files)}
          step={guideStep}
          busy={busy || Boolean(operation)}
          onNext={() =>
            guideStep === foundationWalkthrough.length - 1
              ? closeConversation()
              : setGuideStep((value) => value + 1)
          }
          onSkip={closeConversation}
          onClose={closeConversation}
          onTalk={() =>
            talk(result?.passed ? "passed" : result ? "failed" : "welcome")
          }
          onChecks={showChecks}
          onFile={openFile}
          onDebrief={showDebrief}
          onWalkthrough={workspaceOnly ? () => { closeConversation(); setPanel("info"); } : beginWalkthrough}
          onCrew={
            onCrewProgress
              ? () => {
                  closeConversation();
                  onCrewProgress();
                }
              : undefined
          }
        />
      )}
      {workspaceOnly && !staff && work.state === "ACCEPTED" && !panel && <section className="foundation-completion" aria-label="Task completion">
        <h4>Task {work.taskNumber ?? work.taskIndex + 1} completed</h4>
        <p>Your repair and explanation are saved. Open Objectives to choose your next assigned task or view team progress.</p>
        <Link className="lab-tool lab-primary" href={`/gamer/objectives?level=${work.level}`}>View next objective</Link>
      </section>}
      {notice && !panel && !(workspaceOnly && work.state === "ACCEPTED") && (
        <p
          className="foundation-action-status"
          role="status"
          aria-live="polite"
        >
          {notice}
        </p>
      )}
      {localConflict && (
        <section className="callout" aria-label="Choose a saved draft">
          <p>
            A newer server checkpoint exists. Your device draft is retained
            separately.
          </p>
          <button className="lab-tool" onClick={() => setLocalConflict(false)}>
            Continue this device's draft
          </button>
          <button
            className="lab-tool"
            onClick={async () => {
              await writeFoundationDraft(key + ":retained", {
                files,
                explanation,
                version: baseVersion.current,
              });
              setFiles(puzzle.files);
              setExplanation(work.evidence?.explanation || "");
              setResult(null);
              setLocalConflict(false);
              setDirty(true);
            }}
          >
            Load server checkpoint
          </button>
        </section>
      )}
      {!readOnly && work.version !== baseVersion.current && (
        <section
          className="callout"
          aria-label="Resolve saved revision conflict"
        >
          <p>
            A newer saved revision is available. Your draft remains on this
            device.
          </p>
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              const merged = mergeTeamFiles(
                baseFiles.current,
                files,
                puzzle.files,
              );
              setFiles(merged.files);
              setConflicts(merged.conflicts);
              setDirty(true);
              setResult(null);
              if (!merged.conflicts.length) {
                baseVersion.current = work.version;
                baseFiles.current = puzzle.files;
                setNotice(
                  "Merged non-overlapping changes. Inspect the project and run checks before submitting.",
                );
              } else
                setNotice(
                  "These files have overlapping changes. Compare the saved versions below, edit your draft, then explicitly apply your inspected draft.",
                );
            }}
          >
            Merge latest saved changes
          </button>
          {conflicts.map((file) => (
            <section
              key={file}
              onCopyCapture={block}
              onDragStartCapture={block}
            >
              <h4>Saved version: {file}</h4>
              <pre>{puzzle.files[file]}</pre>
            </section>
          ))}
          {conflicts.length > 0 && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                try {
                  localStorage.setItem(
                    `${key}:before-merge`,
                    JSON.stringify({
                      files,
                      base: baseFiles.current,
                      version: baseVersion.current,
                    }),
                  );
                } catch {}
                baseVersion.current = work.version;
                baseFiles.current = puzzle.files;
                setConflicts([]);
                setDirty(true);
                setNotice(
                  "Your inspected draft now targets the latest revision. Save progress and run checks.",
                );
              }}
            >
              Use my inspected draft on the latest revision
            </button>
          )}
        </section>
      )}
      {notice.includes("older revision") && (
        <button
          className="btn"
          disabled={readOnly || busy}
          onClick={() => {
            try {
              const draft = JSON.parse(localStorage.getItem(key));
              setFiles(draft.files);
              baseFiles.current = draft.base || puzzle.files;
              baseVersion.current = draft.version;
              setExplanation(draft.explanation || "");
              setDirty(true);
              setResult(null);
              setNotice(
                "Recovered the local draft. Inspect it before saving over the current revision.",
              );
            } catch {
              setNotice("The local draft could not be read.");
            }
          }}
        >
          Inspect retained draft
        </button>
      )}
          {!workspaceOnly && <section
            className="foundation-required"
            data-coach={guide?.target === "required" || undefined}
            aria-label="Required output"
          >
            <header>
              <ClipboardCheck size={17} />
              <h4>Required output</h4>
              <span>Target behaviour</span>
            </header>
            <div className="foundation-required-body">
              <h4>{puzzle.output?.title || "Mission contract"}</h4>
              {puzzle.guidance?.observe && (
                <p className="foundation-observation">
                  <strong>Try it:</strong> {puzzle.guidance.observe}
                </p>
              )}
              <RequiredResult output={puzzle.output}/>
              <ul>
                {puzzle.requirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </section>}
      <LabWorkspace storageKey={`foundation:${player?._id || work.userId}`} panels={[{id:"files",label:"Files",selector:".foundation-files"},{id:"editor",label:"Editor",selector:".foundation-source"},{id:"output",label:"Output",selector:".foundation-runtime"},{id:"terminal",label:"Terminal",selector:".foundation-terminal-pane"}]} flatten={[".foundation-console",".foundation-workspace",".foundation-output-column",".foundation-actual-slot"]}>
      <div className="foundation-console">
        <div
          className="foundation-workspace"
          onCopyCapture={block}
          onCutCapture={block}
          onPasteCapture={block}
          onDragStartCapture={block}
          onDragOverCapture={block}
          onDropCapture={block}
          onKeyDownCapture={blockShortcut}
          draggable={false}
        >
          <nav
            className="foundation-files"
            aria-label="Investigation project files"
          >
            <div
              className="foundation-file-heading"
              data-coach={guide?.target === "files" || undefined}
            >
              <strong>
                {allFiles ? "Project files" : "Investigation files"}
              </strong>
              <button
                className="lab-tool"
                onClick={() => setAllFiles((value) => !value)}
                aria-pressed={allFiles}
              >
                <Files size={15} />
                {allFiles ? "Relevant files" : "All files"}
              </button>
            </div>
            {[...new Set(visibleFiles.map(foundationFileGroup))].map(
              (group) => (
                <section key={group} aria-label={group}>
                  <h5>{group}</h5>
                  {visibleFiles
                    .filter((file) => foundationFileGroup(file) === group)
                    .map((file) => (
                      <button
                        type="button"
                        key={file}
                        aria-current={file === path ? "page" : undefined}
                        className={
                          codeCheckErrors(result?.checks).some(
                            (error) => error.file === file,
                          )
                            ? "has-code-error"
                            : ""
                        }
                        onClick={() => setPath(file)}
                      >
                        <FolderCode size={14} />
                        <span>{file}</span>
                        {assignedFile && (
                          <small>
                            {file === assignedFile ? "Repair" : "Read only"}
                          </small>
                        )}
                        {!puzzle.investigation && hintFiles.includes(file) && (
                          <span
                            className="foundation-file-clue"
                            title="File to investigate"
                            aria-label="File to investigate"
                          >
                            •
                          </span>
                        )}
                      </button>
                    ))}
                </section>
              ),
            )}
          </nav>
          <div
            className="foundation-source"
            data-coach={guide?.target === "editor" || undefined}
          >
            <h4>{path}</h4>
            {contextOnly && (
              <p className="foundation-context-note">
                Read for context · your repair belongs in{" "}
                <button
                  type="button"
                  className="lab-tool"
                  onClick={() => openFile(assignedFile)}
                >
                  {assignedFile}
                </button>
                {!readOnly &&
                  files[path] !== puzzle.starterFiles?.[path] &&
                  puzzle.starterFiles?.[path] !== undefined && (
                    <button
                      type="button"
                      className="lab-tool"
                      onClick={() => {
                        revision.current++;
                        setFiles((previous) => ({
                          ...previous,
                          [path]: puzzle.starterFiles[path],
                        }));
                        setDirty(true);
                        setResult(null);
                      }}
                    >
                      <RotateCcw size={14} /> Restore this context file in my
                      draft
                    </button>
                  )}
              </p>
            )}
            {codeCheckErrors(result?.checks).some(
              (error) => error.file === path,
            ) && (
              <button
                id="foundation-inline-error"
                className="foundation-inline-error"
                onClick={() => setPanel("checks")}
              >
                <AlertCircle size={15} />
                This file has an unmet requirement. Open Checks for details.
              </button>
            )}
            <Editor
              assessed
              onAssessmentSignal={reportInput}
              invalid={codeCheckErrors(result?.checks).some(
                (error) => error.file === path,
              )}
              describedBy={
                codeCheckErrors(result?.checks).some(
                  (error) => error.file === path,
                )
                  ? "foundation-inline-error"
                  : undefined
              }
              path={path}
              value={files[path] || ""}
              onChange={edit}
              onSave={() => send("SAVE_REPAIR")}
              disabled={readOnly || contextOnly || Boolean(operation)}
            />
          </div>
        </div>
        <aside className="foundation-output-column">

          <div
            className="foundation-actual-slot"
            data-coach={guide?.target === "actual" || undefined}
          >
            <Runtime
              onFile={openFile}
              key={work._id + ":" + runtimeEpoch}
              files={files}
              level={work.level}
              work={work}
              teamId={teamId}
            />
          </div>
        </aside>
      </div>
      </LabWorkspace>
      {panel && (
        <FoundationPanel
          title={
            {
              info: "Mission information",
              guide: "Your investigation guide",
              checks: "Solution checks",
              restore: "Restore default code",
              lighter: "Use a lighter starter",
              debrief: work.state === "ACCEPTED" ? "Task completed" : "Submit your investigation",
            }[panel]
          }
          onClose={() => {
            if (!operation) setPanel(null);
          }}
        >
          {notice && !(workspaceOnly && work.state === "ACCEPTED") && (
            <p
              className="foundation-action-status"
              role="status"
              aria-live="polite"
            >
              {notice}
            </p>
          )}
          {panel === "info" && (
            <>
              <p>{puzzle.goal}</p>
              {workspaceOnly && puzzle.output && <section className="objectives-example"><h4>Example input and expected result</h4><pre>{JSON.stringify(puzzle.output, null, 2)}</pre></section>}
              <FoundationBrief
                investigation={puzzle.investigation}
                onFile={openFile}
              />
              <h4>Mission requirements</h4>
              <ul>
                {puzzle.requirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <h4>How to play</h4>
              {!readOnly &&
                isLearningFoundation(work.assignmentVersion) &&
                work.starterMode !== guidedStarterMode && (
                  <button
                    type="button"
                    className="lab-tool"
                    onClick={() => setPanel("lighter")}
                  >
                    <Compass size={17} /> Use a lighter starter
                  </button>
                )}
              {!readOnly && work.guidedBackupId && (
                <button
                  type="button"
                  className="lab-tool"
                  disabled={Boolean(operation)}
                  onClick={restoreGuidedDraft}
                >
                  <RotateCcw size={17} /> Reopen draft from before lighter
                  starter
                </button>
              )}
              <p className="foundation-observation">
                Use Run to observe your application and its terminal output.
                Check solution separately verifies the repair requirements. Keep
                unrelated crew files and supplied tests intact.
              </p>
              <ol>
                <li>Inspect the files and required output.</li>
                <li>
                  Run the app to observe its behaviour, then type your repair.
                </li>
                <li>
                  Check solution validates the current code. Editing code
                  requires fresh checks.
                </li>
                <li>
                  Submit task opens your explanation and final confirmation.
                </li>
              </ol>
              <p>
                Runtime tests use isolated disposable memory records and
                Mongoose schema validation. This task does not connect to a
                college database.
              </p>
              <p>
                Restore default code discards this task's edits and restores the
                original unsolved starter files. Completed work and rewards stay
                intact.
              </p>
            </>
          )}
          {panel === "checks" && (
            <>
              <p role="status">
                {!result
                  ? "No current checks. Use Check solution after editing your files."
                  : result.passed
                    ? "All task checks passed. Explain your repair and submit the task."
                    : result.verification === "SOURCE_CONTRACT"
                      ? "Automatic verification is incomplete. Read the specific file/field below; this result does not prove the running output is wrong."
                      : "Repair the unmet requirements below, then check again."}
              </p>
              <CodeFieldErrors
                checks={result?.checks}
                id="foundation-code-errors"
                onSelectFile={openFile}
              />
              {result?.checks?.map((check) => (
                <div
                  key={check.label}
                  className={
                    check.passed
                      ? "foundation-check-pass"
                      : "foundation-check-fail"
                  }
                >
                  <span>
                    {check.passed ? (
                      <Check size={16} />
                    ) : (
                      <AlertCircle size={16} />
                    )}
                    <strong>{check.label}</strong>
                  </span>
                  <p>{check.passed ? "Passed" : check.message}</p>
                </div>
              ))}
              {!readOnly && (
                <button
                  className="lab-tool lab-primary"
                  disabled={busy}
                  onClick={() => send("RUN_REPAIR")}
                  type="button"
                >
                  <Play size={16} />
                  Check solution
                </button>
              )}
            </>
          )}
          {panel === "lighter" && (
            <>
              <p>
                This keeps the same task and expected behaviour, with{" "}
                {work.level === 1 ? "one focused fault" : "two related faults"}{" "}
                to investigate. The faulty lines will not be marked.
              </p>
              <p>
                Only your assigned file returns to a lighter unsolved starter.
                Your current device draft and saved checkpoint are retained in
                task history for you and your commanders, and you can reopen the
                earlier draft from Info. Teammates' code and completed work are
                unaffected. No energy or stars are deducted.
              </p>
              <div className="button-row">
                <button
                  type="button"
                  className="lab-tool"
                  disabled={Boolean(operation)}
                  onClick={() => setPanel("info")}
                >
                  Keep my current draft
                </button>
                <button
                  type="button"
                  className="lab-tool lab-primary"
                  disabled={
                    busy || Boolean(operation) || localConflict || !localReady
                  }
                  onClick={() => send("ENABLE_GUIDED_STARTER")}
                >
                  <Compass size={17} />{" "}
                  {operation
                    ? "Preparing…"
                    : "Retain draft and use lighter starter"}
                </button>
              </div>
            </>
          )}
          {panel === "restore" && (
            <>
              <p>Discard your changes and restore the starter code?</p>
              <p>
                All files in this task will return to their original unsolved
                state. Your current edits and explanation will be discarded
                without saving them first. This also updates the saved draft.
              </p>
              <div className="button-row">
                <button
                  className="lab-tool"
                  disabled={Boolean(operation)}
                  onClick={() => setPanel(null)}
                >
                  Keep my edits
                </button>
                <button
                  className="lab-tool lab-danger"
                  disabled={busy || Boolean(operation) || readOnly}
                  onClick={() => send("RESTORE_DEFAULTS")}
                >
                  <RotateCcw size={16} />
                  {operation === "RESTORE_DEFAULTS"
                    ? "Restoring…"
                    : "Discard edits and restore"}
                </button>
              </div>
              {notice && <p role="status">{notice}</p>}
            </>
          )}
          {panel === "debrief" && workspaceOnly && !staff && work.state === "ACCEPTED" && <section className="foundation-completion" aria-label="Task completion">
            <h4>Task {work.taskNumber ?? work.taskIndex + 1} completed</h4>
            <p>Your repair and explanation are saved. Open Objectives to choose your next assigned task or view team progress.</p>
            <Link className="lab-tool lab-primary" href={`/gamer/objectives?level=${work.level}`}>View next objective</Link>
          </section>}
          {panel === "debrief" && !readOnly && (
            <>
              <label>
                What did you investigate and repair?
                <textarea
                  ref={debriefRef}
                  aria-invalid={Boolean(
                    result?.passed && explanation.trim().length < 30,
                  )}
                  aria-describedby="foundation-explanation-error"
                  rows={3}
                  maxLength={2000}
                  value={explanation}
                  onChange={(e) => {
                    revision.current++;
                    setExplanation(e.target.value);
                    setDirty(true);
                  }}
                />
              </label>
              <small
                id="foundation-explanation-error"
                className={
                  result?.passed && explanation.trim().length < 30
                    ? "field-validation-error"
                    : "muted"
                }
              >
                {explanation.trim().length < 30
                  ? `Explain your investigation and the repair. ${30 - explanation.trim().length} more characters needed (30 minimum).`
                  : "Explanation requirement met."}
              </small>
              <div className="button-row">
                <button
                  type="button"
                  className="lab-tool"
                  onClick={() => setPanel("checks")}
                >
                  <ClipboardCheck size={16} />
                  View checks
                </button>
                <button
                  className="lab-tool lab-primary"
                  type="button"
                  disabled={busy || Boolean(operation)}
                  aria-describedby="foundation-submit-status"
                  onClick={completeTask}
                >
                  <Send size={16} />
                  {operation === "SUBMIT"
                    ? "Submitting…"
                    : "Complete task " + (work.taskNumber ?? work.taskIndex + 1)}
                </button>
              </div>
              <p id="foundation-submit-status" role="status">
                {submission.message}
              </p>
            </>
          )}
        </FoundationPanel>
      )}
    </section>
  );
}
