// 三格共用的搜尋（2026-12-25，使用者：「三格都能搜影片、文章、讀者和頁面」）：頂條的搜尋鈕、Ctrl K（Mac 是 ⌘ K）、/ 都打開同一個視窗
// 全部在這台裝置上比對，打的字不送出去；讀者名單只放在記憶體，不存起來、不進網址
// 文章、名詞、勵志、英文、自己寫的話用〈總覽〉那份資料（learn.json）和算法（boss/learn.js 的 find），不另外寫一套
// 畫面要另外處理的（打開影片側欄、讀者側欄、勵志那一支）：頂條 mount 的 onOpen(種類, 編號)；跨頁時先放 sessionStorage，到了那頁用 FMFind.take() 拿。測試：node tool/test_admin_find.js
(function (root) {
  'use strict';
  // 每一頁：平台、id、名字、別的叫法。名字要和 index.html 的 PAGE_NAME 一樣（test_admin_find.js 會比對，新增頁面沒加進來會擋）
  const PAGES = [
    ['all', '', '首頁', '待辦 目標 總覽'], ['all', 'go', '今日重點', '新概念 寫一句 筆記 不得不知道'], ['all', 'today', '日曆', '今日排程 時間表 幾點 重跑 專案 計畫 提案 看成績'],
    ['job', 'job', '進度', '求職進度 投履歷 應徵 seek linkedin'], ['job', 'job/wait', '等回覆', '求職進度 追蹤信 放掉 面試'], ['job', 'job/all', '投遞紀錄', '求職進度 公司 職位 應徵'],
    ['en', 'en', '今天這支', '英文聽力 english 單字'], ['en', 'en/rv', '複習', '英文聽力 句子'], ['en', 'en/more', '更多可以聽的', '英文聽力 長對談 喜歡過的'],
    ['mo', 'mo', '全部', '勵志影片 重點'], ['mo', 'mo/know', '認知', '勵志影片'], ['mo', 'mo/self', '自律', '勵志影片'], ['mo', 'mo/money', '財富', '勵志影片'], ['mo', 'mo/people', '人物', '勵志影片'],
    ['fx', 'fx', '澳幣', '匯率 換匯 換錢 台幣 aud twd 國泰 中信'],
    ['five', 'home', '首頁', '待辦 目標'], ['five', 'schedule', '發文時間表', '排程 幾點 日曆 社群'], ['five', 'videos', '影片', '短影音 觀看 成績 reels shorts'], ['five', 'subs', '訂閱者', '讀者 名單 email line'],
    ['five', 'growth', '訂閱人數', '成長 走勢 來源'], ['five', 'reach', '成果', '觀看 曝光 追蹤 facebook instagram youtube threads'], ['five', 'audience', '受眾', '年齡 性別 地區 觀眾'], ['five', 'quality', '影片品質', '檢查 分數'],
    ['five', 'researcher', '研究員', '研究 等你決定 提案 爆款 流量 論文'], ['five', 'topics', '選題', '題目 主題'], ['five', 'feedback', '讀者意見', '回饋 評分 留言'], ['five', 'menu', '主題熱度', '勾選 主題'],
    ['five', 'flow', '出片流程', '運作流程 步驟'], ['five', 'strategy', '策略', '方向 目前 以前 選題 世界 台灣 試驗'], ['five', 'today', '今天的流程', '運作流程 進度'], ['five', 'log', '每日紀錄', '紀錄 寄送'], ['five', 'how', '整個專案', '運作方式 說明'], ['five', 'assist', '助理', '值班 自動修復'],
    ['five', 'team', '管理者', '人員 權限 帳號 設定'], ['five', 'quota', '額度', '用量 gemini claude 設定'],
    ['morning', 'mhome', '首頁', '待辦'], ['morning', 'mqueue', '排程', '待上線 幾點'], ['morning', 'mposts', '文章', '上線 全文'], ['morning', 'mguide', '製作方式', '規範 寫法 配圖 尺寸 facebook youtube 流程'], ['morning', 'msrc', '追蹤頻道', '來源 youtube 頻道'], ['morning', 'mset', '設定', '篇數 字數']];
  const PFN = { all: '總覽', five: '早上五分鐘', morning: '早晨日報', job: '求職', en: '聽力', mo: '勵志', fx: '匯率' }, MINE = p => p === 'five' || p === 'morning', PFS = { facebook: 'FB', instagram: 'IG', youtube: 'YouTube', threads: 'Threads', 'telegram-zh': 'Telegram', 'telegram-en': 'Telegram' };
  const CHN = { email: 'Email', line: 'LINE', both: 'Email、LINE' }, STN = { active: '訂閱中', unsubscribed: '已取消', pending: '待確認' };
  const pageUrl = p => (MINE(p[0]) ? '/admin/#' : '/admin/boss/#') + p[1];
  const words = q => String(q || '').toLowerCase().replace(/臺/g, '台').split(/\s+/).filter(Boolean), low = s => String(s == null ? '' : s).toLowerCase().replace(/臺/g, '台');
  const day = d => /^\d{4}-\d\d-\d\d/.test(d || '') ? Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) : '';
  // 同一個標題貼到各平台的幾則算一支（和 index.html 的 videosOf 同一個分法，標題就是編號）
  function videos(posts) {
    const m = new Map();
    (posts || []).filter(x => x.type === 'video').forEach(x => {
      const k = String(x.title || '').trim(); if (!k) return;
      const v = m.get(k) || { t: k, d: x.date, by: {} }; m.set(k, v);
      if (x.date < v.d) v.d = x.date; v.by[x.platform] = Math.max(v.by[x.platform] || 0, x.views || 0);
    });
    return [...m.values()].map(v => ({ t: v.t, d: v.d, n: Object.values(v.by).reduce((a, b) => a + b, 0), pf: [...new Set(Object.keys(PFS).filter(p => p in v.by).map(p => PFS[p]))] }));
  }
  // D：{ owner, reach, morning, subs, learn, mo, S, en }，還沒讀到的就沒有。回傳 [{ g, note, l:[{ t, s, b, u, open }] }]
  function search(q, D, F) {
    const W = words(q); if (!W.length) return [];
    const hit = (t, more) => { const T = low(t), B = low(more); return W.every(w => T.includes(w) || B.includes(w)) ? (W.every(w => T.includes(w)) ? 2 : 1) : 0; };
    const by = (a, b) => b.r - a.r || (a.d < b.d ? 1 : a.d > b.d ? -1 : 0), G = [], put = (g, l, note) => { if (l.length) G.push({ g, l: l.sort(by), note: note || '' }); };
    put('頁面', PAGES.filter(p => D.owner || MINE(p[0])).map(p => ({ t: p[2], s: PFN[p[0]], u: pageUrl(p), d: '', r: hit(p[2], p[3] + ' ' + PFN[p[0]]) })).filter(x => x.r));
    put('影片', videos(D.reach && D.reach.posts).map(v => ({ t: v.t, s: [day(v.d), v.n.toLocaleString('en-US') + ' 次', v.pf.join('、')].join('・'), u: '/admin/#videos', open: ['video', v.t], d: v.d, r: hit(v.t, v.d + ' ' + day(v.d)) })).filter(x => x.r), '最近 30 天');
    const L = F && D.learn ? F.find(q, D.learn, D.owner ? D.mo : [], D.owner ? D.S : {}, D.owner ? D.en : []) : [], of = g => (L.find(x => x.g === g) || { l: [] }).l;
    const row = (x, s) => ({ t: x.t, s, b: x.b[0] || '', u: !x.u ? '/admin/boss/#go' : x.u[0] === '#' ? '/admin/boss/' + x.u : x.u, open: x.mo ? ['mo', x.mo] : null, d: x.d, r: x.r + 1 });
    const art = of('日報').map(x => row(x, '早上五分鐘・' + day(x.d))).concat(of('早晨日報').map(x => row(x, '早晨日報・' + day(x.d)))), have = {}; art.forEach(x => { have[x.u] = 1; });
    const M = D.morning || {};
    (M.posts || []).concat(M.scheduled || []).forEach(x => { const u = '/supply/' + x.slot + '/', r = hit(x.head, [x.lead, x.channel, x.slot, day(x.slot)].join(' ')); if (!r || have[u]) return; have[u] = 1;
      art.push({ t: x.head, s: ['早晨日報', day(x.slot), x.live ? '' : '還沒上線'].filter(Boolean).join('・'), u: x.live ? u : '/admin/#mqueue', d: x.slot, r }); });
    // 早晨日報的動畫（2026-12-30）：發過的打開貼文，還沒發的到〈排程〉
    const fl = M.films || {}; put('動畫', (fl.now || []).concat(fl.next || []).map(x => ({ t: x.head, s: ['早晨日報', x.day ? day(x.day) : '', { posted: '已發出', set: '已排好', off: '不發', ready: '做好了', making: '還在做' }[x.state]].filter(Boolean).join('・'), u: x.state === 'posted' && x.post ? 'https://www.facebook.com/' + x.post : '/admin/#mqueue', d: x.day || x.slot || '', r: hit(x.head, [x.text, x.article].join(' ')) })).filter(x => x.r));
    put('文章', art);
    put('讀者', (D.subs || []).map(s => ({ t: s.email || s.lineName || 'LINE 讀者', s: [s.email ? s.lineName : '', STN[s.status] || s.status, CHN[s.channel], s.created ? day(s.created) + ' 加入' : ''].filter(Boolean).join('・'), u: '/admin/#subs', open: ['sub', s.id], d: s.created || '', r: hit(s.email + ' ' + (s.lineName || ''), '') })).filter(x => x.r));
    put('名詞和主題', of('名詞和主題').map(x => row(x, '')));
    if (D.owner) { put('勵志', of('勵志').map(x => row(x, '勵志影片'))); put('英文', of('英文').map(x => row(x, x.d ? '英文聽力・' + day(x.d) : '英文聽力'))); put('你寫的', of('你寫的').map(x => row(x, day(x.d)))); }
    return G;
  }
  // 最近 30 期日報最常提到的詞
  function hot(L) {
    if (!L || !L.news) return [];
    const T = L.news.slice(0, 30).map(x => [x.h].concat(x.t).join(' ')), W = {}, n = w => T.filter(t => t.includes(w)).length;
    (L.terms || []).concat(L.topics || []).forEach(c => (c.m || []).forEach(w => { W[w] = n(w); })); ['台積電', '輝達', '升息', '油價', '房貸', 'AI', '台股'].forEach(w => { W[w] = n(w); });
    return Object.entries(W).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  }
  if (typeof module !== 'undefined') { module.exports = { PAGES, videos, search, hot }; return; }

  const BAR = root.FMBar, LS = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), SITE = LOCAL ? 'https://fiveminute.today' : '';
  const SRC = { reach: '影片', learn: '文章', morning: '早晨日報的文章', subs: '讀者', mo: '勵志影片', en: '英文' }, FRESH = 5 * 60e3;
  const D = {}, AT = {}, ST = {};  // 資料、什麼時候讀的、load｜bad
  let box, inp, out, Q = '', MORE = {}, CUR = 0, IME = false;
  const json = u => fetch(u, { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => { if (j && j.ok === false) throw new Error(j.msg); return j; });
  const api = k => Promise.resolve(BAR.opt().get ? BAR.opt().get(k) : null).then(d => d || json('/admin/api/' + k));
  // 〈總覽〉的算法：在另外兩格要另外載入；加上日期，瀏覽器才不會一直用舊檔
  const algo = () => root.FMLearn ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/admin/boss/learn.js?v=' + new Date().toISOString().slice(0, 10); s.onload = ok; s.onerror = no; document.head.append(s); });
  const LOAD = { reach: () => api('reach'), morning: () => api('morning'), subs: () => api('subscribers').then(j => j.subscribers || []),
    learn: () => algo().then(() => json(LOCAL ? '/admin/boss/learn.json' : 'https://raw.githubusercontent.com/Shawn0604/Integration/data/learn.json')).then(j => { if (!j.news) throw new Error('learn'); return j; }),
    mo: () => json('/admin/boss/motivation.json').then(j => (j.items || []).filter(x => x.p && x.p.length)), en: () => api('english').then(j => j.picks || []) };
  function load(force) {
    D.owner = BAR.owner();
    D.S = { note: (LS('boss_state') || {}).note || {} };
    if (!D.learn && root.FMLearn) { const c = LS('boss_learn'); if (c && c.news) D.learn = c; }
    Object.keys(LOAD).forEach(k => {
      if (!D.owner && (k === 'mo' || k === 'en')) return;
      if (ST[k] === 'load' || (!force && AT[k] && Date.now() - AT[k] < FRESH)) return;
      ST[k] = 'load';
      LOAD[k]().then(d => { D[k] = d; AT[k] = Date.now(); ST[k] = ''; }).catch(() => { ST[k] = 'bad'; }).finally(() => { if (box.open) draw(true); });
    });
  }
  const mark = (t, W) => { let o = '', i = 0; t = String(t || ''); const l = low(t); while (i < t.length) { const w = W.filter(x => l.startsWith(x, i)).sort((a, b) => b.length - a.length)[0]; if (w) { o += '<mark>' + esc(t.slice(i, i + w.length)) + '</mark>'; i += w.length; } else o += esc(t[i++]); } return o; };
  function draw(keep) {
    const W = words(Q), was = keep && CUR ? (rows()[CUR] || {}).id : '';  // 還沒動過選取就留在第一筆；動過了，資料讀完重畫也停在同一筆
    let h = '';
    const line = (x, g, i) => '<a class="fs-r" role="option" aria-selected="false" id="fs-' + g + '-' + i + '" tabindex="-1" href="' + esc(/^https?:/.test(x.u) ? x.u : x.u.startsWith('/admin/') ? x.u : SITE + x.u) + '"' + (x.u.startsWith('/admin/') ? '' : ' target="_blank" rel="noopener"') + (x.open ? ' data-k="' + x.open[0] + '" data-id="' + esc(x.open[1]) + '"' : '') + '><b>' + mark(x.t, W) + '</b>' + (x.b ? '<span>' + mark(x.b, W) + '</span>' : '') + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</a>';
    const wait = Object.keys(SRC).filter(k => ST[k] === 'load' && !D[k]).map(k => SRC[k]), bad = Object.keys(SRC).filter(k => ST[k] === 'bad' && !D[k]).map(k => SRC[k]);
    if (!W.length) {
      const hw = hot(D.learn), pf = BAR.now();
      if (hw.length) h += '<div class="fs-g"><h3>最近日報常提到</h3><div class="fs-c">' + hw.map(w => '<button type="button" data-w="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div></div>';
      h += '<div class="fs-g"><h3>' + PFN[pf] + '的頁面</h3><div role="listbox" id="fsl" aria-label="頁面">' + PAGES.filter(p => p[0] === pf).map((p, i) => line({ t: p[2], u: pageUrl(p) }, 'p', i)).join('') + '</div></div>';
    } else {
      const G = search(Q, D, root.FMLearn);
      h += '<div role="listbox" id="fsl" aria-label="搜尋結果">' + G.map((x, gi) => { const n = MORE[x.g] ? 40 : 4, c = Math.min(40, x.l.length);
        return '<div class="fs-g" role="group" aria-label="' + x.g + '"><h3>' + x.g + '<em>' + x.l.length + ' 筆' + (x.note ? '・' + x.note : '') + '</em></h3>' + x.l.slice(0, n).map((y, i) => line(y, gi + x.g, i)).join('') + (c > n ? '<button type="button" class="fs-m" data-m="' + x.g + '">再看 ' + (c - n) + ' 筆</button>' : '') + '</div>'; }).join('') + '</div>';
      if (!G.length && !wait.length && !bad.length) h += '<p class="fs-n">找不到「' + esc(Q.trim()) + '」，換短一點的詞試試</p>';
    }
    if (W.length && wait.length) h += '<p class="fs-n fs-w">' + wait.join('、') + '還在讀</p>';
    if (W.length && bad.length) h += '<p class="fs-n">' + bad.join('、') + '讀不到 <button type="button" class="fs-a">再讀一次</button></p>';
    const y = out.scrollTop; out.innerHTML = h; out.scrollTop = keep ? y : 0;
    const i = was ? rows().findIndex(a => a.id === was) : 0; pick(Math.max(0, i), !keep);
  }
  const rows = () => [...out.querySelectorAll('.fs-r')];
  function pick(i, quiet) {
    const R = rows(); if (!R.length) { CUR = 0; inp.removeAttribute('aria-activedescendant'); return; }
    CUR = (i + R.length) % R.length;
    R.forEach((a, n) => { a.classList.toggle('on', n === CUR); a.setAttribute('aria-selected', String(n === CUR)); });
    inp.setAttribute('aria-activedescendant', R[CUR].id); if (!quiet) R[CUR].scrollIntoView({ block: 'nearest' });
  }
  function build() {
    box = document.createElement('dialog'); box.className = 'fs'; box.setAttribute('aria-label', '搜尋');
    box.innerHTML = '<div class="fs-h"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>'
      + '<input type="text" inputmode="search" enterkeyhint="go" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" role="combobox" aria-expanded="true" aria-controls="fsl" aria-autocomplete="list" aria-label="搜尋影片、文章、讀者、頁面" placeholder="影片、文章、讀者、頁面">'
      + '<button type="button" class="fs-x">關閉</button></div><div class="fs-o"></div><div class="fs-f" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd>選</span><span><kbd>Enter</kbd>打開</span><span><kbd>Esc</kbd>關閉</span></div>';
    document.body.append(box); inp = box.querySelector('input'); out = box.querySelector('.fs-o');
    inp.addEventListener('compositionstart', () => { IME = true; }); inp.addEventListener('compositionend', () => { IME = false; });
    inp.oninput = () => { Q = inp.value; MORE = {}; CUR = 0; draw(); };
    box.addEventListener('keydown', e => {
      e.stopPropagation();  // 各頁自己的快速鍵（Esc 關側欄之類）不要一起動
      if (isKey(e)) { e.preventDefault(); return box.close(); }
      if (IME || e.isComposing || e.keyCode === 229) return;  // 注音還在選字：Enter 是選字，不是打開
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pick(CUR + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); const a = rows()[CUR]; if (a) a.click(); }
    });
    out.addEventListener('pointermove', e => { const a = e.target.closest('.fs-r'); if (a && !a.classList.contains('on')) pick(rows().indexOf(a), true); });
    box.addEventListener('click', e => {
      if (e.target === box || e.target.closest('.fs-x')) return box.close();
      const w = e.target.closest('[data-w]'), m = e.target.closest('[data-m]'), a = e.target.closest('.fs-r');
      if (w) { Q = inp.value = w.dataset.w; MORE = {}; CUR = 0; draw(); return inp.focus(); }
      if (m) { MORE[m.dataset.m] = 1; draw(true); return inp.focus(); }
      if (e.target.closest('.fs-a')) { load(true); return draw(true); }
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      box.close();
      document.querySelectorAll('.scrim').forEach(s => s.click());  // 已經開著的側欄先收起來，不要疊兩個
      if (!a.dataset.k) return;
      const o = BAR.opt();
      if (o.onOpen && o.onOpen(a.dataset.k, a.dataset.id)) return e.preventDefault();
      try { sessionStorage.setItem('fm_open', JSON.stringify([a.dataset.k, a.dataset.id])); } catch (x) { /* 無痕視窗：只到那一頁 */ }
    });
    box.addEventListener('close', () => document.documentElement.classList.remove('fs-on'));
  }
  const isKey = e => (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'k';
  function open(q) {
    if (!box) build(); if (box.open) return;
    if (typeof q === 'string') Q = q;
    MORE = {}; CUR = 0; inp.value = Q; document.documentElement.classList.add('fs-on'); box.showModal(); load(); draw(); inp.focus(); inp.select();
  }
  document.addEventListener('keydown', e => {
    if (isKey(e)) { e.preventDefault(); open(); }
    else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); open(); }
  });
  // 從另一格過來：要打開的那一筆，拿一次就清掉
  const take = () => { try { const v = JSON.parse(sessionStorage.getItem('fm_open') || 'null'); sessionStorage.removeItem('fm_open'); return v; } catch (e) { return null; } };
  root.FMFind = { open, take };
})(typeof window !== 'undefined' ? window : globalThis);
