// 後台共用的頂條：總覽／早上五分鐘／早晨日報（樣式在 bar.css）
// FMBar.mount({ pf:'all'|'five'|'morning'|'job'|'en'|'mo'|'fx', menu, onSwitch(pf)→true 表示自己處理, onRefresh, onTheme, brief()＝助手打開時先講的狀況 { t, s, todo:[] }, get(資料) 和 onOpen(種類, 編號)＝搜尋用（find.js） })；FMBar.set(pf)、FMBar.fresh(時間, 讀取中)、FMBar.role(角色, 是不是記住的, 登入的信箱)
// 記在這台裝置：fm_admin_last＝上次看哪一個（/admin/ 打開時回到那裡，第一次是總覽）、fm_role＝角色（擁有者才有「總覽」）、fm_admin_theme＝深淺色（三邊共用）
(() => {
  'use strict';
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* 無痕視窗 */ } } };
  const root = document.documentElement;
  const S = (d, n) => '<svg width="' + (n || 16) + '" height="' + (n || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const REF = S('<path d="M20 12a8 8 0 1 1-8-8c2.2 0 4.3.9 5.8 2.4L20 8.5"/><path d="M20 4v4.5h-4.5"/>');
  const TABS = [['all', '總覽', '總覽', '/admin/boss/'], ['five', '早上五分鐘', '五分鐘', '/admin/#home'], ['morning', '早晨日報', '早晨日報', '/admin/#mhome'],
    ['job', '求職', '求職', '/admin/boss/#job'], ['en', '聽力', '聽力', '/admin/boss/#en'], ['mo', '勵志', '勵志', '/admin/boss/#mo'], ['fx', '匯率', '匯率', '/admin/boss/#fx']];  // 後三格 2026-12-25 使用者：「應該要跟早上五分鐘 供應鏈分析一樣有分頁」，和總覽一樣只有擁有者看得到
  const MODE = { light: ['☀', '淺色'], dark: ['☾', '深色'] }, mode = () => root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  const ROLE = { owner: ['管理者', '擁有者，全部都能做'], admin: ['管理員', '除了管人員，其他都能做'], support: ['客服', '處理單一讀者'], viewer: ['檢視者', '只能看數字'] };
  const isDark = () => mode() === 'dark';
  // 上次讀到的資料（三格共用，存在這台裝置）：切過去先畫，新的在背景讀。跟著登入的信箱走，換人就丟掉；讀者的 Email、名字不存
  const KEEP = ['overview', 'jobs', 'reach', 'morning'], KEY = k => 'fm_c_' + k;
  const noNames = j => { const o = Object.assign({}, j, { waves: {} }); delete o.who;
    Object.keys(j.waves || {}).forEach(w => { o.waves[w] = Object.assign({}, j.waves[w], { unsent: (j.waves[w].unsent || []).map(u => ({ id: u.id, name: '讀者' })) }); });
    return JSON.parse(JSON.stringify(o).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '讀者')); };
  let el, O = {}, PF = 'all';

  // ===== 助手（右下角的招財貓，三格共用，只有擁有者看得到）=====
  // 招財貓：白色圓框、紅項圈金鈴鐺（使用者 2026-12-24：「一個小卡通」「再喜氣一點」「要有白色圓形框住」「不要用山」，四選一選了招財貓）
  // 平常笑著，查資料時張開眼、舉著的手招一招（樣式在 bar.css 的 .fk-*）
  let fkN = 0;
  const buddy = n => { const i = 'fk' + (++fkN), g = (k, a, b) => '<linearGradient id="' + i + k + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>', L = '#BFA27A', K = '#3A2A22', W = 'fill="url(#' + i + 'w)" stroke="' + L + '" stroke-width="1.3" stroke-linejoin="round"';
    return '<svg class="fk-i" width="' + n + '" height="' + n + '" viewBox="0 0 80 80" aria-hidden="true"><defs>' + g('w', '#FFFBF2', '#F6E6CB') + g('r', '#EC3B2F', '#C21B18') + g('g', '#FFD85A', '#F0A91B') + '<clipPath id="' + i + 'c"><circle cx="40" cy="40" r="38.8"/></clipPath></defs><circle cx="40" cy="40" r="39.4" fill="#fff" stroke="#14281E" stroke-opacity=".12" stroke-width=".8"/>'
      + '<g clip-path="url(#' + i + 'c)"><g transform="translate(2.4 1.2) scale(.95)"><path d="M18 88C16 66 25 56 39 56S62 66 60 88Z" ' + W + '/>'
      + '<g class="fk-p"><path d="M57 67C64 63 65.4 53 63.6 43" stroke="' + L + '" stroke-width="13" stroke-linecap="round" fill="none"/><path d="M57 67C64 63 65.4 53 63.6 43" stroke="#FFF4E0" stroke-width="10.4" stroke-linecap="round" fill="none"/><path d="M60.7 39.8V42.8M63.7 39V42.2M66.6 40V42.8" stroke="#E08A78" stroke-width="1.6" stroke-linecap="round"/></g>'
      + '<path d="M18.6 31L18.4 14.6C18.4 12.6 20.4 11.8 22 13L32 20.4Z" ' + W + '/><path d="M57.4 31L57.6 14.6C57.6 12.6 55.6 11.8 54 13L44 20.4Z" ' + W + '/><path d="M21.4 25L21.2 17.6L27.4 22Z" fill="#EC5A4B"/><path d="M54.6 25L54.8 17.6L48.6 22Z" fill="#EC5A4B"/>'
      + '<ellipse cx="38" cy="37.4" rx="22.4" ry="19.4" ' + W + '/><path d="M30.6 19C34 17.9 42 17.9 45.4 19C44 25.4 41 28 38 28S32 25.4 30.6 19Z" fill="url(#' + i + 'g)"/>'
      + '<g class="fk-s" fill="none" stroke="' + K + '" stroke-width="2.8" stroke-linecap="round"><path d="M24.8 37C26.2 33 31 33 32.4 37"/><path d="M43.6 37C45 33 49.8 33 51.2 37"/></g><g class="fk-o"><g fill="' + K + '"><ellipse cx="28.6" cy="35.4" rx="3" ry="3.7"/><ellipse cx="47.4" cy="35.4" rx="3" ry="3.7"/></g><g fill="#fff"><circle cx="29.7" cy="34" r="1.1"/><circle cx="48.5" cy="34" r="1.1"/></g></g>'
      + '<g fill="#FF8F7C" opacity=".85"><ellipse cx="22.8" cy="42" rx="3.7" ry="2.4"/><ellipse cx="53.2" cy="42" rx="3.7" ry="2.4"/></g><path d="M36.3 39.4H39.7L38 41.4Z" fill="#E2503F" stroke="#E2503F" stroke-width="1" stroke-linejoin="round"/><path d="M33.4 42.8C34.2 45.6 37.4 45.6 38 42.8C38.6 45.6 41.8 45.6 42.6 42.8" stroke="' + K + '" stroke-width="2" stroke-linecap="round" fill="none"/>'
      + '<path d="M22 53C31 60 45 60 54 53L55.4 58.4C45 65.2 31 65.2 20.6 58.4Z" fill="url(#' + i + 'r)"/><circle cx="38" cy="63.4" r="5.6" fill="url(#' + i + 'g)" stroke="#B9760C" stroke-width="1"/><path d="M32.8 62.4H43.2" stroke="#B9760C" stroke-width="1.1"/><circle cx="38" cy="65.4" r="1.2" fill="#7E4D06"/></g></g></svg>'; };
  // 問題送 POST /admin/api/assistant（lib/admin_assistant.mjs，和 Telegram 的 AI 助理同一個）；對話只留在這個分頁（sessionStorage），關掉就沒了
  const SS = { get: () => { try { return JSON.parse(sessionStorage.getItem('fm_ask') || '{}'); } catch (e) { return {}; } }, set: v => { try { sessionStorage.setItem('fm_ask', JSON.stringify(v)); } catch (e) { /* 無痕視窗 */ } } };
  // 先放這一格最常問的，其他按〈常問〉分類看。2026-12-24 照使用者在 Telegram 真的問過的整理（最常按的是狀況、數據）；每一題都要有資料能答（lib/assistant_data.mjs）
  const TRY = { all: ['現在狀況怎麼樣，有沒有要我處理的', '這週哪條線落後，先做哪個', '下一支影片幾點發', '今天的日報重點是什麼', '墨爾本明天天氣'],
    five: ['今天的都發出去了嗎', '失敗的可以補發嗎', '這週數據和上週比怎麼樣', '這週哪支影片最好，為什麼', '最近的訂閱從哪裡來'],
    morning: ['接下來要上線哪幾篇', '最近的文章在講什麼', '有沒有整理失敗的影片', '這週還差幾篇到目標', '追蹤的頻道最近有什麼新片'] };
  // 主題排在輸入框上面，隨時能按（銀行客服的快速選單；2026-12-25 使用者：「問完下面還會有一些選單讓我選」）
  const MORE = [['狀況', ['現在狀況怎麼樣，有沒有要我處理的', '今天的都發出去了嗎', '下一支影片幾點發', '失敗的可以補發嗎', '有沒有在等我決定的']],
    ['數據', ['這週數據和上週比怎麼樣', '最近的訂閱從哪裡來', '這週哪支影片最好，為什麼', '哪個平台的觀看最多', '讀者最近說了什麼']],
    ['先做什麼', ['這週哪條線落後，先做哪個', '最近投了幾封，有沒有回覆', '研究最近有什麼新發現']],
    ['早晨日報', ['接下來要上線哪幾篇', '最近的文章在講什麼', '有沒有整理失敗的影片']],
    ['今天', ['墨爾本明天天氣', '今天的日報重點是什麼', '今天推薦我聽哪一支英文，為什麼', '給我一個關於自律的重點', '給我一個關於財富的重點']],
    ['額度', ['Claude 額度滿了會影響什麼', '影片配音的額度什麼時候重置', '現在哪些額度快滿了']]];
  const HM = t => { const d = new Date(t || Date.now()); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
  const post = b => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 45e3);
    return fetch('/admin/api/assistant', { method: 'POST', credentials: 'same-origin', keepalive: true, signal: ac.signal, headers: { 'Content-Type': 'application/json', 'X-Admin': '1' }, body: JSON.stringify(b) })
      .then(r => r.json().catch(() => ({ ok: false, msg: '登入可能過期了，重新整理再問一次' }))).catch(e => ({ ok: false, msg: e.name === 'AbortError' ? '等太久沒有回覆，再問一次看看' : '連不上，檢查網路再問一次' })).finally(() => clearTimeout(t)); };
  const Ask = {
    st: null, busy: false, menu: '', fix: false, box: null, btn: null,
    init() {
      this.st = Object.assign({ open: false, msgs: [] }, SS.get());
      const p = this.box = document.createElement('aside'); p.className = 'fa'; p.id = 'fa'; p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', '助手');
      p.innerHTML = '<div class="fa-h">' + buddy(36) + '<b>助手</b><button type="button" class="fa-n fa-new">新對話</button><button type="button" class="fa-x" aria-label="關閉助手">' + S('<path d="M6 6l12 12M18 6L6 18"/>', 20) + '</button></div>'
        + '<div class="fa-l" role="log" aria-live="polite"></div>'
        + '<div class="fa-k" role="group" aria-label="常問的主題">' + MORE.map(g => '<button type="button" aria-pressed="false">' + g[0] + '</button>').join('') + '</div>'
        + '<form class="fa-f"><textarea rows="1" maxlength="1000" placeholder="想問什麼都可以" aria-label="問助手"></textarea><button type="submit" aria-label="送出">' + S('<path d="M12 19V5M5 12l7-7 7 7"/>', 20) + '</button></form>';
      document.body.appendChild(p);
      const k = this.btn = document.createElement('button'); k.type = 'button'; k.id = 'ask'; k.className = 'fk'; k.hidden = true; k.title = '問助手'; k.setAttribute('aria-label', '助手'); k.setAttribute('aria-expanded', 'false'); k.setAttribute('aria-controls', 'fa'); k.innerHTML = buddy(72);
      document.body.appendChild(k);
      const ta = p.querySelector('textarea'), grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 140) + 'px'; ta.style.overflowY = ta.scrollHeight > 138 ? 'auto' : 'hidden'; };
      ta.oninput = grow;
      // 選字中的 Enter 不送出（注音、拼音）
      ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); p.querySelector('form').requestSubmit(); } };
      p.querySelector('form').onsubmit = e => { e.preventDefault(); const t = ta.value.trim(); if (!t || this.busy) return; ta.value = ''; grow(); this.send(t); };
      p.querySelector('.fa-x').onclick = () => this.toggle(false);
      p.querySelectorAll('.fa-k button').forEach(b => { b.onclick = () => { this.menu = this.menu === b.textContent ? '' : b.textContent; this.draw(); }; });
      p.querySelector('.fa-new').onclick = () => { this.menu = ''; this.fix = false; this.st.msgs = []; this.busy = false; this.run = null; this.save(); this.draw(); ta.focus(); };
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !p.hidden && p.contains(document.activeElement)) this.toggle(false); });
      k.onclick = () => this.toggle(p.hidden);
    },
    save() { SS.set({ open: this.st.open, msgs: this.st.msgs.slice(-30) }); },
    // quiet：換頁後照原本的狀態打開，不搶焦點
    toggle(on, quiet) { const p = this.box; p.hidden = !on; p.classList.toggle('in', on && !quiet); this.st.open = on; this.save(); this.btn.setAttribute('aria-expanded', String(on)); this.btn.title = on ? '關閉助手' : '問助手'; document.documentElement.classList.toggle('fa-on', on);
      if (on) { this.draw(); if (!quiet) p.querySelector('textarea').focus(); } else if (!quiet) this.btn.focus({ preventScroll: true }); },
    draw() {
      const l = this.box.querySelector('.fa-l'), M = this.st.msgs, add = (c, t, to) => { const d = document.createElement('div'); d.className = c; if (t) d.textContent = t; (to || l).appendChild(d); return d; };
      l.textContent = ''; [this.box, this.btn].forEach(x => x.classList.toggle('busy', this.busy));
      const btn = (c, x, go, to) => { const b = document.createElement('button'); b.type = 'button'; if (c) b.className = c; b.textContent = x; b.onclick = go; (to || l).appendChild(b); return b; };
      const list = (qs, w) => qs.forEach(t => btn('', t, () => this.busy || this.send(t), w));
      this.box.querySelectorAll('.fa-k button').forEach(b => { b.setAttribute('aria-pressed', String(b.textContent === this.menu)); b.disabled = this.busy; });
      const g = MORE.find(x => x[0] === this.menu);
      if (g) { const h = add('fa-gh', ''); add('', g[0], h); btn('', '返回', () => { this.menu = ''; this.draw(); }, h); list(g[1], add('fa-t')); l.scrollTop = 0; return; }
      if (!M.length) {
        // 打開先講現在的狀況，不等他問（Erica 的主動提醒）；這一頁的資料還沒讀到就只放問題
        // 換頁時助手是開著的：頂條先畫、那一頁的資料還沒準備好，問了會出錯讓整頁停住，先不放，讀好再補（fresh 會重畫）
        let w = null; try { w = O.brief && O.brief(); } catch (e) { /* 還沒準備好 */ }
        if (w) { const c = add('fa-w'); add('fa-wt', w.t, c); if (w.s) add('fa-ws', w.s, c); (w.todo || []).slice(0, 3).forEach(x => btn('', x, () => this.busy || this.send(x + '，怎麼回事'), c)); }
        add('fa-e', w ? '想問什麼' : '這裡的資料我都看得到，問了才去查'); list((TRY[PF] || TRY.all).slice(w ? 1 : 0, 4), add('fa-t')); l.scrollTop = 0; if (!this.busy) return;
      }
      const last = M[M.length - 1]; let q;
      M.forEach(m => {
        const ai = m.role !== 'user' && !m.bad && !m.sys, d = add('fa-m ' + (m.role === 'user' ? 'me' : m.bad ? 'bad' : 'ai'), ai ? '' : m.text); if (m.role === 'user') q = d;
        // 第一行是結論，粗一點；「・」開頭的縮排對齊
        if (ai) { const L = String(m.text || '').split('\n').filter(x => x.trim()); L.forEach((x, i) => { const li = /^\s*・/.test(x); add(li ? 'fa-li' : L.length > 1 && !i ? 'fa-p1' : '', x.replace(/^\s*・\s*/, ''), d); }); }
        (m.btn || []).forEach(b => { btn('fa-b', b.done || b.text, () => this.act(m, b), d).disabled = !!b.done; });
        if (m.url) { const a = document.createElement('a'); a.href = m.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '看過程 ↗'; d.appendChild(a); }
        (m.go || []).forEach(x => { if (!/^\/admin\//.test(x.u)) return; const a = document.createElement('a'); a.className = 'fa-go'; a.href = x.u; a.textContent = '打開〈' + x.t + '〉'; a.onclick = () => { if (matchMedia('(max-width:720px)').matches) this.toggle(false, true); }; d.appendChild(a); });
        if (ai) { const u = add('fa-u', '', d); add('', [(m.used || []).length ? '查了' + m.used.join('、') : '', m.at ? HM(m.at) : ''].filter(Boolean).join('・'), u);
          if (m === last && m.q && !this.busy) { const b = btn('', '沒答到', () => { this.fix = !this.fix; this.draw(); }, u); b.setAttribute('aria-expanded', String(this.fix)); } }
        if (m.retry) btn('fa-b', '再問一次', () => { if (this.busy) return; M.splice(M.indexOf(m) - 1, 2); this.send(m.retry); }, d);
        if (m !== last || this.busy || !ai) return;
        // 沒答到：先給三條路，最後一條是交給 Claude（銀行的轉真人，留在同一個視窗）
        if (this.fix && m.q) { const f = add('fa-t fa-fx'); btn('', '重新查一次', () => this.send('重新查一次：' + m.q), f); btn('', '講短一點', () => this.send('剛剛的回答縮成一句話'), f);
          btn('', '交給 Claude 查，在 Telegram 回我', () => this.act(m, { text: '交給 Claude', q: m.q, claude: '後台助手的回答使用者說沒答到，查清楚再回答。問題：' + m.q + '\n助手的回答：' + String(m.text || '').slice(0, 800) }), f); return; }
        if ((m.next || []).length) { const n = add('fa-nx'); add('fa-nh', '接著問', n); list(m.next, n); }
      });
      if (this.busy) add('fa-m ai wait', '查資料中');
      // 答案長的時候從問題那句開始看，不用往回捲
      l.scrollTop = !this.busy && q ? Math.min(q.offsetTop - l.offsetTop - 16, l.scrollHeight) : l.scrollHeight;
    },
    async send(t) {
      this.menu = ''; this.fix = false;
      const history = this.st.msgs.filter((m, i, a) => !m.bad && !m.sys && !(a[i + 1] && a[i + 1].retry)).slice(-10).map(m => ({ role: m.role, text: m.text })), run = this.run = {};
      this.st.msgs.push({ role: 'user', text: t }); this.busy = true; this.save(); this.draw();
      const r = await post({ text: t, history, view: PF });
      if (this.run !== run) return;  // 等的時候按了新對話
      this.busy = false;
      this.st.msgs.push(r.ok ? { role: 'model', text: r.text, used: r.used, next: r.next, go: r.go, at: Date.now(), q: t, btn: (r.buttons || []).concat(r.claude ? [{ text: '交給 Claude', claude: r.claude, q: t }] : []) } : { role: 'model', bad: true, text: r.msg || '沒有回覆', retry: t });
      this.save(); this.draw();
    },
    async act(m, b) {
      if (this.busy || !window.FMSure) return;
      const r = await window.FMSure.go({ key: 'ask:' + (b.act || b.claude), title: b.claude ? '把這件事交給 Claude' : b.text.replace(/^確認\s*/, ''), lines: b.claude ? '約 3–6 分鐘後在 Telegram 回你，一天有次數上限' : b.act === 'ai:s' ? '網站重新部署一次，約 3 分鐘' : '會真的寄出或發出去，送出後收不回來',
        yes: b.claude ? '交給 Claude' : '確定', doing: '送出', quiet: true, start: () => { this.busy = true; b.done = '處理中'; this.draw(); }, run: () => post(b.claude ? { claude: b.claude, text: b.q } : { act: b.act }) });
      if (!r) return;
      this.busy = false; if (r.ok) b.done = '已按確認'; else delete b.done;
      this.st.msgs.push({ role: 'model', sys: true, bad: !r.ok, text: r.msg, url: /^https:\/\/claude\.ai\//.test(r.url || '') ? r.url : '' }); this.save(); this.draw();
    }
  };
  const $ = s => el.querySelector(s);
  function paintTheme() { const b = $('#thm'), m = MODE[mode()]; b.innerHTML = m[0] + '<span class="th-n">' + m[1] + '</span>'; b.setAttribute('aria-label', '深淺色：' + m[1] + '（按一下切換）'); }
  const FMBar = window.FMBar = {
    isDark, KEEP, opt: () => O, now: () => PF, owner: () => el.dataset.owner === '1',
    keep(k, d, who, at) { if (!who || !KEEP.includes(k)) return; LS.set(KEY(k), null); LS.set(KEY(k), JSON.stringify({ v: 1, who, at, d: k === 'overview' ? noNames(d) : d })); },
    kept(k, who) { try { const c = JSON.parse(LS.get(KEY(k)) || 'null'); if (c && c.v === 1 && c.who === who && c.at <= Date.now() && c.d) return c; } catch (e) { /* 壞掉的就當沒有 */ } LS.set(KEY(k), null); return null; },
    drop() { KEEP.forEach(k => LS.set(KEY(k), null)); },
    mount(o) {
      O = o; el = document.querySelector('header.tb'); el.classList.toggle('has-menu', !!o.menu);
      el.innerHTML = '<div class="tb-in"><button type="button" class="tb-i" id="menu" aria-label="打開選單" aria-expanded="false" aria-controls="side">' + S('<path d="M4 7h16M4 12h16M4 17h16"/>', 22) + '</button>'
        + '<a class="tb-b" href="/admin/"><img src="/icons/favicon.svg" alt=""><span class="tb-d"></span></a>'
        + '<div class="tb-s" role="navigation" aria-label="切換頁面">' + TABS.map(t => '<a href="' + t[3] + '" data-bar="' + t[0] + '" class="tb-' + t[0] + '" aria-label="' + t[1] + '"><span class="tb-lg">' + t[1] + '</span><span class="tb-sh">' + t[2] + '</span></a>').join('') + '</div>'
        + '<span class="tb-sp"></span><button type="button" class="tb-i" id="find" aria-label="搜尋" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">' + S('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>') + '<span class="tb-fl">搜尋</span><kbd>' + (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K') + '</kbd></button><button type="button" class="tb-i" id="fresh" title="重新讀取這一頁的資料">' + REF + '<span class="fr-t">更新</span></button><button type="button" class="tb-i" id="thm"></button>'
        // 帳號：先看到身分，按開才是信箱（使用者 2026-12-24：「登入應該是要顯示管理者 之後才是我的帳號」；成熟後台都放右上角，登出也在這裡）
        + '<div class="tb-a"><button type="button" class="tb-i" id="acct" aria-haspopup="true" aria-expanded="false" aria-controls="acctm" hidden><i class="tb-av" aria-hidden="true">' + S('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.6-4 3.6-6.2 7.5-6.2s6.9 2.2 7.5 6.2"/>', 15) + '</i><span class="tb-r"></span></button>'
        + '<div class="tb-m" id="acctm" hidden><div class="tb-mh"><b class="tb-r"></b><span class="tb-w"></span><small></small></div><a href="/admin/#team">人員與權限</a><a href="/admin/#quota">額度</a><button type="button" class="tb-m3">切換深淺色</button><a class="tb-out" href="/cdn-cgi/access/logout">登出</a></div></div></div>';
      // 左上角是當天日期（墨爾本，使用者 2026-12-30：「我是當天日期」）；放著過了半夜、從背景切回來都會換
      const day = () => { const p = {}; new Intl.DateTimeFormat('zh-TW', { timeZone: 'Australia/Melbourne', month: 'numeric', day: 'numeric', weekday: 'short' }).formatToParts(new Date()).forEach(x => { p[x.type] = x.value; }); const h = p.month + ' 月 ' + p.day + ' 日<span class="tb-dw"> ' + p.weekday + '</span>', d = $('.tb-d'); if (d.innerHTML !== h) d.innerHTML = h; };
      day(); setInterval(day, 6e4); document.addEventListener('visibilitychange', day);
      Ask.init();
      const am = $('#acctm'), ab = $('#acct'), aOpen = on => { am.hidden = !on; ab.setAttribute('aria-expanded', String(on)); };
      ab.onclick = () => aOpen(am.hidden);
      document.addEventListener('click', e => { if (!am.hidden && !e.target.closest('.tb-a')) aOpen(false); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !am.hidden) { aOpen(false); ab.focus(); } });
      am.addEventListener('click', e => { if (e.target.closest('a')) aOpen(false); });
      $('.tb-m3').onclick = () => { aOpen(false); $('#thm').click(); };
      $('.tb-out').onclick = () => { this.drop(); LS.set('fm_role', null); try { sessionStorage.removeItem('fm_ask'); } catch (e) { /* 無痕視窗 */ } };  // 登出就把這台裝置記住的資料清掉
      this.role(LS.get('fm_role') || (o.demo ? 'owner' : ''), true);
      this.set(o.pf, o.keep); paintTheme();
      $('.tb-s').addEventListener('click', e => { const a = e.target.closest('a[data-bar]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; if (O.onSwitch && O.onSwitch(a.dataset.bar)) e.preventDefault(); });
      $('#find').onclick = () => window.FMFind && window.FMFind.open();
      $('#fresh').onclick = () => O.onRefresh && O.onRefresh();
      // 只有淺色、深色，預設淺色，不跟系統（使用者 2026-12-24：「這個自動也很奇怪 直接預設為淺 另外一個模式為深 就好」）
      $('#thm').onclick = () => { const t = isDark() ? 'light' : 'dark'; root.setAttribute('data-theme', t); LS.set('fm_admin_theme', t); paintTheme(); if (O.onTheme) O.onTheme(); };
    },
    set(pf, keep) {  // keep：只畫，不改記住的
      if (!keep) LS.set('fm_admin_last', pf);
      PF = TABS.some(t => t[0] === pf) ? pf : 'all'; if (Ask.box && !Ask.box.hidden && !Ask.st.msgs.length) Ask.draw();
      el.querySelectorAll('[data-bar]').forEach(a => { const on = a.dataset.bar === pf; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    },
    // at＝資料的時間（HH:MM）；busy＝讀取中（old＝先畫的是比較舊的資料，寫出是幾點的）；at 是 null 就不顯示
    fresh(at, busy, old) { const b = $('#fresh'); b.hidden = at === null; b.classList.toggle('busy', !!busy); $('.fr-t').innerHTML = busy ? '更新中' + (at && old ? '<span class="fr-w">，先看 ' + at + ' 的</span>' : '') : at ? '<span class="fr-w">更新於 </span>' + at : '更新'; if (!busy && Ask.box && !Ask.box.hidden && !Ask.st.msgs.length && !Ask.menu) Ask.draw(); b.setAttribute('aria-label', busy ? '資料更新中' : at ? '更新於 ' + at + '，按一下重新讀取' : '重新讀取'); },
    role(r, cached, who) { el.dataset.owner = r === 'owner' ? '1' : '0'; if (!cached) LS.set('fm_role', r || null); if (who) $('.tb-w').textContent = who; const R = ROLE[r]; $('#acct').hidden = !R; if (R) { el.querySelectorAll('.tb-r').forEach(x => { x.textContent = R[0]; }); $('.tb-mh small').textContent = R[1]; $('#acct').setAttribute('aria-label', '帳號：' + R[0]); }
      Ask.btn.hidden = r !== 'owner';
      if (r === 'owner' ? Ask.st.open && Ask.box.hidden : !cached && !Ask.box.hidden) Ask.toggle(r === 'owner', true); }
  };
})();
