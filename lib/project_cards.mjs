// 日曆專案的 Telegram 卡片（使用者 2026-12-28：「我需要助理真的告訴我他的提案」「但這樣我每次都要打開 claude」）
// 卡片由 .github/workflows/project.yml（tool/project_run.js）送，按鈕由 functions/telegram/webhook.js 收，兩邊共用這裡。測試：tool/test_project.mjs
// 按鈕：pj:<動作>:<專案 id>[:<第幾張>]，動作和 tool/project_action.js 的 ACTIONS 同一套；edit＝要改，等他直接回覆那張卡片
export const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
const span = p => p.from === p.to ? md(p.from) : md(p.from) + '–' + md(p.to);
const btn = (text, a, id, n) => ({ text, callback_data: 'pj:' + a + ':' + id + (n ? ':' + n : '') });
const PRESSED = { ok: '✅ 已按可以做', no: '已按不做', pick: '✅ 選了第 ', redo: '🔄 已按重找', go: '✅ 已按可以送', edit: '✏️ 等你回覆要改什麼', did: '✅ 已按做好了' };

export function parse(data) {
  const m = String(data || '').match(/^pj:(ok|no|pick|redo|go|edit|did):([a-z0-9-]{1,40})(?::([1-9]))?$/);
  return m && (m[1] === 'pick') === !!m[3] ? { action: m[1], id: m[2], n: m[3] ? Number(m[3]) : 0 } : null;
}
export const pressed = b => PRESSED[b.action] + (b.action === 'pick' ? b.n + ' 張' : '');
// 被回覆的那則訊息是不是「要改」的卡片：看按鈕
export function fromMarkup(markup) {
  for (const row of (markup && markup.inline_keyboard) || []) for (const b of row) { const p = parse(b.callback_data); if (p && (p.action === 'go' || p.action === 'edit')) return p.id; }
  return null;
}
const head = (again, t) => (again ? '⏰ <b>還在等你：' : '📅 <b>') + esc(t) + '</b>';

// 提案：為什麼做、怎麼做、要他做什麼
export function idea(p, again) {
  const mine = p.steps.filter(s => s.you).map(s => s.t);
  return { text: [head(again, '提案：' + p.name) + '　' + span(p), esc(p.why), '', p.steps.map(s => '• ' + md(s.date) + '　' + esc(s.t)).join('\n'), '',
    '<i>' + (mine.length ? '你只要做 ' + mine.length + ' 件：' + esc(mine.join('、')) + '，其他我會自己做' : '你不用做事，做完會告訴你') + '</i>'].join('\n'),
  buttons: { inline_keyboard: [[btn('可以做', 'ok', p.id), btn('不做', 'no', p.id)]] } };
}
// 輪到他的那一步
export function ask(p, s, again) {
  const a = s.ask || {};
  if (a.kind === 'pick') return { imgs: a.imgs.map(x => x.img), text: [head(again, p.name + '：' + s.t), esc(s.s || ''), '<i>都不喜歡就按重找</i>'].filter(Boolean).join('\n'),
    buttons: { inline_keyboard: [a.imgs.map((x, i) => btn('第 ' + (i + 1) + ' 張', 'pick', p.id, i + 1)), [btn('重找', 'redo', p.id)]] } };
  if (a.kind === 'send') return { imgs: [a.img], text: [head(again, p.name + '做好了，可以送嗎'), '測試信在你的信箱', '按了可以送，才會在' + ' ' + md(a.greeting) + ' ' + '每個人當地 0 點送出，沒按就不會送'].join('\n'),
    buttons: { inline_keyboard: [[btn('可以送', 'go', p.id), btn('要改', 'edit', p.id)]] } };
  return { text: [head(again, p.name + '：' + s.t), esc(s.s || '')].filter(Boolean).join('\n'), buttons: { inline_keyboard: [[btn('做好了', 'did', p.id)]] } };
}
// 結果：fact＝{ mail, line, posts: [{ platform, views }] }（人數只在私訊裡，不寫進 repo）；next＝看了這個結果才做的專案
export function result(p, fact, next) {
  const L = ['📅 <b>' + esc(p.name) + '送完了</b>'], who = [fact.mail ? '信 ' + fact.mail + ' 封' : '', fact.line ? 'LINE ' + fact.line + ' 則' : ''].filter(Boolean).join('、');
  L.push(who ? '寄到 ' + who : '⚠️ 沒有寄送紀錄，可能沒送出去');
  for (const x of fact.posts) L.push((x.platform === 'facebook' ? 'FB' : 'Threads') + '：' + (x.views == null ? '還沒有觀看數字' : Number(x.views).toLocaleString('en-US') + ' 次觀看'));
  if (!next) return { text: L.join('\n') };
  const idea = next.status === 'idea', to = next.steps.find(s => !s.done && !s.after);
  L.push('', esc(next.name) + (idea ? '要照做嗎' : '會照做，' + (to ? md(to.date) + ' ' + esc(to.t) : '') + '，看了結果不想做就按下面'));
  return { text: L.join('\n'), buttons: { inline_keyboard: [idea ? [btn('可以做', 'ok', next.id), btn('不做', 'no', next.id)] : [btn('不做' + next.name, 'no', next.id)]] } };
}
