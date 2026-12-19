"""جرد كارت النهاية لحلقة واحدة — سطر واحد لكل فيديو."""
import json, sys
import btns, cardtext, shots

KEY = "/home/sandbox/.vault/gemini-api-key-005ffd/password"
MODEL = "gemini-3.5-flash-lite"
PROMISE = "ليصلك زاد جديد كل يوم"
SHARE = "ابعته لحد بتحبه"


def run(v, model=MODEL, do_text=True, passes=2):
    dur = shots.probe(v)[0]
    s, _ = btns.find_start(v, dur)
    if s is None:
        s, _ = btns.find_start(v, dur, span=15.0)
    row = {"file": v.split("/")[-1], "dur": round(dur, 2), "card_start": s,
           "card_len": round(dur - s, 2) if s else None}
    if s is None:
        row["err"] = "مفيش كارت"
        return row
    fr = cardtext.frame(v, max(s + 0.3, dur - 0.4))
    import shutil
    shutil.copy(fr, "/tmp/qa/cards/" + v.split("/")[-1].replace(".mp4", "") + ".png")
    c = btns.classify_card(fr)
    row["share_btn"] = c["share_btn"]["color"] if c["share_btn"] else None
    row["plat_btn"] = (c["platform_btn"]["color"], c["platform_btn"]["rgb"]) if c["platform_btn"] else None
    if do_text:
        r = cardtext.read(v, dur, KEY, MODEL, card_start=s, passes=passes)
        row["texts"] = r.get("texts", {})
        row["agree"] = r.get("agree", {})
    return row


if __name__ == "__main__":
    out = []
    for v in sys.argv[1:]:
        try:
            r = run(v)
        except Exception as e:
            r = {"file": v.split("/")[-1], "err": f"{type(e).__name__}: {e}"}
        out.append(r)
        print(json.dumps(r, ensure_ascii=False), flush=True)
    json.dump(out, open("/tmp/inv_out.json", "a"), ensure_ascii=False)
