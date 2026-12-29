# 獨立短片的順序（tool/explainer/clips.py solo_order，2026-12-27）：有 link（世界 × 台灣）的都會發、每天輪流換時段；12/28 那批起 6 支全發；12/27 以前的稿子照舊。python3 tool/test_solo_order.py（test_clips.js 會一起跑）
import datetime, json, os, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent / 'explainer'))
import clips  # noqa: E402


def short(date, links):
    return {'solo': True, 'date': date, 'scenes': [dict({'lines': [f'第 {i} 支 1 2 3']}, **({'link': {'tw': '台灣', 'world': '美國'}} if i in links else {})) for i in range(6)] + [{'lines': ['你覺得呢？']}]}


# 12/27 那批：發 5 支，不發的是沒有 link 的
p = clips.pick(short('2026-12-27', {1, 2, 4, 5}), [])
assert {1, 2, 4, 5} <= set(p[:5]) and p[5] == 3, ('12/27 世界 × 台灣的要全部發', p)
# 12/28 那批起 6 支全發，12 天裡每一支在每個時段各 2 次
days = [(datetime.date(2026, 12, 28) + datetime.timedelta(d)).isoformat() for d in range(12)]
slots, voiced = [[0] * 6 for _ in range(6)], [[0] * 6 for _ in range(6)]
for d in days:
    p = clips.pick(short(d, {1, 2, 4, 5}), [])
    assert sorted(p) == list(range(6)), (d, p)
    assert p == clips.pick(short(d, {1, 2, 4, 5}), []), '配音和剪片各叫一次 pick，順序要一樣'
    for at, i in enumerate(p):
        slots[i][at] += 1
    v = clips.full_order(short(d, {1, 2, 4, 5}))
    assert len(v) == 3 and len(set(v) & {1, 2, 4, 5}) == 2, ('每天 3 支完整版語音，2 支是世界 × 台灣', d, v)
    for i in v:
        voiced[i][p.index(i)] += 1
assert slots == [[2] * 6] * 6, ('每一支輪到每個時段的次數要一樣', slots)
assert voiced == [[1] * 6] * 6, ('完整版語音：12 天裡每一支在每個時段都一次有、一次沒有', voiced)
p = short('2026-12-27', {1, 2, 4, 5})
assert clips.full_order(p) == clips.pick(p, [])[:3], '12/27 那批重做時聲音照舊'
assert len(clips.pick(short(days[0], set()), [])) == 6 and len(clips.pick(dict(short(days[0], {0}), scenes=short(days[0], {0})['scenes'][:3] + [{'lines': ['？']}]), [])) == 3
old = short('2026-12-26', {5})
old['scenes'][3]['els'] = [{'type': 'counter'}]
assert clips.pick(old, [])[0] == 3, '12/27 以前的稿子重做時照舊用分數排'
# 選題不合格的那一支不剪，其他 5 支照發（2026-12-30）
os.environ['SOLO_DROP'] = '3'
p = clips.pick(short(days[0], {1, 2, 4, 5}), [])
assert sorted(p) == [0, 1, 3, 4, 5] and 2 not in clips.full_order(short(days[0], {1, 2, 4, 5})), p
del os.environ['SOLO_DROP']
assert len(clips.pick(short(days[0], {1, 2, 4, 5}), [])) == 6
# 後台標嚴格、寬鬆用的順序（tool/topic_gate.js soloOrder）要和這裡一樣
cases = [(short(d, l), dr) for d in days for l, dr in (({1, 2, 4, 5}, []), (set(range(6)), []), (set(range(6)), [2]))]
js = subprocess.run(['node', '-e', "const G=require('./tool/topic_gate');console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(([j,d])=>G.soloOrder(j,d))))"],
                    input=json.dumps(cases), stdout=subprocess.PIPE, universal_newlines=True, check=True, cwd=str(Path(__file__).resolve().parent.parent)).stdout
for (s, dr), got in zip(cases, json.loads(js)):
    os.environ['SOLO_DROP'] = ','.join(str(i + 1) for i in dr)
    assert got == clips.solo_order(s), (s['date'], dr, got, clips.solo_order(s))
del os.environ['SOLO_DROP']
print('獨立短片順序測試通過')
