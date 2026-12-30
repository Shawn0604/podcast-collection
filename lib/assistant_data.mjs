// AI 助理（後台的招財貓、Telegram）另外要的資料：接下來幾點發什麼、額度、今天的日報、勵志重點、墨爾本天氣
// 2026-12-24 看了使用者在 Telegram 真的問過的：「下一次發影片是啥時」「Claude 額度滿了會影響收信嗎」「4 點那個額度重置了嗎」「墨爾本明天天氣」，以前都答不出來或答錯
import timeline from '../site/admin/timeline.js';
import rules from '../site/admin/rules.js';

const MEL = 'Australia/Melbourne', { tzAt, TPE } = rules;
const dayIn = (z, t) => new Intl.DateTimeFormat('sv-SE', { timeZone: z }).format(new Date(t));
const hm = (z, t) => new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8));
export const both = t => md(dayIn(MEL, t)) + ' ' + hm(MEL, t) + '（台北 ' + hm(TPE, t) + '）';
const left = ms => { const m = Math.round(ms / 60e3); return m < 60 ? m + ' 分鐘後' : Math.floor(m / 60) + ' 小時' + (m % 60 ? ' ' + m % 60 + ' 分' : '') + '後'; };

// 時間表：和後台〈發文時間表〉、〈總覽〉同一份（site/admin/timeline.js），墨爾本的今天和明天
const ST = { ok: '已發', going: '發送中', wait: '還沒到時間', part: '有平台沒發出去', miss: '沒發出去', skip: '沒排到' };
export function planView(o, reach, m, now = Date.now()) {
  if (!o || !o.today) return { error: '讀不到發文紀錄' };
  const today = dayIn(MEL, now);
  const list = [today, timeline.dayShift(today, 1)].flatMap(day => {
    const out = timeline.dayTimeline(day, o, reach || { posts: [] }, now, MEL).filter(it => !(it.st === 'none' && it.S.kind === 'mail'))
      .map(it => ({ t: it.t, account: timeline.acctOf(it.id, it.d), what: it.S.kind === 'clip' ? '短片' : timeline.slotName(it.id, it.d), kind: it.S.kind === 'clip' || it.S.kind === 'video' ? '影片' : it.S.kind === 'mail' ? '寄信' : timeline.acctOf(it.id, it.d) === '早晨日報' ? '影片' : '圖文', about: it.id === 'supply' && m && m.films ? (m.films.now.find(x => x.day === it.d) || m.films.next.find(x => x.at && dayIn(TPE, Date.parse(x.at)) === it.d) || {}).head || '還沒有做好的動畫' : timeline.subOf(it.S, it.d) || '', to: it.pfs.length ? it.pfs.map(p => p.label).join('、') : undefined, state: ST[it.st] || it.st,
        failed: it.st === 'part' || it.st === 'miss' ? it.pfs.filter(p => p.st !== 'ok').map(p => p.label).join('、') : undefined }));
    const slot = tzAt(day, 7, 0, TPE), p = m && [].concat(m.posts || [], m.scheduled || []).find(x => Math.abs(Date.parse(x.at) - slot) < 3 * 3600e3);
    if (p) out.push({ t: slot, account: '早晨日報', what: '文章（放在網站）', kind: '文章', about: p.head, state: (m.posts || []).includes(p) ? '已上線' : now > slot ? '等網站更新' : '還沒到時間' });
    return out;
  }).sort((a, b) => a.t - b.t);
  const show = x => x && { ...x, t: undefined, at: both(x.t), in: x.t > now ? left(x.t - now) : undefined }, next = f => show(list.find(x => x.t > now && f(x)));
  return { now: both(now), next: next(() => true), nextVideo: next(x => x.kind === '影片'), notSent: list.filter(x => x.failed).map(show), schedule: list.map(show) };
}

