from pathlib import Path
import json,re,zipfile
from docx import Document
from docx.shared import Inches,Pt,RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.table import WD_TABLE_ALIGNMENT,WD_CELL_VERTICAL_ALIGNMENT

ROOT=Path(__file__).resolve().parent
data=json.loads((ROOT/'inventory.json').read_text(encoding='utf-8'))
doc=Document()
s=doc.sections[0]
s.page_width=Inches(8.5);s.page_height=Inches(11)
s.top_margin=s.bottom_margin=s.left_margin=s.right_margin=Inches(1)
s.header_distance=s.footer_distance=Inches(.45)
for name in ['Normal','Title','Subtitle','Heading 1','Heading 2','Heading 3','Caption','Header','Footer','List Bullet','List Number']:
 st=doc.styles[name];st.font.name='Times New Roman';st.font.color.rgb=RGBColor(0,0,0)
 st.element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'),'Times New Roman')
 for a in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:
  st.element.get_or_add_rPr().rFonts.attrib.pop(qn('w:'+a),None)
normal=doc.styles['Normal'];normal.font.size=Pt(12)
normal.paragraph_format.line_spacing=1.1;normal.paragraph_format.space_after=Pt(6)
for name,size in [('Title',19),('Heading 1',15),('Heading 2',13),('Heading 3',12)]:
 st=doc.styles[name];st.font.size=Pt(size);st.font.bold=True
 st.paragraph_format.space_before=Pt(12);st.paragraph_format.space_after=Pt(6)
 st.paragraph_format.keep_with_next=True
for border in doc.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'):border.set(qn('w:val'),'nil')
for name in ['Header','Footer','Caption']:
 doc.styles[name].font.size=Pt(10)
header=s.header.paragraphs[0];header.text='VOYAGE OF WILDERNESS'
footer=s.footer.paragraphs[0];footer.text='Project status and rebuild guide, 14 December 2026'
tab=OxmlElement('w:ptab')
for k,v in [('alignment','right'),('relativeTo','margin'),('leader','none')]:tab.set(qn('w:'+k),v)
footer.add_run()._r.append(tab)
field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'PAGE');footer._p.append(field)
doc.core_properties.title='VOW Project Status and Rebuild Guide'
doc.core_properties.subject='Current implementation, functional specification, architecture and reconstruction'
doc.core_properties.author='Project documentation'
doc.core_properties.keywords='VOW, CODEWILD, Jungle, rebuild, project status, architecture'

def p(text='',style=None):
 para=doc.add_paragraph(style=style)
 para.add_run(text)
 return para
def heading(text,level=1):return doc.add_heading(text,level)
def table(headers,rows,widths=None):
 t=doc.add_table(rows=1,cols=len(headers));t.alignment=WD_TABLE_ALIGNMENT.CENTER;t.autofit=False
 widths=widths or [6.5/len(headers)]*len(headers)
 for c,w in zip(t.columns,widths):c.width=Inches(w)
 for c,txt in zip(t.rows[0].cells,headers):c.text=txt
 for row in rows:
  cells=t.add_row().cells
  for c,txt in zip(cells,row):c.text=str(txt)
 for ri,row in enumerate(t.rows):
  for ci,c in enumerate(row.cells):
   c.width=Inches(widths[ci]);c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.TOP
   tcPr=c._tc.get_or_add_tcPr()
   mar=OxmlElement('w:tcMar')
   for side in ['top','bottom','left','right']:
    e=OxmlElement('w:'+side);e.set(qn('w:w'),'80');e.set(qn('w:type'),'dxa');mar.append(e)
   tcPr.append(mar)
   borders=OxmlElement('w:tcBorders')
   for side in ['top','left','bottom','right']:
    e=OxmlElement('w:'+side);e.set(qn('w:val'),'single');e.set(qn('w:sz'),'4');e.set(qn('w:color'),'D9D9D9');borders.append(e)
   tcPr.append(borders)
   if ri==0:
    shade=OxmlElement('w:shd');shade.set(qn('w:fill'),'E5E5E5');tcPr.append(shade)
   for para in c.paragraphs:
    para.paragraph_format.space_after=Pt(3);para.paragraph_format.line_spacing=1.0
    for run in para.runs:run.font.size=Pt(10.5);run.font.bold=ri==0
  pr=row._tr.get_or_add_trPr();cant=OxmlElement('w:cantSplit');pr.append(cant)
 repeat=OxmlElement('w:tblHeader');t.rows[0]._tr.get_or_add_trPr().append(repeat)
 p()
 return t

