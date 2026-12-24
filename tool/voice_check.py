# 旁白成品檢查：配音做好後，用語音辨識把聲音轉回文字，和稿子逐個比對數字（2026-12-24）。
# 為什麼：12/22 傍晚那支稿子和字幕都是「逾 10 億美元」，Gemini 念成「逾一億美元」。check_short.js 只看稿子，聽不到成品。
# - 辨識用 faster-whisper（開源、在 Actions 上跑，不花 Gemini 額度）；只比稿子裡的阿拉伯數字（含萬、億、兆），不比其他字
# - tool/short_video.py narrate 每做好一場就呼叫 check()；不對就重配（次數上限見 short_video.py VOICE_RETRY）
# - 沒裝 faster-whisper 或辨識自己出錯：不檢查、照常出片（檢查壞掉不能擋發文）
# 手動檢查一個聲音檔：python3 tool/voice_check.py 聲音.wav "稿子文字"
import os, re, sys

MODEL = os.environ.get('VOICE_CHECK_MODEL') or 'small'   # 也可以填本機的模型資料夾
SIMP = str.maketrans('亿万两点负兩〇', '億萬二點負二零')
DIG = {c: i for i, c in enumerate('零一二三四五六七八九')}
SMALL = {'十': 10, '百': 100, '千': 1000}
BIG = {'萬': 10 ** 4, '億': 10 ** 8, '兆': 10 ** 12}
NUM = re.compile(r'(?:\d[\d,]*(?:\.\d+)?|[零一二三四五六七八九十百千萬億兆]|(?<=[零一二三四五六七八九十百千\d])點(?=[零一二三四五六七八九\d]))+')


def split_num(m):
    """「100億一年」：阿拉伯數字＋億／萬後面單獨一個國字是下一個詞，不是同一個數字"""
    return re.sub(r'(?<=\d)([萬億兆]+)[一二三四五六七八九]$', r'\1', m)


def value(s):
    """一段數字的值：146.5億、3千600億、一億、二點七五、二零三零、十二 都認得"""
    s = s.replace(',', '')
    m = re.fullmatch(r'[零一二三四五六七八九]{2,}', s)
    if m:  # 逐字念的年份：二零三零
        return float(''.join(str(DIG[c]) for c in s))
    total = sect = 0.0
    cur = None
    for t in re.findall(r'\d+(?:\.\d+)?|點[零一二三四五六七八九\d]+|.', s):
        if t[0].isdigit():
            cur = float(t)
        elif t[0] == '點':
            cur = float(f'{int(cur or 0)}.' + ''.join(str(DIG.get(c, c)) for c in t[1:]))
        elif t in DIG:
            cur = float(DIG[t])
        elif t in SMALL:
            sect += (1 if cur is None else cur) * SMALL[t]
            cur = None
        elif t in BIG:
            sect += cur or 0
            total += (sect or 1) * BIG[t]
            sect, cur = 0.0, None
    return round(total + sect + (cur or 0), 4)


def norm(text):
    """「10 億」「146.5 億」數字和單位之間的空白拿掉、簡體的單位換成正體"""
    return re.sub(r'(?<=\d)\s+(?=[十百千萬億兆%％])|(?<=[萬億兆])\s+(?=\d)', '', text.translate(SIMP))


def numbers(text, arabic_only=False):
    """norm() 過的文字裡的數字 [(原文, 值, 起點, 終點)]；arabic_only＝只要有阿拉伯數字的（稿子裡的「一起」「兩倍」不比）"""
    out = []
    for m in NUM.finditer(text):
        raw = split_num(m[0])
        if not arabic_only or re.search(r'\d', raw):
            out.append((raw, value(raw), m.start(), m.start() + len(raw)))
    return out


