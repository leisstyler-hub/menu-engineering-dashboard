"""Project scaled MenuWorks recipe quantities, never instructions, from the Dec 18 Global pack."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
from pypdf import PdfReader

MRN_TITLE = re.compile(r"^(.+?)\s*\(([0-9]+(?:\.[0-9]+)?)\)\s*$")
ROW = re.compile(r"^\s*(?:(?:[0-9]+)\s{2,})?(.+?)\s{2,}(AP|EP|REC)\s{2,}(.*?)\s*$")
START = re.compile(r"^\s*Step\s+Ingredients\s+\*?\s*([0-9][0-9,]*)\s+Servings?\s*$",re.I)
STOP = re.compile(r"^\s*Step\s+Method\b",re.I)
CROP = re.compile(r"\s{3,}(?:Maximum Production|Minimum Batch|Recipe Source|Production Area):")
DASHES = str.maketrans({"−":"-","–":"-","—":"-","’":"'","″":'"'})
def clean(s):
    return " ".join(s.translate(DASHES).split())

def project(path, selected_pages=None, report_date="2026-12-18"):
    buf = path.read_bytes()
    pdf = PdfReader(path)
    recipes = []
    stats = Counter()
    notes = []
    for pno, page in enumerate(pdf.pages,1):
        if selected_pages and pno not in selected_pages: continue
        lines = (page.extract_text(extraction_mode="layout") or "").splitlines()
        title = None
        previous = ""
        for line in lines[:32]:
            if re.match(r"^\([0-9]+(?:\.[0-9]+)?\)$", clean(line)) and previous:
                title = (previous, clean(line)[1:-1])
                break
            if line.strip(): previous = clean(line)
            m = MRN_TITLE.fullmatch(clean(line))
            if m and not m[1].startswith(("Amazon Region","Portion Need","Total to Produce")):
                title = (m[1],m[2])
                break
        if title is None:
            stats["no_title"] += 1
            if pno != 1: notes.append({"page":pno,"reason":"No recipe identity in page heading"})
            continue
        name, mrn = title
        page_text = "\n".join(lines)
        batch = re.search(r"Total to Produce:\s*([0-9][0-9,]*)\s*\*?\s*\(Standard Portions?\)", page_text,re.I)
        portion = re.search(r"Recipe Standard Portion:\s*([^\n]+)",page_text,re.I)
        revision = re.search(r"Revision Date:\s*([^\n]+)",page_text,re.I)
        header = next(((i,START.match(line)) for i,line in enumerate(lines) if START.match(line)),None)
        if not header:
            stats["no_table_page"]+=1
            # Method-only continuation or shared-child parent footer.
            if recipes and recipes[-1]["mrn"]==mrn and pno==recipes[-1]["pages"][-1]+1:
                recipes[-1]["pages"].append(pno)
                active=recipes[-1]
            else:
                notes.append({"page":pno,"mrn":mrn,"reason":"No standard-serving table"})
                continue
        else:
            i,h = header
            servings=int(h[1].replace(",",""))
            if not batch or not portion or int(batch[1].replace(",",""))!=servings:
                stats["yield_review"]+=1
                notes.append({"page":pno,"mrn":mrn,"reason":"Table serving count and standard batch metadata do not agree"})
                continue
            # Only export the declared ingredient and nested-recipe quantities.
            components=[]
            unparsed=[]
            for line in lines[i+1:]:
                if STOP.match(line) or "Copyright " in line or re.match(r"^\s*Page [0-9]+ of ",line):break
                if not line.strip():continue
                match=ROW.match(line)
                if match:
                    nm, typ, amount=match.groups()
                    components.append({"name":clean(nm),"kind":typ,"batchAmount":clean(amount),"page":pno})
                elif re.fullmatch(r"[0-9,]+ batch(?:es)? of [0-9,]+",clean(line),re.I):
                    continue
                elif components and clean(line) in ("Diced","Great Lakes","Lettuce Bun","Julienne","Empress","Choice","Campbell's, Frozen"):
                    components[-1]["name"] += " "+clean(line)
                else:
                    unparsed.append(clean(line))
            if not components:
                notes.append({"page":pno,"mrn":mrn,"reason":"No readable ingredient lines"})
            if unparsed:
                notes.append({"page":pno,"mrn":mrn,"reason":"Ingredient table has continuation or unrecognized cells","count":len(unparsed)})
            need = ""
            for k,line in enumerate(lines[:i]):
                if "Portion Need:" in line:
                    need = CROP.split(line.split("Portion Need:",1)[1])[0].strip().lstrip("*").strip()
                    if need.count("(")>need.count(")") or need.count("[")>need.count("]") or re.search(r";\s*[0-9,]*$",need):
                        for cont in lines[k+1:i]:
                            if cont.strip():
                                need += " "+CROP.split(cont)[0].strip()
                                if need.count("(")==need.count(")") and need.count("[")==need.count("]") and not re.search(r";\s*[0-9,]*$",need):break
                    break
            active={"mrn":mrn,"name":name,"pages":[pno],"yield":servings,"portion":clean(portion[1]),
              "revision":clean(revision[1]) if revision else "", "outputNeed":clean(need),
              "parents":[], "components":components,"unparsedCount":len(unparsed)}
            recipes.append(active)
        for k,line in enumerate(lines):
            if "Sub Recipe For:" not in line:continue
            for pl in lines[k+1:]:
                q=clean(pl)
                if not q:continue
                m=MRN_TITLE.fullmatch(q)
                if not m:break
                entry={"mrn":m[2],"name":m[1]}
                if entry not in active["parents"]:active["parents"].append(entry)
    return {"source":{"name":path.name,"sha256":sha256(buf).hexdigest(),"pages":len(pdf.pages),"run":report_date,
        "scope":"13 Global menus; quantities per standard batch, never substitute pack prices"},"recipes":recipes,"pageReview":notes,"extraction":dict(stats)}

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("pdf",type=Path)
    ap.add_argument("out",type=Path)
    ap.add_argument("--eastside",type=Path,help="Optional exact Root Vegetables corroboration on pages 17 and 85")
    ap.add_argument("--scope",default="")
    ap.add_argument("--report-date",default="2026-12-18")
    a=ap.parse_args()
    data=project(a.pdf,report_date=a.report_date)
    if a.scope: data["source"]["scope"]=a.scope
    if a.eastside:
        checked=project(a.eastside,{17,85})
        veg=checked["recipes"]
        assert len(veg)==2 and all(r["mrn"]=="17425.2" and r["yield"]==147 and r["portion"]=="3/4 cup" and not r["unparsedCount"] for r in veg)
        assert [(x["name"],x["batchAmount"]) for x in veg[0]["components"]] == [(x["name"],x["batchAmount"]) for x in veg[1]["components"]]
        data["supplement"]=[dict(veg[0],quantitySource=dict(checked["source"],run="2026-11-27",scope="Exact corroborated Seasonal Roasted Root Vegetables only"),corroboratingPages=[17,85])]
    a.out.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    r=data["recipes"]
    print(json.dumps({"recipes":len(r),"MRNs":len({x["mrn"] for x in r}),"components":sum(len(x["components"]) for x in r),
        "linkedChildCaptures":sum(bool(x["parents"]) for x in r),"pageReview":len(data["pageReview"]),"extraction":data["extraction"]}))
