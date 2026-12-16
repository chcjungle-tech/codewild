from pathlib import Path
import html, json, re
from xml.sax.saxutils import escape
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white
from reportlab.platypus import Paragraph, Table, TableStyle
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT

ROOT = Path(__file__).resolve().parent
NAVY='#152d39'; GREEN='#146653'; AMBER='#9a5713'; INK='#213b48'; MUTED='#5b6e76'; LINE='#d9e2e4'

pages = [
dict(kicker='REVIEW AT A GLANCE', title='Phase 1: original plan vs current app',
 subtitle='A level-by-level comparison for discussion | 16 December 2026',
 takeaway='The learning sequence remains recognisable. Mission count, technical context, timing and progression have changed.',
 columns=['Level','Original source contract','Current flight implementation','Assessment'], widths=[.07,.32,.39,.22],
 rows=[
 ['1','Discover: one independent research activity.','Research + a separate claim-check mission.','Changed structure'],
 ['2','Conflicting instructions + Vanishing Alumni technical case.','Conflicting instructions + Lost Flight Signal scenarios.','Changed technical context'],
 ['3','Two STORY games: explain clues and trace an app action.','Two guided Signal Lab missions; flight-themed application examples.','Core goals retained'],
 ['4','Two FIRE games: test a claim and investigate permissions.','Same two case types, with interactive investigation practice.','Core goals retained'],
 ['5','Repeat original research + a 15-question quiz.','Same two assessment types; research workbench and shared timer.','Core tasks retained; method changed']],
 note='Count: 9 original core activities → 10 current missions. “Level” maps to the originals’ “Day”; extra classes, Showcases and daily challenges are outside this count.',
 evidence='Originals: D1–D5 §3. Current: C1, C2, C5, C8. See evidence index on page 8.'),
dict(kicker='LEVEL 1 / ORIGINAL DAY 1',title='Discover: baseline → guided verification',
 subtitle='Original purpose: capture independent research ability before STORY or FIRE teaching.',
 takeaway='A second required mission is a later addition. The original already expected verification inside the AI conversation.',
 columns=['Compare','Original requirement','Current app code','Difference'],widths=[.14,.29,.36,.21],
 rows=[
 ['Activities','One: Discovery Research (D1-R01).','Explore with AI, followed by Check one claim. Both required on new claim-check attempts.','Added mission'],
 ['Question choice','Four configurable genres; repeated genre choices allowed.','Research-choice mode offers seven cards, then three questions; a genre is exclusive within the research group. Four-genre scheduled mode also remains.','Changed; mode dependent'],
 ['Evidence','One shared AI thread containing investigation, verification and explanation.','Shared chat + a separate claim, HTTPS source, verdict and explanation of at least 20 words.','Additional deliverable'],
 ['Time','90-minute research attempt.','New completion-flight attempts: 30 minutes shared by research and claim check. Scheduled baseline policy retains 90 minutes.','Shorter flight window'],
 ['Assessment','Private /33 baseline: external AI and independent human ratings combined 50/50.','Automatic stars check readable/relevant chat, follow-ups, comparison, sources and claim completion; staff overrides remain. Original rubric machinery also remains.','Different progression result']],
 note='Impact: extra verification workload is placed inside a shorter flight attempt. Older saved attempts may not require the added claim check.',
 evidence='Original: D1 §§1,3,5B. Current: C1, C3, C4, C5, C6.'),
dict(kicker='LEVEL 2 / ORIGINAL DAY 2',title='Explore: Alumni systems → flight mysteries',
 subtitle='Original purpose: investigate everyday conflicts and a full-stack industry problem, before formal STORY/FIRE.',
 takeaway='The first mission stays close to the source. The second keeps diagnostic thinking but changes its technical setting.',
 columns=['Compare','Original requirement','Current app code','Difference'],widths=[.14,.29,.36,.21],
 rows=[
 ['Mission 1','The Conflicting Instructions: three findings, two clarification questions and one stakeholder message.','Same activity ID, scenario categories and required answer fields; comic-led presentation.','Retained'],
 ['Mission 2','The Vanishing Alumni: diagnose discrepancies in Search Results, Event Registrations, Placement Records or Alumni Chapters.','The Lost Flight Signal: Navigation Beacon, Weather Echo, Supply Manifest or Radio Relay.','Replaced scenarios'],
 ['Learning evidence','Use UI, API and database clues to identify a suspected layer; propose exactly two checks and an MC update.','Cause, evidence, two checks and update remain. Starter cases emphasise stale displays, timestamps, filters and duplicate messages.','Reasoning retained; explicit full-stack context reduced'],
 ['Time','60 minutes for each investigation: 120 minutes total.','New Levels 2–5 attempts use one 30-minute timer for both parts.','120 → 30 minutes'],
 ['Result','General game contributes up to 5 readiness points; technical game up to 4, through rubric assessment.','Automatic combined level stars; required fields, note effort and timing checked. Separate readiness assessment code remains.','Added level-result layer']],
 note='Impact: the flight theme fits the current story, but the original Alumni-record investigation is no longer the default starter case.',
 evidence='Original: D2 §§1,3. Current: C2, C3, C7, C8, C9.'),
dict(kicker='LEVEL 3 / ORIGINAL DAY 3',title='STORY: explain clearly → guided Signal Lab',
 subtitle='Original purpose: explain evidence and a request-response journey using five STORY fields.',
 takeaway='Both core learning goals remain. Guided practice and stricter automatic checks change how learners complete the level.',
 columns=['Compare','Original requirement','Current app code','Difference'],widths=[.14,.29,.36,.21],
 rows=[
 ['Mission 1','The Clue That Does Not Fit: explain conflicting clues using STORY, evidence and uncertainty.','Explain a clue: read a case, choose/test an explanation, then submit written STORY evidence.','Core retained; practice added'],
 ['Mission 2','Follow That Click!: order application components and explain roles, failure point and analogy limits.','Follow a click: build/test Browser → API → Server → Database → Response → Screen; explain the same concepts.','Core retained'],
 ['Case setting','Login, Search Alumni, Update Profile and Event Registration variants.','Crew Login, Search Flight Logs, Update Crew Profile and Supply Request starter variants.','Reframed examples'],
 ['Time','Two separate 60-minute games.','One 30-minute timer across both new mission attempts.','120 → 30 minutes'],
 ['How quality is judged','Structured STORY and rubric assessment; accept defensible variant pathways defined by curriculum.','Written fields remain. Automatic star effort checks require the saved exact component order and sufficient/distinct notes; staff review remains.','Narrower automatic high-star criterion']],
 note='STORY remains: Set scene; Tell need; Outline how it works; Relate to concept; Your takeaway/analogy limits. Practice alone does not complete the missions.',
 evidence='Original: D3 §§1,3. Current: C2, C3, C7, C8, C10.'),
dict(kicker='LEVEL 4 / ORIGINAL DAY 4',title='FIRE: structured investigation retained',
 subtitle='Original purpose: frame, integrate, reason and experiment on a general claim and an access-control fault.',
 takeaway='This is the closest match in activity structure and subject matter. The largest differences are timing and presentation.',
 columns=['Compare','Original requirement','Current app code','Difference'],widths=[.14,.29,.36,.21],
 rows=[
 ['Mission 1','The Impossible Claim: assess conflicting evidence, uncertainty and a fair verification plan.','Same activity; dossiers, clue interactions and a practice tray illustrate evidence lost by selecting only successful examples.','Core retained; practice added'],
 ['Mission 2','The Wrong Door: Excess Access, Missing Access, UI/API Mismatch or Identity Mismatch.','Same four variant categories, reframed as a flight-training/crew application.','Core retained; setting changed'],
 ['Required output','FIRE fields plus evidence/uncertainty; technical layer, diagnostic checks, remediation and MC update.','These fields remain. Sandbox compares sign-in-only access with ownership checks; it does not certify every custom case.','Evidence structure retained'],
 ['Time','60 minutes per investigation.','30 minutes total for both parts on new attempts.','120 → 30 minutes'],
 ['Assessment','Scenario-linked rubric and valid alternative cause paths; code not required.','Automatic level stars use completeness, note effort and timing, alongside staff overrides and separate assessment workflows.','Added automatic level result']],
 note='Impact: the core FIRE and permissions concepts survive. A narrow simulation is a teaching aid, so written diagnostic reasoning remains necessary.',
 evidence='Original: D4 §§3,8. Current: C2, C3, C7, C8, C11.'),
dict(kicker='LEVEL 5 / ORIGINAL DAY 5',title='Prove: same assessments, different evidence route',
 subtitle='Original purpose: repeat the baseline question fairly, assess full-stack knowledge and determine readiness.',
 takeaway='The repeat research and 15-question quiz remain. Their combined time and the final clearance route differ materially.',
 columns=['Compare','Original requirement','Current app code','Difference'],widths=[.14,.29,.36,.21],
 rows=[
 ['Research repeat','Same Day 1 genre/question version; fresh AI URL, four FIRE fields, five STORY fields, evidence and reflection.','Same pinned question and fresh-link requirement. Current workbench captures at least two claims, connected source excerpts, a prediction/observation, finding and reflection.','Core retained; evidence route changed'],
 ['Written reasoning','Learner submits separate FIRE and STORY responses.','Workbench generates canonical FIRE/STORY field values from captured claims, evidence, tests and findings; legacy/manual paths also remain.','Different authorship format'],
 ['Quiz','15 single-answer questions, 30 minutes; correct/15 × 3 readiness points.','15 keyed questions retained. Quiz ≥80% is one condition for strong-effort level stars, rather than a general completion threshold.','Added star criterion'],
 ['Time','90-minute Fitness Test + 30-minute quiz: 120 minutes total.','One 30-minute timer for both new attempts; either checkpoint may be taken first.','120 → 30 minutes'],
 ['Clearance','Weighted /100 readiness; ≥70 clears, below 70 leads to Saturday rescue; MC signoff and CC publication.','Completion-flight release checks five completed levels, staff review/approval and holds. Separate weighted-readiness path remains; code default clearance there is 60.','Different gate; default mismatch']],
 note='The 60% figure is a source-code default, not a verified live-cohort setting. The flight completion gate is separate from that numerical readiness setting.',
 evidence='Original: D5 §§3,5B,8. Current: C3, C7, C8, C12, C13, C14.'),
dict(kicker='ACROSS ALL FIVE LEVELS',title='Programme rules that change the experience',
 subtitle='These differences affect the entire Phase 1 journey, even when a mission’s subject is unchanged.',
 takeaway='The original is a staff-released teaching week. The current flight route is completion based, with additional game feedback.',
 columns=['Area','Original requirement','Current flight implementation','Assessment'],widths=[.15,.29,.36,.20],
 rows=[
 ['Next level','MC/CC closes one day and explicitly opens the next; no learner self-unlock.','CC launches first-part learning; prepared levels become available sequentially as the learner completes them. Scheduled release path still exists.','Changed progression'],
 ['Attendance','Clock-in, official SOD agenda, class recaps, EOD and professional evidence are part of Week 1.','Completion-flight route ignores attendance hours and hides clock-in/out prompts. Related scheduled-programme tools remain.','Changed flight obligations'],
 ['Rewards / retries','Energy remains 5/5; trophies capped at 20 on Day 1 and 30 on Days 2–5. No Week 1 energy loss.','Stars award level trophies and progressive XP. Optional retries cost 1 energy; every 3 energy spent costs a life. Ordinary starts/submissions are free.','Added retry economy'],
 ['Marks vs stars','Criterion-based external assessment; preserve original baseline and like-for-like reassessment.','Automatic star results drive level completion; staff may correct them. Original rubric/readiness code also remains. Stars do not certify factual correctness.','Parallel result systems'],
 ['Game presentation','Reusable configurable game engine with role-scoped views.','Helicopter map, Kiko, comics, simulations and celebrations are added to the learning activities.','Presentation additions'],
 ['What is not proved','Originals define required behaviour and acceptance gates.','This review reads current local code/docs; it does not inspect live cohort settings, deployed screens or classroom acceptance.','Verification boundary']],
 note='Differences are not automatically defects. Restoring the original contract would be a product decision; this report does not modify the app or learner records.',
 evidence='Original: S §§B–F; D1–D5. Current: C3, C6, C8, C9, C13–C16.'),
]

