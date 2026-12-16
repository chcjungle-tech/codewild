import os, sys, runpy, json, subprocess
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from openpyxl import load_workbook

root=Path(__file__).parent
skill=Path('C:/Users/sakth/.codex/plugins/cache/openai-primary-runtime/spreadsheets/26.1210.11222/skills/spreadsheets/container_tools')
path=root/'CODEWILD_Day_1_UAT_12_Dec_2026.xlsx'
names=['Run guide','Day 1 flow','CC checklist','MC checklist','Player checklist','Rewards and exceptions','Issue log']
# The shared formatter calls Unix-only fchmod. Windows has no POSIX mode to
# copy; retain Windows' existing file permissions and run its formatting logic.
if not hasattr(os,'fchmod'): os.fchmod=lambda fd,mode:None
formatter=runpy.run_path(str(skill/'set_default_font.py'))
formatter['set_default_font'](path,middle=True,supports=tuple(names))
style=[sys.executable,str(skill/'check_style.py'),str(path),'--middle']
ends={'Run guide':'D','Day 1 flow':'H','CC checklist':'I','MC checklist':'I','Player checklist':'I','Rewards and exceptions':'E','Issue log':'J'}
for name in names:
 style += ['--title',f'{name}!B2:{ends[name]}2','--gutter',f'{name}!A','--neutral-header',f'{name}!B5:{ends[name]}5','--print-support',name]
style+=['--center-value','Run guide!D29:D32']
style_result=subprocess.run(style,capture_output=True,text=True,encoding='utf-8',errors='replace')
(root/'style-check.txt').write_text(style_result.stdout+style_result.stderr,encoding='utf-8')
print(style_result.stdout)
if style_result.returncode: print(style_result.stderr);sys.exit(style_result.returncode)
formula_result=subprocess.run([sys.executable,str(skill/'check_formulas.py'),str(path),'--subtotal','Run guide!C32'],capture_output=True,text=True,encoding='utf-8',errors='replace')
(root/'saved-formula-check.txt').write_text(formula_result.stdout+formula_result.stderr,encoding='utf-8')
print(formula_result.stdout)
if formula_result.returncode: print(formula_result.stderr);sys.exit(formula_result.returncode)
book=load_workbook(path,data_only=False);cached=load_workbook(path,data_only=True)
assert book.sheetnames==names
assert len(book['Day 1 flow']['B'])>=15
counts={}
for name in ['CC checklist','MC checklist','Player checklist']:
 s=book[name]; rows=[r for r in s.iter_rows(min_row=6,values_only=True) if r[1]]
 counts[name]=len(rows)
 assert all(r[6]=='Not run' for r in rows)
 assert all(r[3] and r[4] and r[5] for r in rows)
 assert all(not r[7] and not r[8] for r in rows)
 assert s.freeze_panes=='C6',(name,s.freeze_panes)
 assert len(s.data_validations.dataValidation)>0
assert sum(counts.values())==62
assert cached['Run guide']['C32'].value==0
assert cached['Run guide']['D32'].value=='Not complete'
assert book['Run guide']['C6'].value.year==2026
ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with ZipFile(path) as z:
 xml=ET.fromstring(z.read('xl/workbook.xml'));calc=xml.find('m:calcPr',ns)
 assert calc.get('calcMode')=='autoNoTable' and calc.get('iterate')=='1'
 assert all(book[n].sheet_view.showGridLines is False for n in names)
checks={'savedWorkbook':str(path),'sheets':len(names),'cases':counts,'total':62,'allCasesNotRun':True,'savedSummary':'Not complete','freezePanes':'C6 on role checklists','styleCheck':'passed','formulaCheck':'passed','sourceReviewOnly':True,'todayUatExecuted':False}
(root/'saved-verification.json').write_text(json.dumps(checks,indent=2),encoding='utf-8')
print(json.dumps(checks))