lines=(ROOT/'manuscript.md').read_text(encoding='utf-8').splitlines()
# Title and orientation, then a native heading-based field for Word navigation.
p(lines[0][2:],'Title')
for line in lines[1:5]:
 if line:p(line)
p('Implementation reference and project handover', 'Subtitle')
p('Includes current status, product requirements, operational rules, a reconstruction plan and source-derived technical appendices.')
heading('Contents')
p('Use the numbered sections below or Word’s Navigation Pane to locate a topic. Native headings make the guide navigable in Word without relying on an automatically calculated contents field.')
for l in lines:
 if l.startswith('## '):p(l[3:])
p('Appendices A–F: tenant schemas, API routes, command inventory, dependencies, curriculum and foundation task requirements.')
doc.add_page_break()
i=5;code=False;tablelines=[]
while i<len(lines):
 line=lines[i]
 if not line.strip():i+=1;continue
 if line.startswith('```'):
  code=not code;i+=1;continue
 if code:
  para=p(line);para.paragraph_format.line_spacing=1;para.paragraph_format.space_after=Pt(2)
  for run in para.runs:run.font.size=Pt(10)
 elif line.startswith('|'):
  rows=[]
  while i<len(lines) and lines[i].startswith('|'):
   cells=[c.strip() for c in lines[i].strip('|').split('|')]
   if not all(re.fullmatch(r'[-: ]+',c or '-') for c in cells):rows.append(cells)
   i+=1
  if rows:
   n=len(rows[0]);ws=[1.4,2.55,2.55] if n==3 else ([1.4,2.0,1.5,1.6] if n==4 else None)
   table(rows[0],rows[1:],ws)
  continue
 elif line.startswith('### '):heading(line[4:],2)
 elif line.startswith('## '):heading(line[3:])
 else:p(line)
 i+=1

doc.add_page_break();heading('Appendix A. Tenant schema catalogue')
p('Extracted from the current in-process Mongoose schema without opening a database. There are '+str(len(data['models']))+' tenant models. Collection names below are the actual model collection names, including retained historical names. All schemas use versionKey:false and strict:"throw". Indexes shown are declared schema indexes; MongoDB also supplies its normal _id uniqueness. Required fields use an asterisk. Private means excluded by default selection, not exempt from authorization.')
p('Type notation: String, Number, Boolean, Date, Buffer, Mixed, Array and ObjectID are Mongoose instances. Mixed payload validation is supplied by the domain contracts in Sections 8–14; a new implementation must validate it. Array element subdocuments and custom validators may need stronger explicit JSON schemas when rebuilding. The inventory intentionally does not present broad Mixed fields as a complete independently executable API contract.')
for m in data['models']:
 heading(m['name'],2)
 p('Collection: '+m['collection'])
 parts=[]
 for f in m['fields']:
  if f['name']=='_id':continue
  text=f['name']+('*' if f['required'] else '')+': '+f['type']
  if f.get('elementType'):text+=' of '+f['elementType']
  if f.get('enum'):text+=' {'+', '.join(map(str,f['enum']))+'}'
  if f.get('default') is not None:text+='; default '+json.dumps(f['default'],ensure_ascii=False,separators=(',',':'))
  if f.get('private'):text+='; private'
  if f.get('constraints'):text+='; '+json.dumps(f['constraints'],ensure_ascii=False,separators=(',',':'))
  parts.append(text)
 p('_id*: String. '+'; '.join(parts)+'.')
 for keys,opts in m['indexes']:
  opts={k:v for k,v in opts.items() if k!='background'}
  p('Index '+json.dumps(keys,separators=(',',':'))+(' '+json.dumps(opts,separators=(',',':')) if opts else '' )).runs[0].font.size=Pt(10)

doc.add_page_break();heading('Appendix B. HTTP route inventory')
p('Extracted from 23 app route handler files. Paths in this appendix are route patterns. api/[...path] delegates many routes; literal matches are listed below. Current role, tenant, attendance and programme checks still apply. The inventory is not a generated OpenAPI schema and does not claim every delegated dynamic route is represented by a literal match.')
for r in data['routes']:
 route=r['file'].replace('app/','/',1).replace('/route.js','')
 heading(route,2)
 p('Methods: '+(', '.join(r['methods']) or 'Delegated export')+'. Source: '+r['file'])
 if r['paths']:p('Catch-all literal routes: '+', '.join('/api/'+x for x in r['paths']))
 if r['views']:p('Recognized view query values: '+', '.join(r['views']))

