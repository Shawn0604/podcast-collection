// 後台共用的頂條：統整／早上五分鐘／供應鏈分析（樣式在 bar.css）
// FMBar.mount({ pf:'all'|'five'|'morning', menu, onSwitch(pf)→true 表示自己處理, onRefresh, onTheme })；FMBar.set(pf)、FMBar.fresh(文字, 讀取中)、FMBar.role(角色)
// 記在這台裝置：fm_admin_last＝上次看哪一個（/admin/ 打開時回到那裡，第一次是統整）、fm_role＝角色（擁有者才有「統整」）、fm_admin_theme＝深淺色（三邊共用）
(() => {
  'use strict';
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* 無痕視窗 */ } } };
  const root = document.documentElement, sys = matchMedia('(prefers-color-scheme: dark)');
  const S = (d, n) => '<svg width="' + (n || 16) + '" height="' + (n || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const REF = S('<path d="M20 12a8 8 0 1 1-8-8c2.2 0 4.3.9 5.8 2.4L20 8.5"/><path d="M20 4v4.5h-4.5"/>'), MOON = S('<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>', 17),
    SUN = S('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>', 17);
  const TABS = [['all', '統整', '統整', '/admin/boss/'], ['five', '早上五分鐘', '五分鐘', '/admin/#home'], ['morning', '供應鏈分析', '供應鏈', '/admin/#mhome']];
  const isDark = () => { const t = root.getAttribute('data-theme'); return t ? t === 'dark' : sys.matches; };
  const hm = tz => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  let el, O = {};
  const $ = s => el.querySelector(s);
  function paintTheme() { const b = $('#thm'), d = isDark(); b.innerHTML = d ? SUN : MOON; b.setAttribute('aria-label', d ? '切換成淺色' : '切換成深色'); b.title = b.getAttribute('aria-label'); }
  const clock = () => { $('.tb-t').textContent = '墨爾本 ' + hm('Australia/Melbourne') + '（台北 ' + hm('Asia/Taipei') + '）'; };
  const FMBar = window.FMBar = {
    isDark,
    mount(o) {
      O = o; el = document.querySelector('header.tb'); el.classList.toggle('has-menu', !!o.menu);
      el.innerHTML = '<div class="tb-in"><button type="button" class="tb-i" id="menu" aria-label="打開選單" aria-expanded="false" aria-controls="side">' + S('<path d="M4 7h16M4 12h16M4 17h16"/>', 22) + '</button>'
        + '<a class="tb-b" href="/admin/"><img src="/admin/boss/icon-180.png?v=5" alt=""><span></span></a>'
        + '<div class="tb-s" role="navigation" aria-label="切換後台">' + TABS.map(t => '<a href="' + t[3] + '" data-bar="' + t[0] + '" class="tb-' + t[0] + '" aria-label="' + t[1] + '"><span class="tb-lg">' + t[1] + '</span><span class="tb-sh">' + t[2] + '</span></a>').join('') + '</div>'
        + '<span class="tb-sp"></span><span class="tb-t"></span><a class="tb-i tb-site" target="_blank" rel="noopener">打開網站 ↗</a>'
        + '<button type="button" class="tb-i" id="fresh" title="重新讀取這一頁的資料">' + REF + '<span class="fr-t">更新</span></button><button type="button" class="tb-i" id="thm"></button></div>';
      this.role(LS.get('fm_role') || (o.demo ? 'owner' : ''), true);
      this.set(o.pf, o.keep); paintTheme(); clock(); setInterval(clock, 10e3);
      $('.tb-s').addEventListener('click', e => { const a = e.target.closest('a[data-bar]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; if (O.onSwitch && O.onSwitch(a.dataset.bar)) e.preventDefault(); });
      $('#fresh').onclick = () => O.onRefresh && O.onRefresh();
      // 按一下換深淺色；選的和系統一樣就回到「跟著系統」
      $('#thm').onclick = () => { const d = !isDark(); if (d === sys.matches) { root.removeAttribute('data-theme'); LS.set('fm_admin_theme', null); } else { const t = d ? 'dark' : 'light'; root.setAttribute('data-theme', t); LS.set('fm_admin_theme', t); } paintTheme(); if (O.onTheme) O.onTheme(); };
      sys.addEventListener('change', () => { paintTheme(); if (O.onTheme) O.onTheme(); });
    },
    set(pf, keep) {  // keep：只畫，不改記住的
      if (!keep) LS.set('fm_admin_last', pf);
      el.querySelectorAll('[data-bar]').forEach(a => { const on = a.dataset.bar === pf; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      const s = $('.tb-site'); s.hidden = pf === 'all'; s.href = pf === 'morning' ? '/supply/' : '/';
    },
    fresh(text, busy, label) { const b = $('#fresh'); b.hidden = text == null; b.classList.toggle('busy', !!busy); $('.fr-t').textContent = text || ''; b.setAttribute('aria-label', label || text || '重新讀取'); },
    role(r, cached) { const own = r === 'owner'; el.dataset.owner = own ? '1' : '0'; $('.tb-b span').textContent = own ? 'Shawn' : '後台'; if (!cached) LS.set('fm_role', r || null); }
  };
})();