def cn_int(n):
    """整數的國字念法：10→十、146→一百四十六、3600→三千六百、10005→一萬零五"""
    if n == 0:
        return '零'
    out, zero = '', False
    for u, name in ((10 ** 12, '兆'), (10 ** 8, '億'), (10 ** 4, '萬'), (1, '')):
        sec, n = divmod(n, u)
        if not sec:
            zero = zero or bool(out)
            continue
        if out and (zero or sec < 1000):
            out += '零'
        t, z = '', False
        for d, w in ((1000, '千'), (100, '百'), (10, '十'), (1, '')):
            q, sec = divmod(sec, d)
            if q:
                t += ('零' if z and t else '') + '零一二三四五六七八九'[q] + w
                z = False
            else:
                z = True
        out, zero = out + t + name, False
    return out[1:] if out.startswith('一十') else out


def cn_digits(s):
    return ''.join('點' if c == '.' else '零一二三四五六七八九'[int(c)] for c in s if c != ',')


def cn_num(s):
    s = s.replace(',', '')
    if len(s) > 1 and s[0] == '0' and '.' not in s:  # 0050 這種代號
        return cn_digits(s)
    a, _, b = s.partition('.')
    return cn_int(int(a)) + ('點' + cn_digits(b) if b else '')


def spell(text, digits=False):
    """阿拉伯數字換成國字念法（重配時交給語音模型，字幕不變）：10 億→十億、11.48%→百分之十一點四八、2030 年→二零三零年"""
    f = cn_digits if digits else cn_num
    t = re.sub(r'(\d[\d,]*(?:\.\d+)?)\s*[%％]', lambda m: '百分之' + f(m[1]), text)
    t = re.sub(r'(?<![\d,.])(\d{4})(?=\s*年)', lambda m: cn_digits(m[1]), t)
    t = re.sub(r'(?<![\d,.])2(?=\s*(?:個|萬|億|兆|千|次|家|艘|支|倍|天|位|座|條|名|人))', '兩', t)
    t = re.sub(r'\d[\d,]*(?:\.\d+)?', lambda m: f(m[0]), t)
    return re.sub(r'(?<=[零一二兩三四五六七八九十百千萬億兆點])\s+|\s+(?=[零一二兩三四五六七八九十百千萬億兆百])', '', t)


def missing(script, heard):
    """稿子有、但聲音裡沒照順序念到的數字（最長共同子序列以外的）"""
    a, b = numbers(script, True), [x[1] for x in numbers(heard)]
    n, m = len(a), len(b)
    L = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            L[i][j] = L[i + 1][j + 1] + 1 if a[i][1] == b[j] else max(L[i + 1][j], L[i][j + 1])
    out, i, j = [], 0, 0
    while i < n:
        if j < m and a[i][1] == b[j] and L[i][j] == L[i + 1][j + 1] + 1:
            i, j = i + 1, j + 1
        elif j < m and L[i][j + 1] >= L[i + 1][j]:
            j += 1
        else:
            out.append(a[i])
            i += 1
    return out


def syllables(text, digits=False):
    """拼音（不分聲調）[(音, 是不是數字字)]"""
    from pypinyin import lazy_pinyin
    t = ''.join(re.findall(r'[\u4e00-\u9fff]', spell(text, digits).translate(SIMP)))
    return list(zip(lazy_pinyin(t), [c in DIG or c in SMALL or c in BIG or c == '點' for c in t]))


