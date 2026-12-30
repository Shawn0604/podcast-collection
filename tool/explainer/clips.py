# 短影音 v6 的「短版」（使用者 2026-12-02：先專注短影音、提高曝光）：從同一支影片挑三段數字最強的，各自做成 10–25 秒的短版，
# 中午、傍晚、晚上另外發（tool/short_post.js clip 1|2|3，.github/workflows/clips.yml）。2026-12-03 起從兩支改三支
# （使用者：好，改成 3 支；12/2 第一支短版 FB 9,360 次觀看、主影片 12 次）
# - 旁白直接拿主影片每一場的 wav（voice.py 的 timing.json 記了檔名），不多花語音額度
# - 開頭一律 direct（不放封面，第 0 秒就有畫面和字幕），片尾多 1.8 秒字卡「完整解說在早上五分鐘」；2026-12-30 起中文改成單獨一張「追蹤 早上五分鐘」的卡（voice.py follow）
# - 挑哪三段：short.json 有 "clips": [場次, …]（從 0 算）就照它；沒有就自動挑——不含最後一場（問題）、
#   旁白 7–26 秒、句子裡的數字多、畫面有計數器／長條／公式的優先，盡量不相鄰（不相鄰的湊不滿三段，才用相鄰的補；
#   沒內容的段落不硬湊第三支，那天就只發兩支）
# 用法（tool/short_video.py main_v6 會呼叫）：python3 tool/explainer/clips.py 稿子.json 主影片工作資料夾 輸出資料夾
#   輸出：輸出資料夾/日期-c1.mp4、-c2.mp4、-c3.mp4、日期-clips.json（每支的場次、標題、長度）
#   傍晚那支（"slot": "b"，2026-12-03）：日期-b-c1..3.mp4、日期-b-clips.json（發文時是當天的精華 4–6）
import datetime, json, os, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
import voice  # noqa: E402
import short_video as sv  # noqa: E402

N = 3
SOLO_N = 6  # 傍晚獨立短片一天 6 支（apps-script/Code.gs CLIP_PLAN_SOLO 精華 5–10）
# 獨立短片的順序（2026-12-27）：不再照 score 排。拿 12/19–12/26 的 34 支對過，score（數字多、大圖表多）和觀看沒關係，看完率還反過來（相關 −0.55，
# 扣掉字數和發片順位後 −0.47、p=0.007）。改成有 link（世界 × 台灣）的都發，不發的那支從沒有 link 的挑；發的 5 支每天輪流換時段和聲音，1/10 比成績才公平。
# 要退回照分數排，把日期改成 9999-12-31
ORDER_FROM = '2026-12-27'
SOLO_POST = 5  # 12/27 那批：6 支裡實際發幾支（Code.gs CLIP_PLAN_SPACED：精華 5–9）
# 2026-12-28 那批起 6 支全發、6 支一起輪流換時段（使用者 2026-12-28；Code.gs CLIP_PLAN_ALL6 多了隔天 0 點的精華 10）
ALL6_FROM = '2026-12-28'
# 哪 3 支用完整版語音（使用者 2026-12-28「好聲音每天換時段」）：以前固定給前 3 支＝台北 20、3、6 點，聲音和時段綁在一起，比不出是哪個的功勞。
# 每列是那天用完整版語音的時段（0＝20 點，1、2、3、4＝隔天 3、6、12、16 點，5＝隔天 0 點），照日期序數除以 6 的餘數查；下一個 6 天換成沒輪到的那 3 個。
# 12 天一輪：每個題目順位在每個時段都剛好一次完整版、一次輕量版；每天 3 支裡固定 2 支排在前 4 順位（世界 × 台灣）。改這張表要跑 test_solo_order.py
FULL_SLOTS = [(0, 3, 4), (2, 4, 5), (0, 1, 3), (2, 4, 5), (0, 3, 4), (1, 2, 5)]
# 獨立短片的版面（使用者 2026-12-24：製片邏輯不改，提高影片水準；字卡不要一直刷新、數字不要螢光）、特效要高級）：立體字卡、慢速運鏡、數字滾到定位
# （player.html body.polish）。要退回原本的畫面，把日期改成 9999-12-31；試做時 SOLO_POLISH=1／0 強制開關
POLISH_FROM = '2026-12-25'
MIN_S, MAX_S = 7, 26      # 一段旁白幾秒內才剪（太短沒內容、太長就不短了）
END_S = 1.8               # 片尾字卡
STRONG = {'counter', 'bars', 'formula', 'split', 'block'}  # 有大數字、有對比的畫面
ENDCARD = {'zh': '完整版在「早上五分鐘」', 'en': 'Full story: FiveMinute Daily', 'solo': '每天更多在「早上五分鐘」'}  # 字幕一行放得下（16 字內）
# 單獨看時沒頭沒尾的開頭（「其中晶片…」）：這種段落分數打折，盡量不挑
CONNECTIVE = re.compile(r'^(其中|而且|而|但是|但|所以|另外|還有|那|這|也|兩邊|因為|不過|接著|然後)')


