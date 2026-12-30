# -*- coding: utf-8 -*-
# 供應鏈動畫的聲音（tool/film.js 用）：底音和音效都是程式合成的，沒有版權問題；旁白的時候自動變小聲
#   node tool/film.js times 影片ID > film_out/times.json；python tool/film_audio.py   → film_out/mix.wav
# 音效由每支的 film.js 的 sfx(at) 給，一行一個：[種類, 秒, 大小, 左右(-1–1), 參數]
#   thud 放下東西｜note 音階，參數＝第幾個音（0 起，越大越高）｜tick 清脆一下，參數＝第幾個｜chord 一個和弦，參數＝頻率清單｜
#   rumble 卡車、機器的低音，參數＝秒數｜swish 移動、滑過，參數＝秒數｜dust 灰塵，參數＝秒數
import io, json, os, subprocess
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
OUT = os.environ.get('FILM_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'film_out')
J = lambda f: json.load(io.open(os.path.join(OUT, f), encoding='utf-8'))
R = 48000; T = J('times.json'); V = J('voice.json'); S = T['ST']; D = T['DUR']; N = int(D * R); rng = np.random.default_rng(7)
fx = np.zeros((N, 2)); pad = np.zeros((N, 2)); vo = np.zeros(N)
def lp(x, f, k='low'): return sosfilt(butter(2, np.array(f) / (R / 2), k, output='sos'), x)
def add(x, t, g=1, p=0):
    i = max(0, int(t * R)); x = x[:max(0, N - i)]; fx[i:i + len(x), 0] += x * g * np.cos((p + 1) * np.pi / 4); fx[i:i + len(x), 1] += x * g * np.sin((p + 1) * np.pi / 4)
def tone(f, d, dec, h=(1, .25, .08)):
    t = np.arange(int(d * R)) / R; return sum(a * np.sin(2 * np.pi * f * (n + 1) * t) * np.exp(-t * dec * (1 + n * .8)) for n, a in enumerate(h)) * np.minimum(1, t / .004)
def noise(d, lo, hi, a, r):
    n = int(d * R); t = np.arange(n) / R; return lp(rng.standard_normal(n), [lo, hi], 'band') * np.clip(t / a, 0, 1) * np.clip((d - t) / r, 0, 1)
P = [0, 2, 4, 7, 9]
KIND = {
    'thud': lambda t, g, p, a: add(tone(74, .4, 11, (1, .4, .2)), t, g * .45, p),
    'note': lambda t, g, p, a: add(tone(220 * 2 ** ((P[int(a) % 5] + 12 * (int(a) // 5)) / 12), .9, 6), t, g * .12, p),
    'tick': lambda t, g, p, a: add(tone(660 + 22 * a, .5, 9), t, g * .05, p),
    'chord': lambda t, g, p, a: add(sum(tone(f, 3.4, 1.25) for f in a), t, g * .09, p),
    'rumble': lambda t, g, p, a: add(noise(a, 45, 180, a * .4, a * .45), t, g * .8, p),
    'swish': lambda t, g, p, a: add(noise(a, 350, 1500, a * .4, a * .5), t, g * .08, p),
    'dust': lambda t, g, p, a: [add(tone(2300 + rng.uniform(0, 1700), .12, 45, (1,)), t + rng.uniform(0, a), g * .018, rng.uniform(-.8, .8)) for _ in range(int(a * 9))],
}
for e in T['sfx']:
    k, t, g, p, a = (list(e) + [1, 0, 0][len(e) - 2:])[:5]; KIND[k](t, g, p, a)
# 底：很小聲的和弦，每兩段換一次
t = np.arange(N) / R; CH = [(110, 164.8, 220), (98, 146.8, 246.9), (82.4, 123.5, 196), (110, 164.8, 277.2)]; cut = [0] + S[2::2] + [D]
for n, (a, b) in enumerate(zip(cut, cut[1:])):
    env = np.clip((t - a + 1.2) / 2.4, 0, 1) * np.clip((b + 1.2 - t) / 2.4, 0, 1)
    for k, f in enumerate(CH[n % 4]):
        for d, c in ((-.25, 0), (.25, 1)): pad[:, c] += env * np.sin(2 * np.pi * (f + d) * t + k) * (.5 / (k + 1)) * (1 + .25 * np.sin(2 * np.pi * .11 * t + k))
pad *= np.clip(t / 1.5, 0, 1)[:, None] * np.clip((D - t) / 2, 0, 1)[:, None]
for s, v in zip(S, V):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', os.path.join(OUT, v['mp3']), '-af', 'highpass=f=75,equalizer=f=180:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1:g=1.5,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120', '-ar', str(R), '-ac', '1', '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout
    x = np.frombuffer(raw, np.float32); j = int(s * R); x = x[:N - j]; vo[j:j + len(x)] += x
rms = lambda x: np.sqrt((x[np.abs(x) > 1e-3] ** 2).mean())
vo *= .12 / rms(vo); e = lp(np.abs(vo), 4); duck = 1 - .5 * np.clip(e / .05, 0, 1)
pad *= .02 / np.sqrt((pad ** 2).mean()); fx = np.tanh(fx / max(np.abs(fx).max(), 1e-6) * 4) * .15
m = np.tanh((vo[:, None] + pad * duck[:, None] + fx * duck[:, None]) * 1.1) / 1.1
wavfile.write(os.path.join(OUT, 'mix.wav'), R, (np.clip(m, -1, 1) * 32767).astype(np.int16)); print('聲音好了，%.1f 秒' % D)
