from pathlib import Path
import re,json,zipfile
from docx import Document
from docx.shared import Inches,Pt,RGBColor
from docx.enum.table import WD_TABLE_ALIGNMENT,WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

root=Path(__file__).resolve().parent
source=(root/'readable-guide.md').read_text(encoding='utf-8')
doc=Document()
section=doc.sections[0]
section.page_width=Inches(8.5);section.page_height=Inches(11)
section.top_margin=section.bottom_margin=section.left_margin=section.right_margin=Inches(1)
section.header_distance=section.footer_distance=Inches(.4)

for name in ['Normal','Title','Subtitle','Heading 1','Heading 2','List Bullet','List Number','Header','Footer']:
 style=doc.styles[name]
 style.font.name='Times New Roman';style.font.color.rgb=RGBColor(0,0,0)
 fonts=style.element.get_or_add_rPr().get_or_add_rFonts()
 for attr in ['ascii','hAnsi','eastAsia','cs']:fonts.set(qn('w:'+attr),'Times New Roman')
 for attr in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:fonts.attrib.pop(qn('w:'+attr),None)

normal=doc.styles['Normal'];normal.font.size=Pt(12)
normal.paragraph_format.line_spacing=1.1
normal.paragraph_format.space_after=Pt(7)
normal.paragraph_format.widow_control=True
for name in ['List Bullet','List Number']:
 style=doc.styles[name];style.font.size=Pt(12)
 style.paragraph_format.line_spacing=1.1;style.paragraph_format.space_after=Pt(5)
 style.paragraph_format.widow_control=True
for name,size in [('Title',19),('Heading 1',15),('Heading 2',13)]:
 style=doc.styles[name];style.font.size=Pt(size);style.font.bold=True
 style.paragraph_format.space_before=Pt(10 if name=='Heading 2' else 0)
 style.paragraph_format.space_after=Pt(7)
 style.paragraph_format.keep_with_next=True
doc.styles['Subtitle'].font.size=Pt(13)
for e in doc.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'):e.set(qn('w:val'),'nil')
for name in ['Header','Footer']:doc.styles[name].font.size=Pt(9)
section.header.paragraphs[0].text='VOYAGE OF WILDERNESS'
footer=section.footer.paragraphs[0];footer.text='Plain-language project guide'
tab=OxmlElement('w:ptab')
for key,val in [('alignment','right'),('relativeTo','margin'),('leader','none')]:tab.set(qn('w:'+key),val)
footer.add_run()._r.append(tab)
field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'PAGE');footer._p.append(field)
doc.core_properties.title='Voyage of Wilderness: Plain-Language Project Guide'
doc.core_properties.subject='Readable project status, product specification and rebuild plan'
doc.core_properties.author='Project documentation'

def runs(paragraph,text):
 for i,part in enumerate(re.split(r'\*\*(.*?)\*\*',text)):
  run=paragraph.add_run(part);run.bold=i%2==1
 return paragraph

def para(text,style=None):return runs(doc.add_paragraph(style=style),text)

def make_table(rows):
 table=doc.add_table(rows=0,cols=len(rows[0]));table.autofit=False
 table.alignment=WD_TABLE_ALIGNMENT.CENTER
 n=len(rows[0]);widths=[1.6,4.9] if n==2 else [0.6,3.45,2.45]
 for col,width in zip(table.columns,widths):col.width=Inches(width)
 for ri,entries in enumerate(rows):
  row=table.add_row()
  pr=row._tr.get_or_add_trPr();pr.append(OxmlElement('w:cantSplit'))
  if ri==0:pr.append(OxmlElement('w:tblHeader'))
  for ci,text in enumerate(entries):
   cell=row.cells[ci];cell.width=Inches(widths[ci]);cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.TOP
   p=cell.paragraphs[0];runs(p,text)
   p.paragraph_format.space_after=Pt(3);p.paragraph_format.line_spacing=1.0
   if ri==0:p.paragraph_format.keep_with_next=True
   for run in p.runs:run.font.size=Pt(11);run.bold=ri==0
   props=cell._tc.get_or_add_tcPr()
   mar=OxmlElement('w:tcMar')
   for side,size in [('top','65'),('bottom','65'),('left','85'),('right','85')]:
    node=OxmlElement('w:'+side);node.set(qn('w:w'),size);node.set(qn('w:type'),'dxa');mar.append(node)
   props.append(mar)
   borders=OxmlElement('w:tcBorders')
   for side in ['top','left','bottom','right']:
    node=OxmlElement('w:'+side);node.set(qn('w:val'),'single');node.set(qn('w:sz'),'4');node.set(qn('w:color'),'D9D9D9');borders.append(node)
   props.append(borders)
   if ri==0:
    shade=OxmlElement('w:shd');shade.set(qn('w:fill'),'E7E7E7');props.append(shade)
 doc.add_paragraph().paragraph_format.space_after=Pt(0)

lines=source.splitlines();i=0
while i<len(lines):
 line=lines[i].strip()
 if not line:i+=1;continue
 if line=='---':doc.add_page_break()
 elif line.startswith('|'):
  rows=[]
  while i<len(lines) and lines[i].strip().startswith('|'):
   cells=[v.strip() for v in lines[i].strip().strip('|').split('|')]
   if not all(re.fullmatch(r'[:\- ]+',v) for v in cells):rows.append(cells)
   i+=1
  make_table(rows);continue
 elif line.startswith('### '):doc.add_heading(line[4:],2)
 elif line.startswith('## '):doc.add_heading(line[3:],1)
 elif line.startswith('# '):para(line[2:],'Title')
 elif line.startswith('- '):para(line[2:],'List Bullet')
 elif re.match(r'^\d+\. ',line):
  # Use native numbering; the sequence text remains explicit to avoid
  # continuing one sequence into an unrelated activity in older readers.
  para(line)
 elif line=='Project status and plain-language build guide':para(line,'Subtitle')
 else:para(line)
 i+=1

output=root/'VOW_Plain_Language_Project_Guide.docx'
doc.save(output)

# Review both the package and the readability promises in the saved file.
readback=Document(output)
body=[p.text for p in readback.paragraphs if p.text.strip() and p.style.name=='Normal']
longest=max((len(t.split()) for t in body),default=0)
assert longest<=65,('Long body paragraph',longest)
assert len([p for p in readback.paragraphs if p.style.name=='Heading 1'])==29
assert not any('```' in p.text for p in readback.paragraphs)
with zipfile.ZipFile(output) as z:
 assert z.testzip() is None
 xml=z.read('word/document.xml').decode('utf-8')
 assert 'w:tblHeader' in xml and 'w:fldSimple' in z.read('word/footer1.xml').decode('utf-8')
word_count=sum(len(p.text.split()) for p in readback.paragraphs)+sum(len(c.text.split()) for t in readback.tables for r in t.rows for c in r.cells)
report={'output':str(output),'words':word_count,'longest_body_paragraph_words':longest,'topics':29,'tables':len(readback.tables),'bullets':sum(p.style.name=='List Bullet' for p in readback.paragraphs),'bytes':output.stat().st_size,'visual_pagination':'Not verified: document renderer unavailable on this machine.'}
(root/'readable-guide-checks.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