// 額度：現在用多少（lib/quota_live.mjs）＋每一種的說明（tool/quota.js 部署時寫進 bot.json）
const OLD = 12 * 3600e3;  // Claude 的用量是人工讀的，超過半天就要講明是舊的（12/24 把 12/19 的 3% 當成現在，實際 60%）
export function quotaView(q, live, now = Date.now()) {
  const L = (live && live.items) || {}, next = h => { let t = tzAt(dayIn(TPE, now), h, 0, TPE); if (t <= now) t += 86400e3; return both(t) + '，' + left(t - now); };
  return { note: '用多少是剛查的；沒有數字的代表那家不讓人查', aiVoiceResetNext: next(16), assistantResetNext: next(0),
    claudeFull: 'Claude 額度滿了：每天 ' + [8, 14].map(h => { const t = tzAt(dayIn(TPE, now), h, 0, TPE); return hm(MEL, t) + '（台北 ' + hm(TPE, t) + '）'; }).join('、') + ' 的寫稿排程會停，當天就沒有新的日報和影片可以寄、可以發，訂閱者會收不到當天的內容（12/09 發生過）；已經寫好、排好的照常寄和發；交給 Claude 的工作也要等恢復。助手（Gemini）不受影響',
    items: ((q && q.items) || []).map(i => { const x = i.static || L[i.live] || null;
      return { name: i.name, used: x && !x.err && x.used != null ? x.used + (x.limit ? ' / ' + x.limit : '') + ' ' + (x.unit || '') : undefined, readAt: i.static ? both(Date.parse(x.at)) + (now - Date.parse(x.at) > OLD ? '，這是舊數字，現在實際用多少不知道，要到 Claude 的設定裡看，不要說它充裕' : '') : undefined, reset: i.reset, limit: i.limit, whenHigh: i.over, whenFull: i.backup }; }) };
}

export const issueView = (j, now = Date.now()) => j && j.date ? { date: md(j.date), note: j.date === dayIn(MEL, now) ? '這是今天這期' : '最新一期是 ' + md(j.date) + ' 的，今天 ' + md(dayIn(MEL, now)) + ' 這期還沒出；回答時日期寫 ' + md(j.date) + '，不要寫成今天', subject: j.subject, headline: j.headline, takeaways: j.takeaways, link: 'https://fiveminute.today/' } : { error: '讀不到今天的日報' };

// 勵志：有主題就找相關的，沒有就照日期挑（只給影片實際講的重點）
export function motivationView(j, topic, now = Date.now()) {
  const all = ((j && j.items) || []).filter(x => (x.p || []).length); if (!all.length) return { error: '讀不到勵志重點' };
  const q = String(topic || '').trim().slice(0, 20), grams = q.length < 2 ? [q] : [...Array(q.length - 1)].map((_, i) => q.slice(i, i + 2));
  const score = x => (x.c.includes(q) ? 3 : 0) + (x.t.includes(q) ? 4 : 0) + grams.filter(g => (x.t + x.c + x.p.join('')).includes(g)).length;
  const n = Math.floor(now / 86400e3), hit = q ? all.map((x, i) => [score(x), (i + n * 7) % all.length, x]).filter(a => a[0]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(a => a[2]) : [];
  const pick = hit.length ? hit.slice(0, 3) : [all[(n * 37) % all.length]];
  return { found: q ? hit.length : undefined, note: q && !hit.length ? '沒有和「' + q + '」有關的，這是另外挑的' : undefined, videos: pick.map(x => ({ title: x.t, category: x.c, points: x.p })) };
}

// 天氣：Open-Meteo（免費、不用金鑰），只查墨爾本市中心，不送任何個人資料
const WX = c => c === 0 ? '晴' : c <= 2 ? '晴時多雲' : c === 3 ? '陰' : c <= 48 ? '有霧' : c <= 57 ? '毛毛雨' : c <= 67 ? '雨' : c <= 77 ? '雪' : c <= 82 ? '陣雨' : '雷雨';
export function weatherView(j) {
  const d = j && j.daily; if (!d) return { error: '讀不到天氣' };
  return { place: '墨爾本', now: j.current && { temp: j.current.temperature_2m, sky: WX(j.current.weather_code) },
    days: d.time.map((t, i) => ({ date: md(t), which: ['今天', '明天', '後天'][i], sky: WX(d.weather_code[i]), high: d.temperature_2m_max[i], low: d.temperature_2m_min[i], rainChance: d.precipitation_probability_max[i] + '%', windKmh: d.wind_speed_10m_max[i], uv: d.uv_index_max[i] })) };
}
export const weather = async () => weatherView(await fetch('https://api.open-meteo.com/v1/forecast?latitude=-37.81&longitude=144.96&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,uv_index_max&current=temperature_2m,weather_code&timezone=Australia%2FMelbourne&forecast_days=3', { cf: { cacheTtl: 900, cacheEverything: true } }).then(r => r.ok ? r.json() : null));