source_index = [
 ('S / D1–D5','Original evidence','Shared technical handover + Day 1–5 Functional Spec V1. Activity contracts: §3; assessment: §5B; acceptance: §8. All from CODEWILD_Week1_Daily_Functional_Specs_V1.zip.'),
 ('C1–C2','Current objectives / activities','C1 lib/level-objectives.js; C2 lib/week-one-catalog.js.'),
 ('C3–C6','Timing / research / baseline','C3 lib/flight-timing.js + lib/week-one-activities.js + lib/day-one.js; C4 lib/research-engine.js + lib/research.js; C5 lib/level-one-rules.js + lib/first-discovery-check.js; C6 lib/day-one-rules.js + lib/day-one-policy.js.'),
 ('C7–C10','Content / scoring / progression','C7 lib/flight-starter-content.js; C8 lib/week-one-level-rules.js; C9 lib/flight-progression.js + lib/flight-progression-admin.js; C10 docs/level-three-gameplay.md + lib/level-three-missions.js.'),
 ('C11–C12','Investigation experiences','C11 docs/flight-finale-gameplay.md; C12 lib/research-investigation.js + components/FinalFlightTrial.js + components/ResearchWorkbench.js.'),
 ('C13–C16','Clearance / settings / retries','C13 lib/flight-graduation.js; C14 lib/week-one-program-rules.js + lib/week-one-outcomes.js; C15 lib/player-level-retry.js + lib/mission-energy.js; C16 docs/first-part-game.md + docs/phase-one-experience.md.'),
]

