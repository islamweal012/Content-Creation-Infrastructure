"""قرار ٢٨٦ — تصنيف كل جملة منطوقة دلاليًا (٥ فئات) — نص فقط، رخيص."""
import json, sys
import gemini_client as G
KEY="/home/sandbox/.vault/gemini-api-key-005ffd/password"
MODEL="gemini-3.5-flash-lite"
CATS=["عبادة وقيام ليل","غفلة ولهو","احتفال وزحام","عذاب ووعيد","دعاء وترغيب","مشهد عام"]
SCHEMA={"type":"object","properties":{"items":{"type":"array","items":{"type":"object",
  "properties":{"i":{"type":"integer"},"cat":{"type":"string","enum":CATS},
  "night":{"type":"boolean","description":"الجملة بتتكلم عن الليل أو قيام الليل أو الفجر/السحر؟"}},
  "required":["i","cat","night"]}}},"required":["items"]}
Q=("صنّف كل جملة من الجمل دي لواحدة من الفئات: " + " · ".join(CATS) +
   ". وحدد night=true لو الجملة بتتكلم عن الليل أو قيام الليل أو الفجر أو السحور. "
   "رجّع لكل جملة رقمها i زي ما هو.")
def classify(segs):
    G.init(KEY)
    body=[{"i":i,"text":s["text"]} for i,s in enumerate(segs)]
    payload={"model":MODEL,"input":[{"type":"text","text":Q+"\n"+json.dumps(body,ensure_ascii=False)}],
             "response_format":{"type":"text","mime_type":"application/json","schema":SCHEMA}}
    iid,_=G.start(payload,log=lambda *a:None)
    return json.loads(G.output_text(G.poll(iid,timeout=180)))["items"]
if __name__=="__main__":
    out={}
    for name in sys.argv[1:]:
        segs=json.load(open(f"/tmp/segs/{name}.json",encoding="utf-8"))
        items=classify(segs)
        by={x["i"]:x for x in items}
        rows=[{"i":i,"start":s["start"],"end":s["end"],"text":s["text"],
               "cat":by.get(i,{}).get("cat","غير مصنّف"),"night":by.get(i,{}).get("night",False)}
              for i,s in enumerate(segs)]
        out[name]=rows
        print(f"== {name}")
        for r in rows:
            print(f"  #{r['i']+1:02d} {r['start']:5.1f}ث {r['cat']:16s} night={str(r['night']):5s} {r['text'][:46]}")
    json.dump(out,open("/tmp/qa/semclass.json","w"),ensure_ascii=False,indent=1)