def score(scene):
    text = ''.join(scene.get('lines', []))
    digits = len(re.findall(r'\d[\d,.]*', text))
    strong = sum(1 for e in scene.get('els', []) if e.get('type') in STRONG)
    first = (scene.get('lines') or [''])[0]
    return digits + 2 * strong - (4 if CONNECTIVE.match(first) else 0) - (2 if first.endswith(('？', '?')) else 0)


def solo_order(short):
    """獨立短片的順序（場次，從 0 算）：第 1 支當天 20 點、第 6 支隔天 0 點；12/27 那批第 6 支不發"""
    scenes = short['scenes'][:-1]
    # 選題不合格的那幾支不剪（tool/check_short.js --drop-bad 寫的，例：'2,5'，2026-12-30）；少一支時空下來的是最後一個時段（隔天 0 點）
    drop = {int(x) - 1 for x in os.environ.get('SOLO_DROP', '').split(',') if x.strip().isdigit()}
    idx = sorted((i for i in range(len(scenes)) if i not in drop), key=lambda i: (not scenes[i].get('link'), i))
    post = SOLO_N if short['date'] >= ALL6_FROM else SOLO_POST
    go, spare = idx[:post], idx[post:SOLO_N]
    k = datetime.date.fromisoformat(short['date']).toordinal() % len(go) if go else 0
    return go[k:] + go[:k] + spare


def full_order(short):
    """哪幾支用完整版語音（場次，從 0 算，最多 3 支）；12/27 以前的稿子照舊是排前面的 3 支"""
    order = pick(short, [])
    if short.get('date', '') < ALL6_FROM:
        return order[:3]
    day = datetime.date.fromisoformat(short['date'])
    slots, half = FULL_SLOTS[day.toordinal() % 6], (day - datetime.date.fromisoformat(ALL6_FROM)).days // 6 % 2
    return [i for at, i in enumerate(order) if (at in slots) != bool(half)]


def pick(short, lens):
    """回傳要剪的場次（從 0 算），最多 N 段"""
    scenes = short['scenes']
    if short.get('solo'):  # 傍晚 6 支獨立短片（2026-12-19）：最後一場（問題）以外每一場都是一支，全剪
        # 精華 5＝當天 20 點，10＝隔天 0 點（12/28 那批起），6、7、8、9＝隔天 3、6、12、16 點（Code.gs CLIP_PLAN_ALL6）
        if short.get('date', '') >= ORDER_FROM:
            return solo_order(short)
        return sorted(range(len(scenes) - 1), key=lambda i: (-score(scenes[i]), i))[:SOLO_N]
    if short.get('clips'):
        return [i for i in short['clips'] if 0 <= i < len(scenes) - 1][:N]
    cand = [i for i in range(len(scenes) - 1) if MIN_S <= lens[i] <= MAX_S]
    cand.sort(key=lambda i: (-score(scenes[i]), i))
    good = [i for i in cand if score(scenes[i]) > 0]  # 有數字、有畫面的段落；分數 0 以下（接續詞、只有問句）單獨看沒內容
    out = []

    def add(pool, apart, upto):
        for i in pool:
            if len(out) >= upto:
                return
            if i not in out and (not apart or all(abs(i - j) > 1 for j in out)):
                out.append(i)
    add(good, True, N)    # 先挑不相鄰的
    add(good, False, N)   # 湊不滿三段：用分數高的相鄰段落補（內容不同，只是在主影片裡接在一起）
    add(cand, True, 2)    # 好段落不到兩段：照原本（12/2 兩支版）的挑法補到兩段，弱的段落不硬湊第三支
    add(cand, False, 2)
    return sorted(out)


