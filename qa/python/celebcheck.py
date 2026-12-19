"""قرار ٢٨٦-١: هل اللقطة اللي على كلام عبادة/دعاء فيها احتفال أو ملاهي أو ألعاب نارية أو زحام؟"""
import base64, json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import gemini_client as G
KEY="/home/sandbox/.vault/gemini-api-key-005ffd/password"; MODEL="gemini-3.5-flash-lite"
SCHEMA={"type":"object","properties":{
  "celebration":{"type":"string","enum":["yes","no","unsure"]},
  "amusement":{"type":"string","enum":["yes","no","unsure"]},
  "fireworks":{"type":"string","enum":["yes","no","unsure"]},
  "crowd":{"type":"string","enum":["yes","no","unsure"]},
  "scene":{"type":"string","description":"وصف قصير للمشهد بالعربي في ٦ كلمات"}},
  "required":["celebration","amusement","fireworks","crowd","scene"]}
Q=("بص على الصورة وقول: فيها احتفال (زينة/بالونات/ناس بتحتفل)؟ فيها مدينة ملاهي أو مركب ترفيهي أو ألعاب؟ "
   "فيها ألعاب نارية؟ فيها زحام ناس؟ ووصف المشهد في ٦ كلمات.")
def ask(img):
    b64=base64.b64encode(open(img,"rb").read()).decode()
    p={"model":MODEL,"input":[{"type":"text","text":Q},{"type":"image","data":b64,"mime_type":"image/png"}],
       "response_format":{"type":"text","mime_type":"application/json","schema":SCHEMA}}
    for a in range(3):
        try:
            iid,_=G.start(p,log=lambda *x:None)
            return json.loads(G.output_text(G.poll(iid,timeout=180)))
        except Exception as e:
            if a==2: return {"error":str(e)}
            G.backoff(a)
def run(name, video):
    S=json.load(open(f"/tmp/segs/{name}.json",encoding="utf-8"))
    sem=json.load(open("/tmp/qa/semclass.json",encoding="utf-8"))[name]
    R=json.load(open("/tmp/qa/repeat.json",encoding="utf-8"))
    key=[k for k in R if k==os.path.basename(video)] or [k for k in R if os.path.basename(video)[:20] in k]
    bounds=R[key[0]]["bounds"]
    want=[s for s in sem if s["cat"] in ("عبادة وقيام ليل","دعاء وترغيب")]
    td=tempfile.mkdtemp(); jobs=[]
    for s in want:
        t=(s["start"]+s["end"])/2
        b=[x for x in bounds if x[0]<=t<=x[1]] or [min(bounds,key=lambda x:abs(x[0]-t))]
        o=os.path.join(td,f"s{s['i']:02d}.png")
        subprocess.run(["ffmpeg","-v","error","-y","-ss",f"{t:.2f}","-i",video,"-frames:v","1",
                        "-vf","scale=540:-2",o],capture_output=True)
        if os.path.exists(o): jobs.append((s,b[0],o))
    G.init(KEY)
    with ThreadPoolExecutor(4) as ex:
        res=list(ex.map(lambda j: ask(j[2]), jobs))
    print(f"== {name} ({len(jobs)} لقطة على كلام عبادة/دعاء)")
    bad=[]
    for (s,b,_),r in zip(jobs,res):
        if "error" in r: print("   خطأ",r["error"]); continue
        flag = any(r.get(k)=="yes" for k in ("celebration","amusement","fireworks"))
        if flag: bad.append((s,b,r))
        print(f"   {s['start']:5.1f}ث {s['cat'][:14]:15s} احتفال={r['celebration']} ملاهي={r['amusement']} "
              f"ألعاب={r['fireworks']} زحام={r['crowd']} — {r['scene']}")
    print("   مخالفات:", len(bad))
if __name__=="__main__":
    for pair in sys.argv[1:]:
        n,v=pair.split("|"); run(n,v)
