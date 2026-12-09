# Platinum Kaizo Docs (the official sheet, downloaded as .xlsx): every battle in its split tabs, in order, with its
# place, and the Encounters tab's area order. Writes scripts/data/pk-sheet-splits.json for scripts/import-pk-doc.mjs
# and scripts/pk-sheet-order.mjs.  Usage: python3 scripts/pk-sheet-splits.py "Platinum Kaizo Docs.xlsx" scripts/data/pk-sheet-splits.json
import openpyxl,json,re,sys
wb=openpyxl.load_workbook(sys.argv[1],read_only=True,data_only=True)
splits=[w for w in wb.sheetnames if w.endswith('Split')]
out=[];odd=[]
for sn in splits:
  rows=[]
  for r in wb[sn].iter_rows(values_only=True):
    rows.append({j:(str(x).strip() if not isinstance(x,str) else x.strip()) for j,x in enumerate(r) if x not in (None,'') and str(x).strip()})
  label=lambda r: r.get(16) or r.get(max(r) if r else 0)
  i=0;loc='';pending=[]
  while i<len(rows):
    r=rows[i]
    if r.get(16)=='Pokémon' or (r and all(re.match(r'(?i)lv\.?\s*\d',v) for k,v in r.items() if k<16) and any(k<16 for k in r)):
      # trainer name = last single-text row before
      name=pending[-1] if pending else '?'
      if len(pending)>1: loc=pending[-2]
      extra=pending[:-2] if len(pending)>2 else []
      if extra: odd.append((sn,i,extra))
      pending=[]
      cols=sorted(k for k in r if k<16)
      nat=rows[i+1]; it=rows[i+2]; mv=[]; pi=i
      for q in rows[i+3:i+7]:
        if not q or (q.get(16) not in (None,'Moves')): break
        mv.append(q)
      mons=[]
      for c in cols:
        m=re.match(r'(?i)Lv\.?\s*(\d+)\s+(.+?)\s*[♂♀]?\s*$',r[c])
        if not m: odd.append((sn,i,'mon?',r[c])); continue
        moves=[]
        for q in mv:
          if c in q: moves.append(q[c])
        mons.append({'s':m.group(2).strip(),'l':int(m.group(1)),'n':nat.get(c,''),'a':nat.get(c+1,''),'it':'' if it.get(c,'') in('(None)','None','-') else it.get(c,''),'m':moves})
      out.append({'split':sn,'loc':loc,'name':name,'mons':mons})
      i+=3
      while i<len(rows) and rows[i] and (rows[i].get(16) in (None,'Moves')) and i<=pi+6: i+=1
      continue
    if len(r)==1 and 4 in r and i>3: pending.append(r[4])
    elif r and i>3: odd.append((sn,i,'row',r))
    i+=1
enc=list(wb['Encounters'].iter_rows(values_only=True))
areas=[]
for i,r in enumerate(enc[:-1]):
  if r[1] is not None and all((x is None or isinstance(x,(int,float))) for x in r) and sum(1 for x in r if x is not None)>2:
    for x in enc[i+1]:
      if isinstance(x,str) and x.strip() and x.strip() not in areas: areas.append(x.strip())
json.dump({'battles':out,'encounterOrder':areas},open(sys.argv[2],'w'),ensure_ascii=False,indent=0)
print(len(out),'battles');
for o in odd[:60]: print(o)
