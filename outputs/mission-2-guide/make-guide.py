from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import zipfile

OUT=Path(__file__).resolve().parent
GREEN='#174b38';INK='#193b30';MUTED='#4f665b';PAPER='#f3f5ef';GOLD='#eacb73'
fontpath=Path('C:/Windows/Fonts')
def font(size,bold=False):return ImageFont.truetype(str(fontpath/('segoeuib.ttf' if bold else 'segoeui.ttf')),size)

class Page:
 def __init__(self,part,title):
  self.im=Image.new('RGB',(1200,2600),PAPER);self.d=ImageDraw.Draw(self.im);self.y=58
  self.text('VOW   /   LEVEL 1, MISSION 2',58,27,True,GREEN)
  self.y=108;self.text(title,58,47,True,INK)
  self.y=178;self.text(f'ILLUSTRATED WALKTHROUGH   /   {part} OF 2',58,21,True,MUTED)
  self.y=228
 def lines(self,text,size,width,bold=False):
  f=font(size,bold); result=[]
  for raw in text.split('\n'):
   line=''
   for word in raw.split():
    if self.d.textlength(word,font=f)>width:
     if line:result.append(line);line=''
     for char in word:
      if self.d.textlength(line+char,font=f)>width:result.append(line);line=''
      line+=char
    elif line and self.d.textlength(line+' '+word,font=f)>width:result.append(line);line=word
    else:line=(line+' '+word).strip()
   result.append(line)
  return result
 def text(self,text,x,size=28,bold=False,color=INK,width=1050):
  for line in self.lines(text,size,width,bold):
   self.d.text((x,self.y),line,font=font(size,bold),fill=color);self.y+=int(size*1.4)
 def card(self,n,title,description,answer=None,note=None):
  start=self.y; y=start+24
  lines=len(self.lines(description,28,994))
  h=102+lines*39
  if answer:h+=34+len(self.lines(answer,28,970))*39
  if note:h+=25+len(self.lines(note,24,994))*33
  self.d.rounded_rectangle((40,start,1160,start+h),radius=20,fill='white',outline='#d6e0d7',width=2)
  self.d.ellipse((66,y,108,y+42),fill=GREEN)
  self.d.text((78,y+1),str(n),font=font(27,True),fill='white')
  self.y=y-1;self.text(title,126,32,True,width=980)
  self.y=start+83;self.text(description,76,28,width=994)
  if answer:
   self.y+=17;top=self.y
   ah=len(self.lines(answer,28,970))*39+24
   self.d.rounded_rectangle((66,top-5,1134,top+ah),radius=10,fill='#edf4ee')
   self.text(answer,86,23 if answer.startswith('https://') else 28,width=970);self.y=top+ah
  if note:self.y+=14;self.text(note,76,24,color=MUTED,width=994)
  self.y=start+h+22
 def finish(self,name):
  self.y+=5;self.text('Example guide based on the current form; these are illustrations.',58,22,color=MUTED)
  self.text('Use a claim from your own chat and write your own explanation.',58,22,color=MUTED)
  self.im.crop((0,0,1200,self.y+45)).save(OUT/name)

p=Page(1,'Open the mission and add evidence')
p.card(1,'Open Mission 2','Phase 1 → Flight levels → Level 1 → Mission 02 / Verify. Complete Mission 1 first. Choose Start Mission 2 if shown.')
p.card(2,'Enter the claim','In “What did the AI claim?”, enter one specific statement from your submitted chat.',
 'Once a person signs in to a college portal, they should be allowed to view every student’s private records.',
 'Example claim only. Your own claim must be 20–600 characters.')
p.card(3,'Add the independent source','Open and read the source yourself. Paste its full HTTPS address into “Which source did you check?”',
 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
 'For this example, use the OWASP Authorization Cheat Sheet. Another AI chat is not an independent source.')
p.card(4,'Choose the verdict','For this example, click Challenged.',
 'Supported     [ CHALLENGED: selected ]     Still uncertain',
 'Challenged means the source contradicts or limits the claim. Choose the verdict that matches your own evidence.')
p.finish('01-open-and-fill.png')

p=Page(2,'Explain your finding, then submit')
p.card(5,'Write your explanation','In “What did you find, and what would you trust now?”, explain the evidence and your conclusion.',
 'I checked OWASP’s guidance on authorization. It explains that signing in establishes someone’s identity but does not give them permission to access every record. The application must check whether that person is allowed to access the requested information. Therefore, I would not trust the claim. A student should only see records they are authorized to view, and teachers should receive access according to their responsibilities.',
 'At least 20 words, up to 1,200 characters. This example has enough detail; write your own explanation for your own claim.')
p.card(6,'Check the form and submit','Complete all four fields. Fix anything listed under “Still needed before submission”. Then click:',
 'Complete the claim check',
 'Wait for “Your judgement is recorded” and the Level 1 result. If an error appears, read the specific reason, keep your notes and correct the problem.')
p.card('+','Want three stars?','Stars cover BOTH missions. Mission 1 needs relevant research, at least 80 words, 3 player messages, 3 AI responses, a comparison and an HTTPS source inside the chat.',
 'Complete Mission 2 and submit BOTH missions before the same saved research deadline.',
 'Opening Mission 2 does not start a fresh timer. Completing this example alone does not guarantee three stars.')
p.finish('02-explain-and-submit.png')
with zipfile.ZipFile(OUT/'Level-1-Mission-2-Guide.zip','w',zipfile.ZIP_DEFLATED) as z:
 for name in ['01-open-and-fill.png','02-explain-and-submit.png']:z.write(OUT/name,name)
print('Created both illustrated guides and ZIP.')