def sounds_right(before, num, after, heard):
    """同音字補判：辨識把「十二月」寫成「是2月」、「八艘」寫成「巴騷」時，音是對的就不算念錯。
    整句對齊後，這個數字的每個音都要連續對上，而且前後沒有多出來的數字字（3.5 念成 13.5 要抓得到）"""
    for sd in (False, True):
        a0, a1, a2 = syllables(before), syllables(num, sd), syllables(after)
        a = a0 + a1 + a2
        for hd in (False, True):
            b = syllables(heard, hd)
            n, m = len(a), len(b)
            D = [[i + j if not i or not j else 0 for j in range(m + 1)] for i in range(n + 1)]
            for i in range(1, n + 1):
                for j in range(1, m + 1):
                    D[i][j] = min(D[i - 1][j - 1] + (a[i - 1][0] != b[j - 1][0]), D[i - 1][j] + 1, D[i][j - 1] + 1)
            pos, i, j = {}, n, m
            while i and j:
                if D[i][j] == D[i - 1][j - 1] + (a[i - 1][0] != b[j - 1][0]):
                    pos[i - 1] = (j - 1, a[i - 1][0] == b[j - 1][0])
                    i, j = i - 1, j - 1
                elif D[i][j] == D[i - 1][j] + 1:
                    i -= 1
                else:
                    j -= 1
            got = [pos.get(k, (None, False)) for k in range(len(a0), len(a0) + len(a1))]
            if not got or not all(ok for _, ok in got) or got[-1][0] - got[0][0] != len(got) - 1:
                continue
            used = {p for p, ok in pos.values() if ok}
            if any(0 <= p < m and b[p][1] and p not in used for p in (got[0][0] - 1, got[-1][0] + 1)):
                continue
            return True
    return False


def wrong(script, heard):
    """真的念錯的數字（數值對不上、音也對不上）"""
    script, heard = norm(script), norm(heard)
    for a, b in re.findall(r'(\d+)\s*比\s*(\d+)', script):  # 「331 比 0」辨識常寫成「331.0」
        heard = re.sub(rf'(?<![\d.]){a}\.{b}(?!\d)', f'{a}比{b}', heard)
    out = []
    for raw, _, i, j in missing(script, heard):
        if script[j:j + 1] in ('%', '％'):
            j += 1
        if not sounds_right(script[:i], script[i:j], script[j:], heard):
            out.append(script[i:j])
    return out


_model = [None]


def listen(wav, ffmpeg='ffmpeg', pad=False):
    """聲音檔 → 文字。pad＝前後加一點靜音再聽（切的位置不同，偶發的聽錯會不一樣）。不給模型看稿子（給了提示它會照稿子猜，就聽不出念錯）"""
    import subprocess
    import numpy as np
    if _model[0] is None:
        from faster_whisper import WhisperModel
        _model[0] = WhisperModel(MODEL, device='cpu', compute_type='int8')
    raw = subprocess.run([ffmpeg, '-v', 'error', '-i', str(wav), '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<i2').astype('float32') / 32768
    if pad:
        x = np.concatenate([np.zeros(12800, 'float32'), x, np.zeros(8000, 'float32')])
    segs, _ = _model[0].transcribe(x, language='zh', beam_size=5, condition_on_previous_text=False)
    return ''.join(x.text for x in segs)


_off = [False]


def check(script, wav, ffmpeg='ffmpeg'):
    """回傳 (念錯的數字, 聽到的文字)；不能檢查時回傳 (None, 原因)，照常出片"""
    if _off[0]:
        return None, '沒有檢查'
    if not numbers(norm(script), True):
        return [], ''
    try:
        heard = listen(wav, ffmpeg)
        bad = wrong(script, heard)
        if bad:  # 再聽一次，兩次都不對才算念錯（重配要花 Gemini 額度）
            h2 = listen(wav, ffmpeg, pad=True)
            b2 = wrong(script, h2)
            if len(b2) < len(bad):
                bad, heard = b2, h2
        return bad, heard
    except Exception as e:  # 沒裝套件、模型下載失敗、辨識出錯：檢查壞掉不能擋發文
        _off[0] = True
        print(f'旁白數字檢查沒辦法跑（影片照常）：{type(e).__name__} {e}')
        return None, str(e)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('用法：python3 tool/voice_check.py 聲音檔 "稿子文字"')
    bad, heard = check(sys.argv[2], sys.argv[1])
    print('聽到：' + heard)
    print('沒辦法檢查' if bad is None else '念錯：' + '、'.join(bad) if bad else '數字都對')
    sys.exit(1 if bad else 0)
