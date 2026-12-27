// 旁白數字核對（tool/voice_check.py、tool/short_video.py check_voice）的離線測試：不裝語音辨識、不連網路。node tool/test_voice_check.js（docs.yml 會跑）
// 聽到的文字是 2026-12-17–12-24 已發布影片真的辨識結果：3 段真的念錯要抓到，同音字、簡體、國字寫法不能誤判（誤判會白花 Gemini 額度重配）
'use strict';
const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
// pypinyin 換成小字典：只列這裡用到的同音字，其他字各自當成不同的音
const FAKE = `
import sys, json, types, tempfile
from pathlib import Path
sys.path.insert(0, 'tool')
P = {c: p for p, cs in {'shi': '十是石', 'yi': '一以億', 'ba': '八巴', 'sou': '艘騷', 'er': '二', 'san': '三', 'si': '四', 'dian': '點', 'ling': '零'}.items() for c in cs}
sys.modules['pypinyin'] = types.SimpleNamespace(lazy_pinyin=lambda t: [P.get(c, c) for c in t])
import voice_check as V
import short_video as sv
`;
const run = code => JSON.parse(execFileSync(py, ['-c', FAKE + code], { cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1', FFMPEG_OPTIONAL: '1' }) }).trim().split('\n').pop());

// 1. 比對
const cases = [
  ['輝達已出資逾 10 億美元，把產能鎖到 2030 年', '挥达已出资于1亿美元把产能锁到2030年', ['10億'], '12/22 傍晚精華 8：十億念成一億'],
  ['今年經濟成長預測，從 11.48% 調到 13.5%，連續 7 個月超過 2%', '今年經濟成長預測從1.48%挑到3.5%連續七個月超過2%', ['11.48%', '13.5%'], '12/18 精華 1：漏掉十'],
  ['比上月成長 0.3%，市場原本猜減少 0.3%，多 11.6%', '比上月成长3%, 市场原本猜减少3%,多11.6%。', ['0.3%', '0.3%'], '12/19 傍晚精華 6：漏掉零點'],
  ['成長 2%，明年也是 2%', '成長2%明年也是3%', ['2%'], '同一個數字出現兩次，只有第二次念錯也要抓到'],
  ['利率 3.5%', '利率13.5%', ['3.5%'], '多念一個十也算錯'],
  ['台股 12 月 18 日，盤中大漲 1,141 點', '台股是2月18日,盤中大涨1141點', [], '十二月寫成「是2月」，音一樣'],
  ['一天攻擊 8 艘油輪，創 2 月以來新高', '一天攻擊巴騷油輪創2月以來新高', [], '八艘寫成「巴騷」'],
  ['9 位委員，1 美元還能換 161.5 日圓', '9位委員以美元還能換161.5日圓', [], '一寫成「以」'],
  ['雲端租機器 100 億，一年多了 146%', '雲端租機器100億一年多了146%', [], '100億後面的「一年」不是同一個數字'],
  ['一年約 3,600 億，再砸 146.5 億元', '一年約3千600億再砸一百四十六點五億元', [], '國字、混寫都認得'],
  ['國會 331 比 0 剛通過', '國會331.0剛通過', [], '331 比 0 寫成 331.0'],
  ['11 月批發業年增 47%，零售只多 0.4%', '11月批發業年增4.7%,零售只多0.4%', ['47%'], '12/24 傍晚第 5 支：四十七念成四點七'],
  ['2030 年，2 個月', '二零三零年兩個月', [], '年份逐字念、兩'],
];
const got = run(`print(json.dumps([V.wrong(a, b) for a, b in json.loads(${JSON.stringify(JSON.stringify(cases.map(c => c.slice(0, 2))))})], ensure_ascii=False))`);
cases.forEach((c, i) => assert.deepStrictEqual(got[i], c[2], c[3]));

// 2. 重配時交給語音模型的寫法
const sp = { '逾 10 億美元': '逾十億美元', '從 11.48% 調到 13.5%': '從百分之十一點四八調到百分之十三點五', '2030 年': '二零三零年', '3,600 億': '三千六百億', '10,005 人': '一萬零五人', '減少 0.3%': '減少百分之零點三', '2 個月': '兩個月', '12 月 21 日': '十二月二十一日', '0050': '零零五零' };
assert.deepStrictEqual(run(`print(json.dumps([V.spell(t) for t in json.loads(${JSON.stringify(JSON.stringify(Object.keys(sp)))})], ensure_ascii=False))`), Object.values(sp), '數字寫成國字');

// 3. 重配流程（假的語音和辨識：聲音檔的內容就是「聽到的文字」）
const flow = `
V.listen = lambda w, f='ffmpeg', pad=False: Path(w).read_text(encoding='utf-8').split('|')[-1 if pad else 0]  # 有 | ＝第二次聽到的不一樣
def go(first, takes, budget=4, script='出資逾 10 億美元', pre=None):
    V._off[0] = False
    d = Path(tempfile.mkdtemp()); w = d / 'a.wav'; w.write_text(first, encoding='utf-8'); asked = []; rep = {'scenes': []}; b = [budget]
    if pre: V.listen, keep = pre, V.listen
    def redo(t, p):
        asked.append(t); x = takes[len(asked) - 1]
        if isinstance(x, BaseException): raise x
        p.write_text(x, encoding='utf-8')
    sv.check_voice(script, w, redo, rep, b)
    if pre: V.listen = keep
    return dict(final=w.read_text(encoding='utf-8'), asked=asked, rep=rep, left=b[0], ok=w.with_suffix('.ok').exists(), files=len(list(d.iterdir())))
def boom(*a, **k): raise RuntimeError('沒有模型')
bad, good = '出資逾1億美元', '出資逾10億美元'
print(json.dumps(dict(
  right=go(good, []), twice=go(bad + '|' + good, []), fixed=go(bad, [good]), second=go(bad, [bad, good]), never=go(bad, [bad, bad, good]),
  quota=go(bad, [sv.DailyQuota('m')]), net=go(bad, [OSError('timeout')]), exit=go(bad, [SystemExit('x')]), none=go(bad, [good], 0), broken=go(bad, [], pre=boom)), ensure_ascii=False))`;
const f = run(flow);
assert.deepStrictEqual([f.right.asked.length, f.right.ok, f.right.rep.scenes.length], [0, true, 0], '念對：不重配');
assert.deepStrictEqual([f.twice.asked.length, f.twice.ok], [0, true], '第一次聽錯、再聽一次是對的：不重配');
assert.deepStrictEqual([f.fixed.final, f.fixed.asked, f.fixed.left, f.fixed.ok, f.fixed.rep.scenes[0].left], ['出資逾10億美元', ['出資逾十億美元'], 3, true, []], '念錯：用國字重配，換成對的那次');
assert.deepStrictEqual([f.second.final, f.second.asked.length, f.second.ok], ['出資逾10億美元', 2, true], '第二次才對');
assert.deepStrictEqual([f.never.asked.length, f.never.ok, f.never.rep.scenes[0].left, f.never.files], [2, false, ['10億'], 1], '最多重配 2 次；還是錯就記下來、不當成檢查過，也不留暫存檔');
for (const k of ['quota', 'net', 'exit']) assert.deepStrictEqual([f[k].final, f[k].rep.scenes[0].quota, f[k].ok], ['出資逾1億美元', true, false], k + '：重配失敗用原本的，不讓整支做不出來');
assert.strictEqual(f.none.asked.length, 0, '這支的重配次數用完就不再配');
assert.ok(/沒有模型/.test(f.broken.rep.skipped) && !f.broken.asked.length && !f.broken.ok, '辨識壞掉：照常出片、不重配，記下沒核對');

// 4. 獨立短片換完整版語音（2026-12-27）：最好的 3 支才換；念錯、額度用完都留輕量版，不能讓整支做不出來
const full = run(`
V.listen = lambda w, f='ffmpeg', pad=False: Path(w).read_text(encoding='utf-8')
def go(takes, order=[4, 0, 2, 1]):
    V._off[0] = False
    d = Path(tempfile.mkdtemp()); asked = []
    (d / 'tts-usage.json').write_text(json.dumps(dict(calls={'lite': 7})), encoding='utf-8')
    texts = [f'第{c}支 {n} 億！' for c, n in zip('甲乙丙丁戊', (10, 20, 30, 40, 50))]
    def fake(t, voice, style, wv, model):
        asked.append(t); x = takes[len(asked) - 1]
        if isinstance(x, BaseException): raise x
        Path(wv).write_text(x or t, encoding='utf-8')
    keep, sv.tts_gemini38 = sv.tts_gemini38, fake
    out = sv.full_voice(texts, order, ['L'] * 5, 'Charon', d)
    sv.tts_gemini38 = keep
    return dict(full=[i for i, w in enumerate(out) if w != 'L'], asked=len(asked), usage=json.loads((d / 'tts-usage.json').read_text(encoding='utf-8')))
print(json.dumps(dict(ok=go(['', '', '']), bad=go(['', '第甲支1億', '']), quota=go(['', sv.DailyQuota('m')]), none=go([sv.DailyQuota('m')]), net=go([SystemExit('x')])), ensure_ascii=False))`);
assert.deepStrictEqual([full.ok.full, full.ok.asked, full.ok.usage.full, full.ok.usage.calls['gemini-3.8-flash-tts']], [[0, 2, 4], 3, [5, 1, 3], 3], '只換最好的 3 支、記下用了幾次');
assert.deepStrictEqual([full.bad.full, full.bad.asked], [[2, 4], 3], '念錯數字的留輕量版，不重配');
assert.deepStrictEqual([full.quota.full, full.quota.asked], [[4], 2], '額度用完：已經配好的留著，其餘輕量版');
assert.deepStrictEqual([full.none.full, full.net.full], [[], []], '一支都沒配成：整批照舊');

console.log('旁白數字核對測試通過（' + cases.length + ' 組比對、' + Object.keys(sp).length + ' 種寫法、重配流程）');