W,H=841.89,595.28
styles={
 'cell':ParagraphStyle('cell',fontName='Helvetica',fontSize=9,leading=12.2,textColor=HexColor(INK)),
 'head':ParagraphStyle('head',fontName='Helvetica-Bold',fontSize=8.7,leading=11,textColor=white),
 'small':ParagraphStyle('small',fontName='Helvetica',fontSize=8.5,leading=11.3,textColor=HexColor(MUTED)),
 'lead':ParagraphStyle('lead',fontName='Helvetica-Bold',fontSize=12,leading=16,textColor=HexColor(NAVY)),
 'title':ParagraphStyle('title',fontName='Helvetica-Bold',fontSize=25,leading=29,textColor=HexColor(NAVY)),
 'sub':ParagraphStyle('sub',fontName='Helvetica',fontSize=10,leading=14,textColor=HexColor(MUTED)),
}
def p(text,style='cell'):
 return Paragraph(escape(text).replace('≥','&gt;=').replace('→','&rarr;').replace('§§','sections ').replace('§','section '), styles[style])
def para(c,text,x,y,width,style='cell'):
 obj=p(text,style); _,height=obj.wrap(width,H); obj.drawOn(c,x,y-height); return y-height
def table(c,headers,rows,widths,x,y,width):
 data=[[p(t,'head') for t in headers]]+[[p(t) for t in row] for row in rows]
 t=Table(data,colWidths=[width*z for z in widths],hAlign='LEFT')
 t.setStyle(TableStyle([
  ('BACKGROUND',(0,0),(-1,0),HexColor(NAVY)),('VALIGN',(0,0),(-1,-1),'TOP'),
  ('LEFTPADDING',(0,0),(-1,-1),10),('RIGHTPADDING',(0,0),(-1,-1),10),
  ('TOPPADDING',(0,0),(-1,0),9),('BOTTOMPADDING',(0,0),(-1,0),9),
  ('TOPPADDING',(0,1),(-1,-1),9),('BOTTOMPADDING',(0,1),(-1,-1),9),
  ('ROWBACKGROUNDS',(0,1),(-1,-1),[white,HexColor('#f0f5f4')]),
  ('LINEBELOW',(0,1),(-1,-1),.4,HexColor(LINE)),
 ]))
 _,height=t.wrap(width,H)
 if y-height<85: raise ValueError(f'Table overflows: {y-height}')
 t.drawOn(c,x,y-height); return y-height
