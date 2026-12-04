# -*- coding: utf-8 -*-
import io, sys, re
import pandas as pd, numpy as np
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
rows = [l.rstrip('\n').split('\t') for l in io.open(sys.argv[1], encoding='utf-8') if not l.startswith('#')]
df = pd.DataFrame(rows[1:], columns=rows[0])
df['views'] = df.views.astype(int); df['ratio'] = df.ratio.astype(float); df['dur'] = pd.to_numeric(df.dur, errors='coerce')
df = df[~df.note.isin(['sponsored', 'promo'])]
peers = df[df.ch != '我們']
C = peers.caption
F = {
 'taiwan_stake': C.str.contains(r'台灣|台股|台積電|台廠|臺灣|台資|台達電|台北|勞保|台美|新台幣|研華|聯發科'),
 'wallet_life': C.str.contains(r'退休|勞保|遺產|繼承|存不到錢|何時該買|該賣|停損|加碼|月費|房貸|租房|股息|配息|自救|閉眼買|多抱|進場'),
 'market_move': C.str.contains(r'^(台股|黃金|美股|費半|輝達)'),
 'number_first10': C.str[:10].str.contains(r'\d|[一二三四五六七八九十百千萬億兆]成'),
 'date_source_open': C.str.contains(r'^(\d+ ?月|二〇|路透|\d{4}/|再過幾個小時|哈塞特|在 DealBook|今天這一集)'),
 'china_rival': C.str.contains(r'中國|北京|騰訊|DUV|英特爾|南韓|三星'),
 'question': C.str.contains(r'[？?]'),
 'politics': C.str.contains(r'沈伯洋|鄭麗文|賴清德|藍綠|選舉|蔣萬安|政策控'),
 'abstract_world': ~C.str.contains(r'台灣|台股|台積電|台廠|臺灣|台資|台達電|台北|勞保|台美|新台幣|研華|聯發科|中國|美國|川普|黃仁勳|輝達|錢|股|元|億|萬'),
}
peers = peers.assign(**{k: v.astype(int) for k, v in F.items()})
peers['dur_b'] = pd.cut(peers.dur, [0, 20, 45, 80, 130, 99999], labels=['<20s', '20-45s', '45-80s', '80-130s', '>130s'])
t = peers[peers.group == 'top']; b = peers[peers.group == 'bottom']; m = peers[peers.group == 'mid']
print('peers non-sponsored: top', len(t), 'mid', len(m), 'bottom', len(b))
print('feature            top%   mid%   bottom%')
for k in F:
    print(f'{k:18s} {t[k].mean()*100:5.0f}  {m[k].mean()*100:5.0f}  {b[k].mean()*100:5.0f}')
print()
print('duration bucket share (top / mid / bottom)')
for lab in ['<20s', '20-45s', '45-80s', '80-130s', '>130s']:
    print(f'{lab:8s} {np.mean(t.dur_b == lab)*100:5.0f} {np.mean(m.dur_b == lab)*100:5.0f} {np.mean(b.dur_b == lab)*100:5.0f}')
print('median dur top', t.dur.median(), 'mid', m.dur.median(), 'bottom', b.dur.median())
print()
# per channel: median dur top vs bottom
for ch, g in peers.groupby('ch'):
    print(ch, 'top dur', g[g.group == 'top'].dur.median(), 'bottom dur', g[g.group == 'bottom'].dur.median())