doc.add_page_break();heading('Appendix C. Domain command inventory')
p('Literal action names found in 34 domain modules. Names are case-sensitive. These are not all public endpoints: some are internal or version-specific actions. Rebuilding a compatible client requires each route’s actor/target/version contract; Section 14 describes the required command envelope and provides verified example keys. A new app can define explicit wire schemas while retaining these domain behaviours.')
for r in data['actions']:
 heading(r['file'].replace('lib/',''),2);p(', '.join(r['actions']))

doc.add_page_break();heading('Appendix D. Dependency and script reference')
p('Versions below were resolved from the installed project lockfile at the snapshot. Requested ranges do not by themselves guarantee reproducibility; keep the lockfile and use npm ci. No online package/security/update claim is made by this inventory.')
table(['Package','Requested','Locked version'],[[v['name'],v['requested'],v['resolved']] for v in data['versions']],[3.8,1.3,1.4])
pkg=json.loads((ROOT.parent.parent/'package.json').read_text(encoding='utf-8'))
heading('Package scripts',2)
for k,v in pkg['scripts'].items():p(k+': '+v)
p('Development-only dependencies: '+', '.join(k+' '+v for k,v in pkg['devDependencies'].items()))
p('Overrides: '+json.dumps(pkg.get('overrides',{})))

doc.add_page_break();heading('Appendix E. Ten-level Academy outline')
p('Curriculum base version: '+data['academyVersion']+'. This is the broad authored outline. Current fullstack-team-v5 / learning/foundation dispatch can replace the first levels with newer individualized tasks and separate release flags. Levels 4–10 remain planned until their detailed requirements/tests are released. Displaying a title, reward or guide never grants access.')
for l in data['academyLevels']:
 heading(str(l['number'])+'. '+l['name'],2)
 p('Skills: '+l['skills']+'. Kind: '+l['kind']+'. ID: '+l['id'])
 p(l['mission'])
 for item in l['lesson']:p(item,'List Bullet')
 p('Acceptance criteria:')
 for item in l['criteria']:p(item,'List Bullet')
 p('Teaching example: '+l['example'])
 p('Curriculum reference URL (stored in source; not revalidated online for this report): '+l['reference'])

doc.add_page_break();heading('Appendix F. Foundation task acceptance catalogue')
p('This appendix embeds the public outcomes for '+str(len(data['tasks']))+' authored Level 1–2 learning tasks. Requirement version: '+data['taskRequirementsVersion']+'. It is sufficient to author equivalent teaching projects and boundary tests without exposing the original reference solutions. Each task also needs the common immutable-input, permitted-files, explanation and individualized-attempt rules in Section 10. Some boundary tests are represented below as stored input/expected-output examples; they are illustrative, not the entire acceptance suite.')
for t in data['tasks']:
 heading('Level '+str(t['level'])+' — '+t['title'],2)
 p('Task '+t['id']+'. Responsibility '+t['role']+'. File '+t['file']+'. Evaluator '+str(t.get('kind','function'))+'.')
 p(t['goal'])
 for req in t.get('requirements',[]):p(req)
 for key in ['request','args','expected','status']:
  if key in t:p(key+': '+json.dumps(t[key],ensure_ascii=False,separators=(',',':'))).runs[0].font.size=Pt(10)

out=ROOT/'VOW_Project_Status_and_Rebuild_Guide_2026-12-14.docx'
doc.save(out)
with zipfile.ZipFile(out) as z:
 xml=z.read('word/document.xml').decode('utf-8')
 assert 'baselineAnswers' not in xml and 'save-project' not in xml
 assert '<w:tblHeader' in xml and 'Appendix F' in xml
 words=sum(len(p.text.split()) for p in doc.paragraphs)+sum(len(c.text.split()) for t in doc.tables for r in t.rows for c in r.cells)
print(json.dumps({'file':str(out),'paragraphs':len(doc.paragraphs),'tables':len(doc.tables),'words':words,'models':len(data['models']),'tasks':len(data['tasks'])}))