def chrome(c,num,kicker,title,subtitle):
 c.setFillColor(HexColor(GREEN)); c.rect(0,H-8,W,8,fill=1,stroke=0)
 c.setFont('Helvetica-Bold',8); c.setFillColor(HexColor(GREEN)); c.drawString(34,H-35,kicker)
 y=para(c,title,34,H-49,W-68,'title')
 para(c,subtitle,34,y-8,W-68,'sub')
 c.setStrokeColor(HexColor(LINE)); c.line(34,31,W-34,31)
 c.setFont('Helvetica',8);c.setFillColor(HexColor(MUTED));c.drawString(34,19,'VOW / CODEWILD  |  Original requirements vs current local implementation')
 c.drawRightString(W-34,19,f'{num} / 8')

def build_pdf():
 file=ROOT/'Phase_1_Original_vs_Current.pdf'
 c=canvas.Canvas(str(file),pagesize=(W,H))
 c.setTitle('Phase 1: original requirements vs current app')
 c.setAuthor('Project review')
 metrics=[]
 for num,page in enumerate(pages,1):
  chrome(c,num,page['kicker'],page['title'],page['subtitle'])
  end=table(c,page['columns'],page['rows'],page['widths'],34,H-125,W-68)
  # Fixed bottom takeaway: always separate from the comparison rows.
  y=end-13
  obj=p(page['takeaway'],'lead');_,bh=obj.wrap(W-92,H)
  c.setFillColor(HexColor('#e5f1eb'));c.roundRect(34,y-bh-16,W-68,bh+16,5,fill=1,stroke=0)
  obj.drawOn(c,46,y-bh-8)
  y=y-bh-25
  y=para(c,page['note'],34,y,W-68,'small')
  y=para(c,page['evidence'],34,y-7,W-68,'small')
  if y<40: raise ValueError(f'Page {num} bottom overflow {y}')
  metrics.append({'page':num,'content_bottom':round(y,1),'table_bottom':round(end,1)})
  c.showPage()
 chrome(c,8,'EVIDENCE & REVIEW SCOPE','How to read and verify this report','Source references used on pages 1–7 | Review date: 16 December 2026')
 end=table(c,['Reference','Evidence group','Files / sections'],source_index,[.13,.24,.63],34,H-125,W-68)
 y=end-15
 y=para(c,'Scope: current local checkout, including uncommitted changes; HEAD 16a4f1c. No live website, database or cohort settings were inspected. No application files or learner records were changed for this comparison.',34,y,W-68,'small')
 y=para(c,'Interpretation: “Retained” describes the implemented learning structure, not proof of full classroom acceptance. Current code supports saved historical attempts, custom content and a separate scheduled route; the flight defaults in this report are not universal historical behaviour.',34,y-8,W-68,'small')
 y=para(c,'Original files: outputs/original-week-one-specs/. Original-source summary: docs/phase-one-original-source-requirements.md. The interactive HTML companion links directly to the source files.',34,y-8,W-68,'small')
 if y<40:raise ValueError('Source page overflow')
 c.save()
 (ROOT/'layout-checks.json').write_text(json.dumps(metrics,indent=2))

