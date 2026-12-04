# -*- coding: utf-8 -*-
# 12/04 的 FB 樣本只留 90 秒內的 Reels，每個粉專內重新分最紅／最冷（倍數排前 40%／後 40%），看各特徵的比例
import io, sys
import pandas as pd, numpy as np
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
rows = [l.rstrip('\n').split('\t') for l in io.open(sys.argv[1], encoding='utf-8') if not l.startswith('#')]
df = pd.DataFrame(rows[1:], columns=rows[0])
df['ratio'] = df.ratio.astype(float); df['dur'] = pd.to_numeric(df.dur, errors='coerce')
df = df[~df.note.isin(['sponsored', 'promo']) & (df.ch != '我們')]
print('全部同類（含長片）', len(df), '；90 秒內', (df.dur <= 90).sum(), '；超過 90 秒', (df.dur > 90).sum())
print(df.assign(long=df.dur > 90).groupby('ch').long.agg(['sum', 'count']).to_string())
s = df[df.dur <= 90].copy()
C = s.caption
F = {
 '台灣角度': C.str.contains(r'台灣|台股|台積電|台廠|臺灣|台資|台達電|台北|勞保|台美|新台幣|研華|聯發科'),
 '退休勞保買賣': C.str.contains(r'退休|勞保|遺產|繼承|存不到錢|何時該買|該賣|停損|加碼|月費|房貸|租房|股息|配息|自救|閉眼買|多抱|進場'),
 '大波動開頭': C.str.contains(r'^(台股|黃金|美股|費半|輝達)'),
 '前10字有數字': C.str[:10].str.contains(r'\d|[一二三四五六七八九十百千萬億兆]成'),
 '日期來源開頭': C.str.contains(r'^(\d+ ?月|二〇|路透|\d{4}/|再過幾個小時|哈塞特|在 DealBook|今天這一集)'),
 '問句': C.str.contains(r'[？?]'),
 '跟台灣跟錢都無關': ~C.str.contains(r'台灣|台股|台積電|台廠|臺灣|台資|台達電|台北|勞保|台美|新台幣|研華|聯發科|中國|美國|川普|黃仁勳|輝達|錢|股|元|億|萬'),
}
s['rk'] = s.groupby('ch').ratio.rank(pct=True)
top, bot = s[s.rk > 0.6], s[s.rk <= 0.4]
print('\n90 秒內：每個粉專倍數前 40%＝最紅', len(top), '支、後 40%＝最冷', len(bot), '支')
for k, v in F.items():
    print(f'{k:10s} 最紅 {v[top.index].mean()*100:4.0f}%  最冷 {v[bot.index].mean()*100:4.0f}%')
print('\n長度（90 秒內）：最紅中位數', top.dur.median(), '最冷', bot.dur.median())
for lab, lo, hi in [('<30s', 0, 30), ('30-45s', 30, 45), ('45-60s', 45, 60), ('60-90s', 60, 91)]:
    print(lab, f'最紅 {((top.dur >= lo) & (top.dur < hi)).mean()*100:.0f}%  最冷 {((bot.dur >= lo) & (bot.dur < hi)).mean()*100:.0f}%')
