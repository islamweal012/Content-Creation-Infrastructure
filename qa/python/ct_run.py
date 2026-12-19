import json, sys
import cardtext, shots
KEY="/home/sandbox/.vault/gemini-api-key-005ffd/password"
MODEL="gemini-3.5-flash-lite"
for v in sys.argv[1:]:
    dur = shots.probe(v)[0]
    r = cardtext.read(v, dur, KEY, MODEL)
    print("###", v.split("/")[-1], "dur=", round(dur,2))
    if not r["ok"]:
        print("  ", r["why"]); continue
    print("  card_start=", r["card_start"], "frame=", r["t"])
    for k, val in r["texts"].items():
        print(f"  {k}: {val}")
    print("  agree:", {k:int(x) for k,x in r["agree"].items()})
