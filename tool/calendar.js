#!/usr/bin/env node
// 後台〈總覽 › 日曆〉的資料（使用者 2026-12-27：「直接在後台直接新增一個日曆如何? 除了既定的排程也可以放上你計畫的專案計畫」）
// tool/admin_bundle.js 部署時呼叫 build()，寫進 /admin/data/calendar.json；畫面在 Integration 的 boss/index.html、boss/cal.js
// 來源：專案和到期日 research/projects.json、節日祝福有沒有要送 content/greetings.json、策略和試驗 research/strategy.json、實驗 research/growth-plan.json
// 每天固定的發文不放這裡，畫面用 site/admin/timeline.js 算。直接跑會印出來：node tool/calendar.js
'use strict';
const fs = require('fs'), path = require('path');

function build(root, now) {
  root = root || path.join(__dirname, '..');
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { return null; } };
  const P = read('research/projects.json') || {}, G = read('content/greetings.json') || {}, S = read('research/strategy.json'), items = [];
  for (const p of P.projects || []) {
    if (p.status === 'dropped') continue;
    const g = p.greeting && G[p.greeting];
    items.push({ id: p.id, kind: p.status === 'idea' ? 'idea' : 'project', name: p.name, from: p.from, to: p.to, why: p.why, next: p.next || '', steps: p.steps || [], events: p.events || [],
      ...(p.greeting ? { send: { live: !!(g && g.live), until: p.until, end: p.end } } : {}) });
  }
  if (S && S.now) items.push({ id: 'strategy', kind: 'try', name: '策略：' + S.now.name, short: S.now.name, from: S.now.from.slice(0, 10), to: S.now.check, check: S.now.check, what: S.now.line, judge: S.now.judge, href: '/admin/#strategy', src: '策略' });
  (S && S.trials || []).forEach((t, i) => items.push({ id: 'trial-' + (i + 1), kind: 'check', name: t.name, from: t.from, check: t.check, what: t.what, judge: '', href: '/admin/#strategy', src: '策略' }));
  // 12/18 起自動實驗暫停：接在實驗上的計畫到期也不會有結果，標暫停，不能說成過期沒看
  const live = read('data/research/experiments-live.json') || {}, off = live.paused && live.paused.since, exp = (read('research/experiments.json') || {}).items || [];
  for (const x of (read('research/growth-plan.json') || {}).items || []) {
    if (x.status !== 'measuring' || !x.check_on) continue;
    const e = exp.find(y => y.plan === x.id && y.status === 'running');
    items.push({ id: x.id, kind: 'check', name: x.title, from: x.started, check: x.check_on, what: x.why, judge: [x.metric, x.target].filter(Boolean).join('，目標：'), href: '/admin/#researcher', src: '研究員', ...(off && e ? { paused: off } : {}) });
  }
  (P.dates || []).forEach((d, i) => items.push({ id: 'date-' + (i + 1), kind: 'date', name: d.name, from: d.date, what: d.s }));
  return { built_at: new Date(now || Date.now()).toISOString(), items, titles: require('./clip_titles').build(root, now) };  // titles：時間表上每支短片的標題
}

if (require.main === module) build().items.forEach(x => console.log([x.kind, x.from + (x.to ? '–' + x.to : ''), x.check ? '看成績 ' + x.check : '', x.name, x.paused ? '暫停' : '', x.send ? (x.send.live ? '會送' : '不送') : ''].join('｜')));
module.exports = { build };
