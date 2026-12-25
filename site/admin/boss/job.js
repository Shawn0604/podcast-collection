// 求職的計算（2026-12-24）：分類、等多久、每週一個建議。畫面在 index.html，測試在 tools/test_job.js
// 為什麼獨立一檔：同一套算法之後給助手用，兩邊數字才會一樣。沒有資料能證明的話不要寫進建議
(function (root) {
  const no = t => /未|拒/.test(t || ''), yes = t => /面試|回覆|錄取|offer/i.test(t || '') && !no(t);
  const blank = t => !t || /信中沒寫/.test(t);
  const CATS = [
    ['support', 'IT 支援', /\b(it|ict)\b.*\b(support|technician|officer|services?)\b|\btech(nical)? support\b|help ?desk|service ?desk|desktop|field (service|support)/i],
    ['system', '系統、網路', /system|network|security|cyber|infrastructure|devops|cloud|active directory|server|\badmin(istrator)?\b/i],
    ['dev', '分析、開發', /analyst|\btest|develop|software|\bdata\b|engineer|programmer|\bqa\b/i]];
  const catOf = t => blank(t) ? 'none' : (CATS.find(c => c[2].test(t)) || ['other'])[0];
  const NAME = Object.assign({ other: '其他', none: '沒寫職位' }, Object.fromEntries(CATS.map(c => [c[0], c[1]])));
  const part = t => /part[- ]?time|casual|\d?\.\d+ ?fte/i.test(t || '');
  const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const WANT = 'support', RECENT = 20, OLD = 14, END = 30;  // 要找的是 IT 支援兼職；建議看最近 20 封，才會跟著你的調整變

  const rel = n => n <= 0 ? '今天' : n === 1 ? '昨天' : n === 2 ? '前天' : n + ' 天前';

  // 標題講最近真的發生的事，沒有新消息就說幾天沒消息（12-25 使用者：「這樣很像網站寫死的」，原本永遠是「投了 N 封，還沒有人找你面試」）
  const FRESH = 3;
  function news(m, today) {
    const near = a => { const n = Math.min(...a); return a.length && n <= FRESH ? { n, c: a.filter(x => x === n).length } : null; };
    const sent = near(m.rows.map(r => Math.max(0, r.age))), rej = near(m.rej.filter(r => r.result).map(r => Math.max(0, gap(r.result, today))));
    const S = sent && { n: sent.n, t: '投了 ' + sent.c + ' 封' }, J = rej && { n: rej.n, t: '收到 ' + rej.c + ' 封拒絕信' };
    if (S && J) return S.n === J.n ? rel(S.n) + S.t + '，也' + J.t : [S, J].sort((a, b) => a.n - b.n).map(x => rel(x.n) + x.t).join('，');
    if (S || J) return rel((S || J).n) + (S || J).t;
    const quiet = Math.min(...m.rows.map(r => r.age), ...m.rej.filter(r => r.result).map(r => gap(r.result, today)));
    return quiet + ' 天沒有新消息，' + (m.wait.length ? m.wait.length + ' 封還在等' : '下次投遞是週六');
  }

  function advice(m, today) {
    const last = m.rows.slice(0, RECENT), n = last.length, k = c => last.filter(r => r.cat === c).length, want = k(WANT), pt = last.filter(r => part(r.title)).length;
    const hot = m.rows.filter(r => r.yes && r.age <= 14);
    if (hot.length) return { key: 'reply', title: '先回覆找你的 ' + hot.length + ' 家，投遞可以慢一點', why: hot.slice(0, 3).map(r => (blank(r.company) ? '信裡沒寫公司' : r.company) + '：' + r.status) };
    if (n < 5) return { key: 'start', title: '先投滿 10 封，才看得出哪一類有回覆', why: ['目前只有 ' + n + ' 封'] };
    if (want / n < 0.6) {
      const far = [['dev', k('dev')], ['system', k('system')], ['other', k('other')]].sort((a, b) => b[1] - a[1])[0];
      const w = (a, b) => { const x = m.rows.filter(r => r.age >= a && r.age < b); return [x.filter(r => r.cat === WANT).length, x.length]; }, now = w(0, 7), old = w(7, 14), newest = m.rows.find(r => r.cat === WANT);
      const sat = new Date(today + 'T12:00:00Z').getUTCDay() === 6;
      const own = newest ? '上一封是' + (newest.age > 2 ? ' ' : '') + rel(newest.age) + '投的 ' + newest.title.split('|')[0].trim() : '';
      return { key: 'focus', own, title: (sat ? '今天' : '這週六') + '先投 IT 支援兼職，最近投的 ' + n + ' 封裡這類只有 ' + want + ' 封', why: [
        now[1] && old[1] ? '近 7 天 ' + now[1] + ' 封裡有 ' + now[0] + ' 封，前 7 天 ' + old[1] + ' 封裡有 ' + old[0] + ' 封' : '',
        own || '到現在還沒投過這一類',
        far[1] ? '投最多的是' + NAME[far[0]] + '，' + far[1] + ' 封' + (pt ? '；寫明兼職或 Casual 的 ' + pt + ' 封' : '；沒有一封寫明兼職或 Casual') : ''].filter(Boolean) };
    }
    const c = m.cats.filter(x => x.n >= 5 && x.yes).sort((a, b) => b.yes / b.n - a.yes / a.n)[0];
    if (c) return { key: 'more', title: '多投「' + c.name + '」，這類最常有人回', why: [c.n + ' 封裡有 ' + c.yes + ' 封回覆'] };
    return { key: 'resume', title: '先別加量，改一版履歷再投', why: ['最近 ' + n + ' 封有 ' + want + ' 封投對了類型，還是沒有回覆', '方向對了還沒人找，下一個要看的是履歷和求職信'] };
  }

  // c＝/admin/api/career 的回傳，today＝墨爾本今天 YYYY-MM-DD，drop＝決定放掉的（keyOf）
  function jobModel(c, today, drop) {
    if (!c || !c.rows) return null;
    drop = drop || {};
    const rows = c.rows.map(r => Object.assign({}, r, { cat: catOf(r.title), age: gap(r.date, today), yes: yes(r.status), no: no(r.status), key: keyOf(r) })).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    // 自動收起（12-24）：信裡沒寫公司的過 14 天沒辦法追，其他的過 30 天不用再等；只是不列出來，之後 Gmail 收到回覆狀態一變就會回來
    const done = r => blank(r.company) ? r.age > OLD : r.age > END;
    rows.forEach(r => { r.auto = !r.yes && !r.no && !drop[r.key] && done(r); });
    const wait = rows.filter(r => !r.yes && !r.no && !drop[r.key] && !r.auto), rej = rows.filter(r => r.no), rep = rows.filter(r => r.yes), gone = rows.filter(r => !r.yes && !r.no && drop[r.key]);
    const took = rej.filter(r => r.result).map(r => gap(r.date, r.result)).filter(x => x >= 0);
    const m = { rows, total: rows.length, wait, rej, rep, gone, auto: rows.filter(r => r.auto), week: rows.filter(r => r.age < 7).length, lastWeek: rows.filter(r => r.age >= 7 && r.age < 14).length };
    m.took = took.length ? [Math.min(...took), Math.max(...took)] : null;
    m.cats = ['support', 'system', 'dev', 'other', 'none'].map(k => { const a = rows.filter(r => r.cat === k); return { k, name: NAME[k], n: a.length, no: a.filter(r => r.no).length, yes: a.filter(r => r.yes).length }; }).filter(x => x.n);
    m.ages = [wait.filter(r => r.age <= 7).length, wait.filter(r => r.age > 7 && r.age <= OLD).length, wait.filter(r => r.age > OLD).length];
    const old = wait.filter(r => r.age > OLD);
    m.stale = old;
    m.title = !rows.length ? '還沒有投遞紀錄' : rep.length ? '有 ' + rep.length + ' 家回覆你，' + (blank(rep[0].company) ? '最近一封是' + rel(rep[0].age) + '投的' : '最近的是 ' + rep[0].company) : news(m, today);
    const t = m.took, late = t && t[1];
    m.brief = rep.length ? '有 ' + rep.length + ' 家回覆你' : m.title;  // 給助手的：助手用外部的 AI，不能帶公司和職位（advice.own 也是只在畫面顯示的那一句）
    m.sub = rows.length ? '一共 ' + rows.length + ' 封，' + wait.length + ' 封還在等，' + rej.length + ' 封沒錄取' : '';
    const over = wait.filter(r => r.age > late).length;  // 之前的拒絕信最慢幾天到；等超過這個天數的有幾封
    m.late = !rep.length && took.length >= 5 && late <= 7 && over ? '之前的拒絕信最慢 ' + late + ' 天就到，現在有 ' + over + ' 封等得比這還久' : '';
    m.advice = advice(m, today);
    return m;
  }
  // 只存編號，不存公司名稱
  const keyOf = r => { let h = 2166136261; for (const c of [r.date, r.company || '', r.title || ''].join('|')) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return 'j' + h.toString(36).padStart(7, '0'); };
  // 追蹤信：短、禮貌、只問一件事；不寫沒把握的內容
  const MON = 'January February March April May June July August September October November December'.split(' ');
  const letter = r => 'Hi ' + (blank(r.company) || /private advertiser/i.test(r.company) ? 'there' : r.company.replace(/[\s,]+(pty\.?\s*)?(ltd|limited)\.?$/i, '') + ' team') + ',\n\nI applied for ' + (blank(r.title) ? 'a role with you' : 'the ' + r.title.split('|')[0].trim() + ' role') + ' on ' + Number(r.date.slice(8)) + ' ' + MON[Number(r.date.slice(5, 7)) - 1] + (r.channel && r.channel !== '其他' ? ' through ' + r.channel : '')
    + ' and wanted to check whether it is still open.\n\nI am still very interested, and happy to send anything else you need. If it has been filled, I would be glad to be considered for similar roles.\n\nKind regards,\nShawn Tsai';
  // 公司放假的時候不要叫人寄信：12/20 到 1/4
  const holiday = today => { const d = today.slice(5); return d >= '12-20' || d <= '01-04'; };
  // 每週投履歷（12-24 使用者：一週找一天投，多投一點，主動提醒我）：週六 15:00（墨爾本），排程在 Shawn 的電腦上，晚開機會補投
  // 從週六算起一封都沒投，週日、週一還會提醒；只看有沒有投遞紀錄，不猜原因
  function weekly(rows, today, hour) {
    const d = new Date(today + 'T12:00:00Z'), w = d.getUTCDay(), late = w === 0 || w === 1;
    const sat = new Date(d - (w + 1) % 7 * 864e5).toISOString().slice(0, 10);
    const n = (rows || []).filter(r => r.date === today).length, since = (rows || []).filter(r => r.date >= sat && r.date <= today).length;
    if (n) return { h: 15, n, st: 'ok' };
    if (w === 6) return { h: 15, n, st: hour < 15 ? 'wait' : 'going' };
    return late && !since ? { h: 15, n, st: 'miss' } : null;
  }
  root.FMJob = { weekly, letter, jobModel, catOf, part, blank, keyOf, holiday, NAME };
  if (typeof module !== 'undefined') module.exports = root.FMJob;
})(typeof window !== 'undefined' ? window : globalThis);
