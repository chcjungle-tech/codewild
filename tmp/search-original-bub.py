from pathlib import Path
import zipfile, io, re, json, xml.etree.ElementTree as ET
from pypdf import PdfReader

base=Path(r'C:\Users\sakth\Downloads')
pattern=re.compile(r'\bB[\s.\-/]*U[\s.\-/]*B\b',re.I)
hits=[]; inspected=[]; errors=[]
def search(text,source):
 inspected.append(source)
 for m in pattern.finditer(text):
  hits.append({'source':source,'context':text[max(0,m.start()-600):m.end()+1000]})
def scan(data,name,depth=0):
 suffix=Path(name).suffix.lower()
 try:
  if suffix in ['.zip','.docx','.xlsx','.pptx']:
   with zipfile.ZipFile(io.BytesIO(data)) as z:
    if suffix=='.zip':
     for i in z.infolist():
      if i.is_dir() or i.file_size>15_000_000:continue
      if any(part in i.filename.lower().split('/') for part in ['node_modules','.git','.next']):continue
      ext=Path(i.filename).suffix.lower()
      if ext in ['.docx','.pdf','.xlsx','.pptx','.md','.txt','.html','.json','.csv'] or (ext=='.zip' and depth<2):
       scan(z.read(i),name+' :: '+i.filename,depth+1)
    else:
     for item in z.namelist():
      if suffix=='.docx' and re.match(r'word/(document|footnotes|endnotes|comments|header\d+|footer\d+)\.xml$',item):
       root=ET.fromstring(z.read(item));ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
       lines=[''.join(p.itertext()) for p in root.findall('.//w:p',ns)]
       search('\n'.join(lines),name+' :: '+item)
      elif suffix=='.xlsx' and (item=='xl/sharedStrings.xml' or re.match(r'xl/worksheets/sheet\d+\.xml$',item)):
       search('\n'.join(ET.fromstring(z.read(item)).itertext()),name+' :: '+item)
      elif suffix=='.pptx' and re.match(r'ppt/(slides/slide\d+|notesSlides/notesSlide\d+)\.xml$',item):
       search('\n'.join(ET.fromstring(z.read(item)).itertext()),name+' :: '+item)
  elif suffix=='.pdf':
   for n,p in enumerate(PdfReader(io.BytesIO(data)).pages,1):search(p.extract_text() or '',name+f' :: page {n}')
  else:search(data.decode('utf-8',errors='replace'),name)
 except Exception as e:errors.append({'source':name,'error':str(e)})

for f in base.iterdir():
 if f.is_file() and re.search(r'codewild|vow|wilderness|jungle-karun',f.name,re.I) and f.suffix.lower() in ['.zip','.pdf','.docx','.xlsx','.md','.txt']:
  scan(f.read_bytes(),str(f))
runbook=Path(r'D:\Projects\Jungle\tmp\CODEWILD_MC_CC_6_Week_Daily_UAT_Runbook.xlsx')
scan(runbook.read_bytes(),str(runbook))
out=Path(r'D:\Projects\Jungle\tmp\original-bub-search.json')
out.write_text(json.dumps({'hits':hits,'inspected':inspected,'errors':errors},indent=2),encoding='utf-8')
print(json.dumps({'hits':hits,'inspected_count':len(inspected),'errors':errors},indent=2))