def first_now(e):
    """地圖：最早亮的那一組／那個標籤提前到第 0 秒（第一格不要是一張空地圖）；其他的不動，才會跟旁白對得上"""
    if e.get('type') != 'map':
        return e
    ats = [x.get('at', 0) for x in e.get('groups', []) + e.get('labels', [])]
    d = min(ats) if ats else 0
    now = lambda x: dict(x, at='now') if x.get('at', 0) == d else x
    return dict(e, groups=[now(x) for x in e.get('groups', [])], labels=[now(x) for x in e.get('labels', [])])


def title_of(scene):
    """短版的標題：這一段的前兩句接起來（40 字內）"""
    t = '，'.join(l.rstrip('，。？！') for l in scene['lines'][:2])
    return t[:40]


def main(script_path, work_dir, out_dir):
    short = json.loads(Path(script_path).read_text(encoding='utf-8'))
    work, out = Path(work_dir).resolve(), Path(out_dir).resolve()
    timing = json.loads((work / 'timing.json').read_text(encoding='utf-8'))
    wavs = [work / w for w in timing.get('wavs', [])]
    if len(wavs) != len(short['scenes']) or not all(w.exists() for w in wavs):
        print('短版：找不到每一場的旁白（timing.json 沒有 wavs），不做')
        return []
    lens = [sv.wav_len(w) for w in wavs]
    idx = pick(short, lens)
    lang = short.get('lang', 'zh')
    suf = '-en' if lang == 'en' else '-b' if short.get('slot') == 'b' else ''
    made = []
    for n, i in enumerate(idx, 1):
        cdir = work / f'clip{n}'
        cdir.mkdir(exist_ok=True)
        sc = dict(short['scenes'][i])
        sc['type'] = 'beat'
        # 計數器第 0 秒就是完整數字（停在 0.0 的第一格最沒吸引力）；第一場的元素本來就從第 0 秒出現
        sc['els'] = [dict(e, count_at='now') if e.get('type') == 'counter' else first_now(e) for e in sc.get('els', [])]
        script = {k: short[k] for k in ('date', 'lang', 'slot', 'series', 'head', 'head_hl', 'cover', 'cover_num') if k in short}
        if short.get('solo'):  # 傍晚獨立短片（2026-12-19）：刊頭用這一支自己的標題，不是整支的
            script.update(solo=True, head=sc.get('head') or title_of(sc), head_hl=sc.get('head_hl', ''), series='新聞解說' + ('｜' + sc['tags'][0] if sc.get('tags') else ''))
            if os.environ.get('SOLO_POLISH', '1' if short['date'] >= POLISH_FROM else '0') == '1':
                script['polish'] = True
        script.update(hook='direct', endcard=ENDCARD['solo' if short.get('solo') else 'en' if lang == 'en' else 'zh'], scenes=[sc])
        t = voice.assemble([sc], [wavs[i]], cdir, voice.LEAD['direct'], END_S, 'voice')
        t['endcard_at'] = t['beats'][-1]['lines'][-1]['e'] + 0.4
        if voice.follow(short):  # 字幕那句換成一張追蹤卡（2026-12-30）
            t['follow_at'] = t['endcard_at']
        (cdir / 'timing.json').write_text(json.dumps(t, ensure_ascii=False, indent=1), encoding='utf-8')
        cs = cdir / 'script.json'
        cs.write_text(json.dumps(script, ensure_ascii=False, indent=1), encoding='utf-8')
        mp4 = out / f"{short['date']}{suf}-c{n}.mp4"
        r = subprocess.run(['node', str(HERE / 'render.js'), str(cs), str(cdir), str(mp4)], env=dict(os.environ, FFMPEG=sv.FFMPEG))
        if r.returncode:
            print(f'短版 {n} 畫面產生失敗，跳過')
            continue
        made.append(dict(n=n, scene=i, title=title_of(sc), seconds=round(t['total'], 1), file=mp4.name, lines=sc['lines'],
                         **({'solo': True, 'caption': sc.get('caption', ''), 'source': sc.get('source', ''), 'tags': sc.get('tags', [])} if short.get('solo') else {})))
        print(f'短版 {n}：第 {i + 1} 場「{title_of(sc)}」{t["total"]:.1f} 秒 → {mp4.name}')
    (out / f"{short['date']}{suf}-clips.json").write_text(json.dumps(dict(date=short['date'], lang=lang, slot=short.get('slot', ''), clips=made), ensure_ascii=False, indent=1), encoding='utf-8')
    return made


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit('用法：python3 tool/explainer/clips.py 稿子.json 主影片工作資料夾 輸出資料夾')
    main(*sys.argv[1:])
