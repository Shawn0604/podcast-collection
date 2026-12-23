// 後台共用的頂條：統整／早上五分鐘／供應鏈分析（樣式在 bar.css）
// FMBar.mount({ pf:'all'|'five'|'morning', menu, onSwitch(pf)→true 表示自己處理, onRefresh, onTheme })；FMBar.set(pf)、FMBar.fresh(時間, 讀取中)、FMBar.role(角色, 是不是記住的, 登入的信箱)
// 記在這台裝置：fm_admin_last＝上次看哪一個（/admin/ 打開時回到那裡，第一次是統整）、fm_role＝角色（擁有者才有「統整」）、fm_admin_theme＝深淺色（三邊共用）
(() => {
  'use strict';
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* 無痕視窗 */ } } };
  const root = document.documentElement, sys = matchMedia('(prefers-color-scheme: dark)');
  const S = (d, n) => '<svg width="' + (n || 16) + '" height="' + (n || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const REF = S('<path d="M20 12a8 8 0 1 1-8-8c2.2 0 4.3.9 5.8 2.4L20 8.5"/><path d="M20 4v4.5h-4.5"/>');
  const TABS = [['all', '統整', '統整', '/admin/boss/'], ['five', '早上五分鐘', '五分鐘', '/admin/#home'], ['morning', '供應鏈分析', '供應鏈', '/admin/#mhome']];
  const MODE = { auto: ['◐', '自動'], light: ['☀', '淺色'], dark: ['☾', '深色'] }, mode = () => root.getAttribute('data-theme') || 'auto';
  const isDark = () => { const t = root.getAttribute('data-theme'); return t ? t === 'dark' : sys.matches; };
  // 上次讀到的資料（三格共用，存在這台裝置）：切過去先畫，新的在背景讀。跟著登入的信箱走，換人就丟掉；讀者的 Email、名字不存
  const KEEP = ['overview', 'jobs', 'reach', 'morning'], KEY = k => 'fm_c_' + k;
  const noNames = j => { const o = Object.assign({}, j, { waves: {} }); delete o.who;
    Object.keys(j.waves || {}).forEach(w => { o.waves[w] = Object.assign({}, j.waves[w], { unsent: (j.waves[w].unsent || []).map(u => ({ id: u.id, name: '讀者' })) }); });
    return JSON.parse(JSON.stringify(o).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '讀者')); };
  let el, O = {};
  const $ = s => el.querySelector(s);
  function paintTheme() { const b = $('#thm'), m = MODE[mode()]; b.innerHTML = m[0] + '<span class="th-n">' + m[1] + '</span>'; b.setAttribute('aria-label', '深淺色：' + m[1] + '（按一下切換）'); }
  const FMBar = window.FMBar = {
    isDark, KEEP,
    keep(k, d, who, at) { if (!who || !KEEP.includes(k)) return; LS.set(KEY(k), null); LS.set(KEY(k), JSON.stringify({ v: 1, who, at, d: k === 'overview' ? noNames(d) : d })); },
    kept(k, who) { try { const c = JSON.parse(LS.get(KEY(k)) || 'null'); if (c && c.v === 1 && c.who === who && c.at <= Date.now() && c.d) return c; } catch (e) { /* 壞掉的就當沒有 */ } LS.set(KEY(k), null); return null; },
    drop() { KEEP.forEach(k => LS.set(KEY(k), null)); },
    mount(o) {
      O = o; el = document.querySelector('header.tb'); el.classList.toggle('has-menu', !!o.menu);
      el.innerHTML = '<div class="tb-in"><button type="button" class="tb-i" id="menu" aria-label="打開選單" aria-expanded="false" aria-controls="side">' + S('<path d="M4 7h16M4 12h16M4 17h16"/>', 22) + '</button>'
        + '<a class="tb-b" href="/admin/"><img src="/icons/favicon.svg" alt="">後台</a>'
        + '<div class="tb-s" role="navigation" aria-label="切換後台">' + TABS.map(t => '<a href="' + t[3] + '" data-bar="' + t[0] + '" class="tb-' + t[0] + '" aria-label="' + t[1] + '"><span class="tb-lg">' + t[1] + '</span><span class="tb-sh">' + t[2] + '</span></a>').join('') + '</div>'
        + '<span class="tb-sp"></span><button type="button" class="tb-i" id="fresh" title="重新讀取這一頁的資料">' + REF + '<span class="fr-t">更新</span></button><button type="button" class="tb-i" id="thm"></button>'
        + '<span class="tb-w"></span><a class="tb-site" target="_blank" rel="noopener">打開網站 ↗</a></div>';
      this.role(LS.get('fm_role') || (o.demo ? 'owner' : ''), true);
      this.set(o.pf, o.keep); paintTheme();
      $('.tb-s').addEventListener('click', e => { const a = e.target.closest('a[data-bar]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; if (O.onSwitch && O.onSwitch(a.dataset.bar)) e.preventDefault(); });
      $('#fresh').onclick = () => O.onRefresh && O.onRefresh();
      // 自動（跟手機或電腦的設定）→ 淺色 → 深色
      $('#thm').onclick = () => { const L = ['auto', 'light', 'dark'], t = L[(L.indexOf(mode()) + 1) % 3]; if (t === 'auto') { root.removeAttribute('data-theme'); LS.set('fm_admin_theme', null); } else { root.setAttribute('data-theme', t); LS.set('fm_admin_theme', t); } paintTheme(); if (O.onTheme) O.onTheme(); };
      sys.addEventListener('change', () => { paintTheme(); if (O.onTheme) O.onTheme(); });
    },
    set(pf, keep) {  // keep：只畫，不改記住的
      if (!keep) LS.set('fm_admin_last', pf);
      el.querySelectorAll('[data-bar]').forEach(a => { const on = a.dataset.bar === pf; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      $('.tb-site').href = pf === 'morning' ? '/supply/' : '/';
    },
    // at＝資料的時間（HH:MM）；busy＝讀取中（old＝先畫的是比較舊的資料，寫出是幾點的）；at 是 null 就不顯示
    fresh(at, busy, old) { const b = $('#fresh'); b.hidden = at === null; b.classList.toggle('busy', !!busy); $('.fr-t').innerHTML = busy ? '更新中' + (at && old ? '<span class="fr-w">，先看 ' + at + ' 的</span>' : '') : at ? '<span class="fr-w">更新於 </span>' + at : '更新'; b.setAttribute('aria-label', busy ? '資料更新中' : at ? '更新於 ' + at + '，按一下重新讀取' : '重新讀取'); },
    role(r, cached, who) { el.dataset.owner = r === 'owner' ? '1' : '0'; if (!cached) LS.set('fm_role', r || null); if (who) $('.tb-w').textContent = who; }
  };
})();
