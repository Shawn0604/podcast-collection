// 三格共用的確認和復原（2026-12-25，使用者：「會改資料的按鈕都用同一種確認，按錯都能復原」）
// 會影響別人或真的送出去的（寄信、發文、重跑、停用、刪除、改權限、改規則）：FMSure.go() → 同一個確認視窗 → 下面倒數 8 秒，這段時間按〈復原〉就完全沒送出
//   倒數完才送，不是送了再收回：信和貼文收不回來，只有還沒送才真的能復原。離開或切走這一頁＝不等了，馬上送（已經確認過，不能默默沒做）
// 只改自己看的（收起來、放掉、記一句話、通知信開關）：直接做，下面出現〈復原〉：FMSure.did(說明, 怎麼放回去)
// 新增會改資料的按鈕一律用這兩個，不要用 confirm()、prompt() 或自己畫視窗（tool/test_admin_sure.js 會擋）。樣式在 bar.css
(function (root) {
  'use strict';
  const WAIT = 8e3;
  // 等著送出的：key 相同的不會排兩次；end(true) 送、end(false) 不送
  function holder(set, clear) {
    const M = new Map(), end = (k, go) => { const p = M.get(k); if (!p) return false; M.delete(k); clear(p.t); p.end(go); return true; };
    return { has: k => M.has(k), now: k => end(k, true), undo: k => end(k, false), all: () => [...M.keys()].forEach(k => end(k, true)),
      hold: (k, ms, run) => new Promise((ok, no) => { if (M.has(k)) return ok(null); M.set(k, { end: go => { if (!go) return ok(null); try { ok(run()); } catch (e) { no(e); } }, t: set(() => end(k, true), ms) }); }) };
  }
  if (typeof module !== 'undefined') { module.exports = { holder, WAIT }; return; }

  const H = holder((f, ms) => setTimeout(f, ms), t => clearTimeout(t)), $ = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') H.all(); });
  root.addEventListener('pagehide', () => H.all());

  // ----- 下面的提示（最多三條，舊的先走）-----
  let box;
  function tell(text, o) {
    o = o || {};
    if (!box) { box = $('div', 'fu'); box.setAttribute('role', 'status'); document.body.append(box); }
    const el = $('div', 'fu-t' + (o.bad ? ' bad' : '')), msg = $('span', '', text), gone = () => { clearTimeout(el.t); clearInterval(el.i); el.remove(); };
    el.append(msg);
    if (o.left) {  // 倒數：數字給看的人，螢幕閱讀器只念一次
      const n = $('b'), end = Date.now() + o.left, tick = () => { n.textContent = Math.max(1, Math.ceil((end - Date.now()) / 1000)) + ' 秒後'; }; n.setAttribute('aria-hidden', 'true'); tick(); el.i = setInterval(tick, 250); el.prepend(n);
    }
    if (o.undo) { const b = $('button', '', '復原'); b.type = 'button'; b.onclick = () => { gone(); o.undo(); }; el.append(b); }
    box.append(el); while (box.children.length > 3 && box.firstChild !== el) { const old = [...box.children].find(x => x !== el && !x.querySelector('b')); if (!old) break; old.remove(); }
    if (!o.left) el.t = setTimeout(gone, o.ms || (o.undo ? WAIT : o.bad ? 6e3 : 3500));
    return gone;
  }

  // ----- 確認視窗：做什麼、會發生什麼、取消和確定；很重的動作要再打字 -----
  function ask(o) {
    return new Promise(done => {
      const d = $('dialog', 'fc'), f = $('form'), row = $('div', 'fc-b'), no = $('button', '', '取消'), yes = $('button', o.danger ? 'yes bad' : 'yes', o.yes || o.doing); let inp, over = false;
      // 按下去當場定案、當場移除，不等瀏覽器的 close 通知（分頁在背景時會很慢，中間視窗還在就可能弄錯）
      const end = ok => { if (over) return; over = true; if (d.open) d.close(); d.remove(); done(ok); };
      f.method = 'dialog'; no.type = 'button'; yes.type = 'submit'; f.append($('h2', '', o.title)); d.setAttribute('aria-label', o.title);
      [].concat(o.lines || []).filter(Boolean).forEach(t => f.append($('p', '', t)));
      if (o.type) { const l = $('label', '', '確定的話請輸入「' + o.type + '」'); inp = $('input'); inp.type = 'text'; inp.autocomplete = 'off'; l.append(inp); f.append(l); yes.disabled = true; inp.oninput = () => { yes.disabled = inp.value.trim() !== o.type; }; }
      f.append($('p', 'fc-n', '按了之後有 ' + WAIT / 1e3 + ' 秒可以復原'));
      row.append(no, yes); f.append(row); d.append(f); document.body.append(d);
      f.onsubmit = e => { e.preventDefault(); if (!yes.disabled) end(true); }; no.onclick = () => end(false);
      d.addEventListener('click', e => { if (e.target === d) end(false); }); d.addEventListener('keydown', e => e.stopPropagation());
      d.addEventListener('close', () => end(false));  // Esc
      d.showModal(); (inp || (o.danger ? no : yes)).focus();
    });
  }
  // 確認 → 倒數 → 送出。o：{ key, title, lines, type, yes, doing: '寄出', danger, plain: 不用確認, say: 倒數時的說明, run: () => Promise<{ ok, msg }>, start: 真的開始送的時候, back: 沒有做（取消或復原）, quiet: 結果自己顯示 }
  // 回傳結果；取消、復原、已經在倒數回 null
  async function go(o) {
    if (H.has(o.key)) return null;
    if (!o.plain && !await ask(o)) { if (o.back) o.back(); return null; }
    if (H.has(o.key)) return null;
    const hide = tell(o.say || o.doing, { left: o.plain ? 0 : WAIT, ms: WAIT, undo: () => H.undo(o.key) });
    const r = await H.hold(o.key, WAIT, () => { hide(); if (o.start) o.start(); return Promise.resolve(o.run()).catch(() => ({ ok: false, msg: '出了點問題，沒有送出' })); });
    if (!r) { hide(); tell(o.undone || '復原了，沒有' + o.doing); if (o.back) o.back(); return null; }
    if (!o.quiet || !r.ok) tell(r.msg || (r.ok ? '好了' : '沒有送出'), { bad: !r.ok });
    return r;
  }
  const did = (text, back) => tell(text, { undo: () => Promise.resolve(back()).then(r => { if (r && r.ok === false) tell(r.msg || '沒有復原成功，再試一次', { bad: true }); else tell('復原了'); }) });
  // 送到後台：keepalive＝離開這一頁也會送完
  const post = (path, b) => fetch('/admin/api/' + path, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Admin': '1' }, body: JSON.stringify(b || {}) })
    .then(r => r.json()).catch(() => ({ ok: false, msg: '送不出去，可能登入過期了，重新整理再試' }));
  root.FMSure = { go, did, post, now: k => H.now(k), tell: (t, ok) => { tell(t, { bad: ok === false }); } };
})(typeof window !== 'undefined' ? window : globalThis);