def build_html():
 def esc(x):return html.escape(str(x))
 links=''.join(f'<a href="#page-{i}">{"Overview" if i==1 else "Level "+str(i-1) if i<7 else "Shared rules"}</a>' for i in range(1,8))
 blocks=[]
 for i,page in enumerate(pages,1):
  head=''.join('<th>'+esc(x)+'</th>' for x in page['columns'])
  rows=''.join('<tr>'+''.join(f'<td>{esc(x)}</td>' for x in row)+'</tr>' for row in page['rows'])
  blocks.append(f'<section id="page-{i}"><div class="kicker">{esc(page["kicker"])}</div><h1>{esc(page["title"])}</h1><p class="subtitle">{esc(page["subtitle"])}</p><div class="table-scroll"><table><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div><div class="takeaway">{esc(page["takeaway"])}</div><p class="note">{esc(page["note"])}</p><p class="evidence">{esc(page["evidence"])}</p></section>')
 sources=''.join('<tr>'+''.join('<td>'+esc(v)+'</td>' for v in row)+'</tr>' for row in source_index)
 originals=''.join(f'<li><a href="../original-week-one-specs/CODEWILD_Week1_{name}_V1.docx">{esc(label)}</a></li>' for name,label in [('Shared_Technical_Handover','Shared technical handover')]+[(f'Day{i}_Functional_Spec',f'Day {i} original specification') for i in range(1,6)])
 codepaths=sorted(set(re.findall(r'(?:lib|components|docs)/[\w-]+\.(?:js|md)',str(source_index))))
 current=''.join(f'<li><a href="../../{esc(path)}">{esc(path)}</a></li>' for path in codepaths)
 css='''*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:90px}body{margin:0;background:#edf2f2;color:#213b48;font:16px/1.5 system-ui,Segoe UI,sans-serif}header{position:sticky;top:0;z-index:2;background:#152d39;color:white;padding:14px 3vw;display:flex;align-items:center;gap:22px;flex-wrap:wrap}header strong{font-size:15px}nav{display:flex;gap:7px;flex-wrap:wrap}nav a,.print{color:white;text-decoration:none;border:1px solid #607680;border-radius:5px;padding:6px 11px;font-size:13px;background:transparent;cursor:pointer}nav a:hover,.print:hover{background:#31505e}main{max-width:1250px;margin:auto;padding:24px}section{background:white;border-top:5px solid #146653;padding:34px;margin:0 0 26px;border-radius:7px;box-shadow:0 3px 16px #152d3909}.kicker{font-size:12px;font-weight:750;letter-spacing:.09em;color:#146653}h1{font-size:clamp(24px,3vw,35px);line-height:1.15;color:#152d39;margin:12px 0}h2{font-size:20px}.subtitle{color:#5b6e76;margin:0 0 25px}table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:14px;line-height:1.5}th{background:#152d39;color:white;text-align:left;padding:13px 15px}td{padding:16px 15px;vertical-align:top;border-bottom:1px solid #d9e2e4;overflow-wrap:anywhere}tr:nth-child(even){background:#f0f5f4}th:first-child{width:14%}th:last-child{width:20%}td:first-child,td:last-child{font-weight:650}.takeaway{background:#e5f1eb;border-left:4px solid #146653;padding:17px 20px;margin-top:22px;font-weight:650}.note{font-size:14px;color:#526770}.evidence{font-size:12px;color:#647982}.table-scroll{overflow:auto}a{color:#146653}.source-columns{display:grid;grid-template-columns:1fr 1fr;gap:30px}li{padding:3px 0}footer{font-size:13px;color:#5b6e76;padding:0 6px 24px}@media(max-width:700px){main{padding:12px}section{padding:20px 15px}table{min-width:740px}header{position:relative}.source-columns{grid-template-columns:1fr}}@media print{@page{size:A4 landscape;margin:12mm}body{background:white;font-size:11px}header{display:none}main{padding:0;max-width:none}section{border:0;border-top:4px solid #146653;box-shadow:none;border-radius:0;margin:0;padding:12px 0;break-after:page;break-inside:avoid}h1{font-size:25px}.subtitle{font-size:11px;margin-bottom:15px}table{font-size:10px;min-width:0}td{padding:8px}th{padding:8px}.takeaway{font-size:12px;padding:10px;margin-top:12px}.note{font-size:10px}.evidence{font-size:9px}.source-columns{font-size:10px}footer{display:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}'''
 body=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Phase 1 — Original vs Current</title><style>{css}</style><header><strong>PHASE 1 / COMPARISON</strong><nav>{links}<a href="#sources">Evidence</a></nav><button class="print" onclick="window.print()">Print / save PDF</button></header><main>{''.join(blocks)}<section id="sources"><div class="kicker">EVIDENCE & REVIEW SCOPE</div><h1>Sources and limits</h1><p class="subtitle">Current local checkout including uncommitted changes | HEAD 16a4f1c | 16 December 2026</p><div class="table-scroll"><table><thead><tr><th>Reference</th><th>Group</th><th>Files / sections</th></tr></thead><tbody>{sources}</tbody></table></div><div class="takeaway">This is a source-code comparison, not a live deployment or classroom acceptance audit. Historical attempts, custom content and scheduled cohorts can behave differently.</div><div class="source-columns"><div><h2>Original source documents</h2><ul>{originals}</ul></div><div><h2>Current code and documentation</h2><ul>{current}</ul></div></div></section><footer>Prepared for project discussion. No application behaviour or learner records changed.</footer></main></html>'''
 (ROOT/'Phase_1_Original_vs_Current.html').write_text(body,encoding='utf-8')

if __name__=='__main__':
 build_pdf();build_html()
 print('Created 8-page PDF and HTML comparison.')
