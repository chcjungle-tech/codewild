from pathlib import Path
import zipfile,io,json
import pypdfium2 as pdfium
from PIL import Image,ImageDraw

src=Path(r'C:\Users\sakth\Downloads'); out=Path(r'D:\Projects\Jungle\outputs\original-bub-visual-review');out.mkdir(exist_ok=True)
inventory=[]; rendered=[]
def render_pdf(data,name,tag):
 doc=pdfium.PdfDocument(data)
 inventory.append({'source':name,'pdf_pages':len(doc)})
 for i,p in enumerate(doc):
  image=p.render(scale=1.8).to_pil().convert('RGB')
  file=out/f'{tag}-page-{i+1}.png';image.save(file)
  rendered.append({'file':str(file),'source':name,'page':i+1})

render_pdf((src/'CODEWILD_Day1_Handover_V1_1_Rewards_Frozen.pdf').read_bytes(),'CODEWILD_Day1_Handover_V1_1_Rewards_Frozen.pdf','day1-frozen')
for file in src.glob('CODEWILD*.zip'):
 with zipfile.ZipFile(file) as z:
  for entry in z.infolist():
   if entry.filename.endswith('/') or entry.file_size>20_000_000:continue
   name=file.name+' :: '+entry.filename
   ext=Path(entry.filename).suffix.lower()
   if ext in ['.png','.jpg','.jpeg','.webp']:
    image=Image.open(io.BytesIO(z.read(entry))).convert('RGB')
    target=out/f'asset-{len(inventory)}.png';image.save(target)
    inventory.append({'source':name,'image':str(target),'size':image.size})
   elif ext=='.docx':
    with zipfile.ZipFile(io.BytesIO(z.read(entry))) as d:
     for item in d.namelist():
      if item.startswith('word/media/'):
       try:
        image=Image.open(io.BytesIO(d.read(item))).convert('RGB')
        target=out/f'embedded-{len(inventory)}.png';image.save(target)
        inventory.append({'source':name+' :: '+item,'image':str(target),'size':image.size})
       except Exception as e:inventory.append({'source':name+' :: '+item,'error':str(e)})
   elif ext=='.pdf':
    if 'Week1_Day1_' in entry.filename or 'Shared_Technical' in entry.filename:
     render_pdf(z.read(entry),name,'week1-day1' if 'Day1_' in entry.filename else 'week1-shared')
    else:
     doc=pdfium.PdfDocument(z.read(entry));inventory.append({'source':name,'pdf_pages':len(doc),'not_rendered':True})

image=Image.open(src/'CODEWILD Day 1 Dashboard Command Centre.png').convert('RGB');image.save(out/'day1-dashboard.png')
inventory.append({'source':'CODEWILD Day 1 Dashboard Command Centre.png','image':str(out/'day1-dashboard.png'),'size':image.size})
(out/'inventory.json').write_text(json.dumps(inventory,indent=2))
(out/'rendered.json').write_text(json.dumps(rendered,indent=2))
for label,items in [('day1',rendered),('assets',[x for x in inventory if 'image' in x])]:
 for batch in range(0,len(items),6):
  sheet=Image.new('RGB',(1800,1800),'#d7e0e0');draw=ImageDraw.Draw(sheet)
  for pos,item in enumerate(items[batch:batch+6]):
   im=Image.open(item.get('file',item.get('image')));im.thumbnail((585,850))
   x=pos%3*600;y=pos//3*900
   draw.text((x+8,y+5),Path(item.get('file',item.get('image'))).name,fill='black')
   sheet.paste(im,(x+(600-im.width)//2,y+28))
  sheet.save(out/f'{label}-sheet-{batch//6+1}.png')
print(json.dumps({'pdf_pages_rendered':len(rendered),'image_assets':len([x for x in inventory if 'image' in x]),'inventory':inventory},indent=2))
