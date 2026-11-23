// 財報分析 /companies/、/companies/<slug>/（英文 /en/companies/…），由 tool/seo_pages.js 呼叫。
// 名單、拆分方式與白話說明：content/companies.json；SEC 申報的數字：data/latest/companies.json（tool/fetch_companies.js）；
// 台積電、沙烏地阿美的數字在 content/companies.json 的 manual。
// 原則：會隨季度變的數字全部從資料算出來並標明期間與來源（品質準則第 4 條）；文字說明只寫結構，不寫會過期的數字；
// 拆分項目加總和總營收差超過 3% 的圖不顯示（代表公司改了分類，要更新 content/companies.json）。
'use strict';
const fs = require('fs');
const path = require('path');
const CH = require('./company_charts');

const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

module.exports = function buildCompanyPages(o) {
  const { ROOT, write, head, esc, crumbs, SITE, today, corpus, hit, issueRow, dateText } = o;
  let content, data;
  try { content = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'companies.json'), 'utf8')); } catch (e) { return; }
  try { data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'latest', 'companies.json'), 'utf8')); } catch (e) { data = { companies: {} }; }

  // ---------- 合併：每家公司一份統一格式的數字 ----------
  const list = [];
  for (const c of content.companies) {
    let d;
    if (c.source === 'manual') {
      const m = c.manual;
      d = Object.assign({}, m, { views: m.views.map(v => ({ title: v.title, note: v.note, pct: !!v.pct, sumOnly: true,
        rows: v.members.map(x => ({ zh: x[1], en: x[2], rev: x[3], op: x[4] == null ? null : x[4] })) })) });
    } else {
      const s = (data.companies || {})[c.slug];
      if (!s) { console.log('company_pages: 沒有 ' + c.slug + ' 的資料，略過'); continue; }
      d = Object.assign({}, s, { sources: [{ name: { zh: 'SEC 申報文件（' + s.form + '）', en: 'SEC filing (' + s.form + ')' }, url: s.url }],
        views: (c.views || []).map(v => ({ title: v.title, note: v.note,
          rows: v.members.map(x => { const r = s.dims[x[0]] || {}; return { zh: x[1], en: x[2], rev: r.rev, op: r.op == null ? null : r.op }; }) })) });
      // 拆分檢查：項目要齊、加總和總營收差不超過 3%
      d.views = d.views.filter(v => {
        const miss = v.rows.filter(r => r.rev == null);
        const sum = v.rows.reduce((a, r) => a + (r.rev || 0), 0);
        const ok = !miss.length && Math.abs(sum / s.is.revenue - 1) <= 0.03;
        if (!ok) console.log('company_pages: ' + c.slug + ' 的「' + v.title.zh + '」不顯示（缺 ' + miss.length + ' 項，加總 ' + (sum / s.is.revenue * 100).toFixed(1) + '%）');
        return ok;
      });
    }
    if (!d.is || !d.is.revenue || d.is.net == null) continue;
    list.push({ c, d });
  }
  if (!list.length) return;

  // ---------- 格式 ----------
  const n = (v, k) => Number(v).toLocaleString('en-US', { minimumFractionDigits: k, maximumFractionDigits: k });
  // 金額：中文用億、兆；英文用 B、T
  const money = (v, cur, en) => {
    const neg = v < 0, a = Math.abs(v);
    if (en) {
      const pre = cur === 'TWD' ? 'NT$' : '$';
      const t = a >= 1e12 ? n(a / 1e12, 2) + 'T' : a >= 1e10 ? n(a / 1e9, 1) + 'B' : a >= 1e9 ? n(a / 1e9, 2) + 'B' : n(a / 1e6, 0) + 'M';
      return (neg ? '−' : '') + pre + t;
    }
    const yi = a / 1e8;
    const t = a >= 1e12 ? n(a / 1e12, 2) + ' 兆' : yi >= 100 ? n(yi, 0) + ' 億' : yi >= 1 ? n(yi, 1) + ' 億' : n(a / 1e4, 0) + ' 萬';
    return (neg ? '負 ' : '') + (cur === 'TWD' ? '新台幣 ' + t + '元' : t + '美元');
  };
  const pct = (v, k) => n(v, k == null ? 1 : k) + '%';
  const sgn = v => (v >= 0 ? '+' : '−') + n(Math.abs(v), 1);
  const ym = s => { const t = new Date(Date.parse(s)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 }; };
  // 期間一律寫日曆月份（各公司財年不同，寫月份最不會誤會）
  const span = (start, end, en) => {
    const a = ym(new Date(Date.parse(start) + 5 * 864e5).toISOString()), b = ym(new Date(Date.parse(end) - 5 * 864e5).toISOString());
    if (en) return a.y === b.y ? MON_EN[a.m - 1] + '–' + MON_EN[b.m - 1] + ' ' + b.y : MON_EN[a.m - 1] + ' ' + a.y + '–' + MON_EN[b.m - 1] + ' ' + b.y;
    return a.y === b.y ? b.y + ' 年 ' + a.m + '–' + b.m + ' 月' : a.y + ' 年 ' + a.m + ' 月至 ' + b.y + ' 年 ' + b.m + ' 月';
  };
  const fiscal = (d, en) => {
    if (!d.fy || !d.fp) return '';
    if (d.fp === 'FY') return en ? ' (fiscal year ' + d.fy + ')' : '（' + d.fy + ' 財年全年）';
    const q = d.fp.replace('Q', '');
    return en ? ' (fiscal Q' + q + ' ' + d.fy + ')' : '（' + d.fy + ' 財年第 ' + q + ' 季）';
  };
  const periodLabel = (c, d, en) => d.label ? d.label[en ? 'en' : 'zh'] : span(d.period.start, d.period.end, en) + (c.fy_note ? fiscal(d, en) : '');
  const lenWord = (d, en) => d.period.days > 300 ? (en ? 'full year' : '全年') : (en ? 'quarter' : '單季');
  const nameOf = (c, en) => c.name[en ? 'en' : 'zh'];
  const short = (c, en) => nameOf(c, en).replace(/[（(].*$/, '').trim();
  const term = (d, k, en, dflt) => (d.terms && d.terms[k] && d.terms[k][en ? 'en' : 'zh']) || dflt;
  const sumRev = v => v.rows.reduce((a, r) => a + (r.rev || 0), 0);
  const top = v => v.rows.slice().sort((a, b) => b.rev - a.rev)[0];

  // ---------- 元件 ----------
  const bar = (share, strong) => '<div style="height:8px;border-radius:4px;background:var(--hair);margin-top:6px;overflow:hidden"><div style="height:100%;width:' + Math.max(0, Math.min(100, share)).toFixed(1)
    + '%;background:var(--hi);border-radius:4px;opacity:' + (strong ? 1 : 0.75) + '"></div></div>';
  const row = (label, right, share, sub, strong) => '<div style="padding:12px 18px;border-top:1px solid var(--hair)"><div style="display:flex;gap:12px;align-items:baseline;justify-content:space-between">'
    + '<span style="font-weight:' + (strong ? 800 : 600) + ';min-width:0">' + label + '</span><span style="flex:none;font-weight:800;font-variant-numeric:tabular-nums">' + right + '</span></div>'
    + bar(share, strong) + (sub ? '<div class="muted" style="font-size:13px;margin-top:6px">' + sub + '</div>' : '') + '</div>';
  const box = inner => '<div class="glass rise d1" style="padding:4px 0;overflow:hidden">' + inner + '</div>';
  const note = t => '<p class="muted" style="font-size:13px;margin:10px 6px 0">' + t + '</p>';

  // 營收拆分（柱狀圖＋清單）：每項的比重、金額；有部門利潤就在清單寫營業利益與利潤率。超過 6 項時後面併成「其他」
  const shortName = (t, en) => en ? t.replace(/\s*\(.*\)\s*$/, '') : t.replace(/（.*）$/, '');
  const viewRows = (v, en) => CH.fold(v.rows.map(r => ({ name: en ? r.en : r.zh, short: shortName(en ? r.en : r.zh, en), v: r.rev, op: r.op })), en);
  const viewHTML = (v, d, en) => {
    const total = sumRev(v), rows = v.rows.slice().sort((a, b) => b.rev - a.rev);
    const hasOp = rows.some(r => r.op != null);
    let lead = '';
    if (hasOp) {
      const pos = rows.filter(r => r.op > 0), opSum = pos.reduce((a, r) => a + r.op, 0);
      const best = pos.slice().sort((a, b) => b.op - a.op)[0];
      if (best && opSum > 0) {
        const rs = best.rev / total * 100, ps = best.op / opSum * 100;
        if (ps - rs >= 10) lead = en ? esc(shortName(best.en, true)) + ' brings in ' + pct(rs, 0) + ' of revenue but ' + pct(ps, 0) + ' of segment operating profit.'
          : esc(shortName(best.zh, false)) + '的營收佔 ' + pct(rs, 0) + '，卻貢獻 ' + pct(ps, 0) + ' 的部門營業利益';
      }
    }
    const cr = viewRows(v, en).map(r => {
      let sub = '';
      if (r.items) sub = r.items.map(x => x.short).join(en ? ', ' : '、');
      else if (r.op != null) sub = r.op < 0 ? (en ? 'Operating loss ' + money(-r.op, d.cur, en) : '營業虧損 ' + money(-r.op, d.cur, en))
        : (en ? 'Operating profit ' + money(r.op, d.cur, en) + ', margin ' + pct(r.op / r.v * 100, 0) : '營業利益 ' + money(r.op, d.cur, en) + '，利潤率 ' + pct(r.op / r.v * 100, 0));
      return Object.assign(r, { sub });
    });
    return '<h3 style="font-size:16px;margin:18px 6px 8px">' + esc(v.title[en ? 'en' : 'zh']) + '</h3>'
      + (lead ? '<p style="margin:0 6px 10px;color:var(--ink2)">' + lead + '</p>' : '')
      + '<div class="glass rise d1 cc" style="padding:4px 0;overflow:hidden">' + CH.columns(cr, v.pct ? null : r => money(r.v, d.cur, en)) + '</div>'
      + (v.note ? note(esc(v.note[en ? 'en' : 'zh'])) : '');
  };

  // 金流圖：左邊營收來源（第一張拆分或 index_view，依比例畫到總營收），右邊錢的去向。
  // 右邊依序是淨利、稅與其他（營業利益減淨利）、營業費用、營業成本；有負數（業外收益大於稅、其他營業收益）就改用較簡單的分法；
  // 虧損或分不出來就不畫，改用原本的文字清單
  const flowChart = (c, d, en) => {
    const I = d.is, R = I.revenue;
    if (!(I.net > 0) || !(I.op > 0)) return '';
    const v = d.views[c.index_view || 0] || d.views[0];
    if (!v) return '';
    const cur = d.cur, amt = x => money(x, cur, en), share = x => pct(x / R * 100, 0);
    const T = k => ({ net: en ? 'Net income' : '淨利', cost: term(d, 'cost', en, en ? 'Cost of revenue' : '營業成本'),
      opex: en ? 'Operating expenses' : '營業費用', taxo: en ? 'Tax and other' : '稅與其他', op: en ? 'Operating profit' : '營業利益', costs: en ? 'Costs and expenses' : '成本與費用' }[k]);
    const short = t => t.replace(/（.*）$/, '').replace(/\s*\(.*\)\s*$/, '').replace(/^./, x => x.toUpperCase());
    const node = (k, x, color, strong) => ({ k, v: x, c: color, label: short(T(k)), label2: amt(x) + (strong ? (en ? ' · ' : '・') + share(x) : '') });
    let right = null;
    const opex = I.cost != null ? R - I.cost - I.op : null, taxo = I.op - I.net;
    if (I.cost != null && opex > 0 && taxo > 0) right = [node('net', I.net, 'var(--profit)', true), node('taxo', taxo, 'var(--c0)'), node('opex', opex, 'var(--c2)'), node('cost', I.cost, 'var(--cost)')];
    else if (I.cost != null && opex > 0) right = [node('op', I.op, 'var(--profit)', true), node('opex', opex, 'var(--c2)'), node('cost', I.cost, 'var(--cost)')];
    else if (I.cost != null && R - I.cost - I.net > 0) right = [node('net', I.net, 'var(--profit)', true), node('taxo', R - I.cost - I.net, 'var(--c0)'), node('cost', I.cost, 'var(--cost)')];
    else if (R - I.op > 0) right = [node('op', I.op, 'var(--profit)', true), node('costs', R - I.op, 'var(--cost)')];
    if (!right) return '';
    const rows = viewRows(v, en), vs = rows.reduce((a, r) => a + r.v, 0);
    const left = rows.map(r => ({ v: r.v / vs * R, c: r.c, label: r.short, label2: pct(r.v / vs * 100, 0) }));
    const svg = CH.sankey(left, { label: (en ? 'Revenue ' : '營收 ') + amt(R), label2: periodLabel(c, d, en).replace(/[（(].*$/, '').trim() }, right,
      { h: Math.max(340, 74 * Math.max(left.length, right.length)), aria: (en ? 'Revenue sources and where the money goes: ' : '營收來源與去向：') + right.map(x => x.label + ' ' + x.label2).join(en ? ', ' : '、') });
    const per = x => n(x / R * 100, 1);
    const hasNet = right[0].k === 'net';
    const sum = hasNet
      ? (en ? 'Of every ' + (cur === 'TWD' ? 'NT$100' : '$100') + ' of revenue, ' + per(I.net) + ' is left as net income' + (I.rnd ? '; R&D takes ' + per(I.rnd) : '') + '.'
        : (cur === 'TWD' ? '每新台幣 100 元' : '每 100 美元') + '的營收，最後剩下 ' + per(I.net) + (cur === 'TWD' ? ' 元' : ' 美元') + '的淨利' + (I.rnd ? '；其中研發花掉 ' + per(I.rnd) + (cur === 'TWD' ? ' 元' : ' 美元') : ''))
      : (en ? 'Operating profit is ' + per(I.op) + ' of every 100 of revenue; net income, after tax and non-operating items, is ' + amt(I.net) + '.'
        : '每 100 元營收的營業利益是 ' + per(I.op) + '；加計稅與業外收支後，淨利 ' + amt(I.net));
    return '<h2 class="sub-h">' + (en ? 'Where the money comes from and goes' : '錢從哪裡來、到哪裡去') + '</h2>'
      + '<p style="margin:0 6px 10px;color:var(--ink2)">' + esc(sum) + '</p>'
      + '<div class="glass rise d1 cc" style="padding:14px 12px 4px">' + svg + '</div>'
      + note(esc(en ? 'Left: revenue ' + v.title.en.replace(/^By /, 'by ').toLowerCase() + ', as a share of revenue. Right: where that money went. Figures for ' + periodLabel(c, d, true) + '.'
        : '左邊是營收來源（' + v.title.zh + '的比重），右邊是這些錢的去向；期間：' + periodLabel(c, d, false)));
  };

  // 每 100 元營收的去向
  const flowHTML = (d, en) => {
    const I = d.is, R = I.revenue, per = v => v / R * 100;
    const items = [];
    const opex = I.op != null ? R - (I.cost || 0) - I.op : null;
    if (I.cost != null && I.op != null) items.push([term(d, 'cost', en, en ? 'Cost of revenue' : '營業成本'), per(I.cost), en ? 'Making or buying what was sold' : '生產或取得所賣的產品與服務']);
    else if (I.op != null) items.push([en ? 'Costs and expenses' : '成本與費用', per(R - I.op), '']);
    if (I.cost != null && opex != null) {
      if (opex >= 0) items.push([en ? 'Operating expenses' : '營業費用', per(opex), I.rnd ? (en ? 'Incl. R&D ' + n(per(I.rnd), 1) : '其中研發 ' + n(per(I.rnd), 1)) : (en ? 'Sales, admin, R&D and other running costs' : '銷售、管理、研發等營運費用')]);
      else items.push([en ? 'Other operating income' : '其他營業收益', per(opex), en ? 'Such as gains on selling assets; adds to profit' : '例如出售資產的利益，會增加利潤']);
    }
    if (I.tax != null) items.push([term(d, 'tax', en, en ? 'Income tax' : '所得稅'), per(I.tax), '']);
    if (I.op != null && I.tax != null) {
      const other = per(I.net - I.op + I.tax);
      if (Math.abs(other) >= 0.05) items.push([other > 0 ? (en ? 'Non-operating gains' : '業外收益') : (en ? 'Non-operating losses' : '業外損失'), -other,
        en ? 'Interest, investment gains and losses, and other items' : '利息、投資損益等本業以外的項目' + (other > 0 ? '，會增加淨利' : '')]);
    }
    const rows = items.map(x => {
      const neg = x[1] < 0;
      return row(esc(x[0]), neg ? '+' + n(-x[1], 1) : n(x[1], 1), Math.abs(x[1]), esc(x[2]), false);
    }).join('') + row(esc(term(d, 'net', en, en ? 'Net income' : '淨利')), n(per(I.net), 1), Math.max(0, per(I.net)), en ? 'What is left for shareholders' : '最後留給股東的部分', true);
    const cur = d.cur === 'TWD' ? (en ? 'NT$100' : '每新台幣 100 元') : (en ? '$100' : '每 100 美元');
    return '<p style="margin:0 6px 10px;color:var(--ink2)">' + (en ? 'For every ' + cur + ' of revenue, ' + n(per(I.net), 1) + ' ended up as net income.'
      : cur + '的營收，最後剩下 ' + n(per(I.net), 1) + (d.cur === 'TWD' ? ' 元' : ' 美元') + '的淨利') + '</p>' + box(rows);
  };

  // 季度營收長條圖（至少 4 季連續才畫）
  const trendHTML = (d, en) => {
    const q = d.quarters || [];
    if (q.length < 4) return '';
    const W = 640, H = 230, padT = 34, padB = 40, gap = 14, bw = (W - gap * (q.length - 1)) / q.length;
    const max = Math.max(...q.map(r => r[1]));
    const lab = (x, y, t, a, bold) => '<text x="' + x.toFixed(1) + '" y="' + y + '" text-anchor="' + a + '" style="fill:var(--' + (bold ? 'ink' : 'muted') + ');font-size:20px' + (bold ? ';font-weight:700' : '') + '">' + esc(t) + '</text>';
    const bars = q.map((r, i) => {
      const h = (H - padT - padB) * r[1] / max, x = i * (bw + gap), y = H - padB - h;
      const t = ym(r[0]), last = i === q.length - 1;
      const v = en ? money(r[1], d.cur, true).replace(/^NT\$|^\$/, '') : n(r[1] / 1e8, 0);
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="6" style="fill:var(--hi);opacity:' + (last ? 1 : 0.55) + '"/>'
        + lab(x + bw / 2, y - 8, v, 'middle', last) + lab(x + bw / 2, H - 12, String(t.y).slice(2) + '/' + t.m, 'middle', false);
    }).join('');
    const unit = en ? (d.cur === 'TWD' ? 'NT$' : 'US$') : (d.cur === 'TWD' ? '新台幣億元' : '億美元');
    return '<h2 class="sub-h">' + (en ? 'Revenue by quarter' : '每季營收') + '</h2><div class="glass rise d1" style="padding:16px 14px 8px">'
      + '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc((en ? 'Quarterly revenue, ' : '每季營收，') + unit) + '" style="display:block;max-width:100%">' + bars + '</svg></div>'
      + note(en ? 'Each bar is one quarter, labeled by the year and month it ended (' + unit + ').' : '每一根是一季，下方是那一季結束的年／月（單位：' + unit + '）');
  };

  // 資產負債與現金流
  const bsHTML = (c, d, en) => {
    const B = d.bs || {};
    if (!B.assets || B.liabilities == null) return '';
    const lr = B.liabilities / B.assets * 100;
    let h = '<h2 class="sub-h">' + (en ? 'What it owns and owes' : '家底：資產與負債') + '</h2>'
      + box(row(en ? 'Total assets' : '總資產', money(B.assets, d.cur, en), 100, en ? 'Everything the company owns, as of ' + dateText(B.date, true) : '公司擁有的一切，' + dateText(B.date, false) + ' 的數字', true)
        + row(en ? 'Liabilities' : '負債', money(B.liabilities, d.cur, en), lr, en ? pct(lr, 0) + ' of assets: money owed to lenders, suppliers and others' : '佔資產 ' + pct(lr, 0) + '：欠銀行、供應商等的錢', false)
        + row(en ? 'Shareholders\' equity' : '股東權益', money(B.assets - B.liabilities, d.cur, en), 100 - lr, en ? 'What would belong to shareholders after paying everything back' : '還清負債後屬於股東的部分', false)
        + (B.cash ? row(en ? 'Cash and equivalents' : '現金', money(B.cash, d.cur, en), B.cash / B.assets * 100, '', false) : ''));
    const F = d.cf;
    if (F && F.ocf) {
      const lbl = span(F.start, F.end, en);
      const ratio = F.capex ? F.capex / F.ocf * 100 : null;
      h += '<h2 class="sub-h">' + (en ? 'Cash it generates and invests' : '賺進的現金與投資') + '</h2>'
        + box(row(en ? 'Operating cash flow' : '營業現金流', money(F.ocf, d.cur, en), 100, en ? 'Cash brought in by the business, ' + lbl : '本業實際收進的現金，' + lbl, true)
          + (F.capex ? row(en ? 'Capital spending' : '資本支出', money(F.capex, d.cur, en), Math.min(100, ratio), en ? 'Spent on long-term assets such as buildings, equipment and data centers: ' + pct(ratio, 0) + ' of operating cash flow'
            : '花在廠房、設備、資料中心等長期資產，相當於營業現金流的 ' + pct(ratio, 0), false) : ''))
        + (F.capex ? note(en ? 'What is capital spending? <a href="/en/learn/capex/">Read the explainer</a>' : '資本支出是什麼？<a href="/learn/capex/">看名詞解釋</a>') : '');
    }
    return h;
  };

  // 最近一期的重點數字
  const factHTML = (c, d, en) => {
    const I = d.is, P = d.is_prev || {};
    const yoy = P.revenue ? (I.revenue / P.revenue - 1) * 100 : null;
    const margin = I.net / I.revenue * 100;
    const usdNote = d.cur === 'TWD' ? (en ? 'About ' + money(I.revenue / d.fx, 'USD', true) + '. ' : '約 ' + money(I.revenue / d.fx, 'USD', false) + '；') : '';
    const line1 = yoy == null ? '' : (en ? (yoy >= 0 ? 'Up ' : 'Down ') + pct(Math.abs(yoy)) + ' from a year earlier. ' : '比去年同期' + (yoy >= 0 ? '增加 ' : '減少 ') + pct(Math.abs(yoy)) + '；');
    const line2 = en ? 'Net income ' + money(I.net, d.cur, true) + ', net margin ' + pct(margin) + '.' : term(d, 'net', en, '淨利') + ' ' + money(I.net, d.cur, false) + '，淨利率 ' + pct(margin);
    const src = (d.sources || []).map(s => '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name[en ? 'en' : 'zh']) + '</a>').join(en ? ', ' : '、');
    const filed = d.filed ? (en ? 'published ' + dateText(d.filed, true) : dateText(d.filed, false) + ' 公布') : '';
    return '<div class="glass fact rise d1"><small>' + (en ? 'Latest ' + lenWord(d, en) + ' revenue · ' : '最近一期' + lenWord(d, en) + '營收｜') + esc(periodLabel(c, d, en)) + '</small>'
      + '<b>' + money(I.revenue, d.cur, en) + '</b><span>' + esc(usdNote + line1 + line2) + '</span>'
      + '<span style="display:block;margin-top:4px">' + (en ? 'Source: ' : '資料來源：') + src + (filed ? (en ? ', ' : '，') + filed : '') + '</span></div>';
  };

  // ---------- 單一公司頁 ----------
  const T = {
    zh: { idx: '財報分析', home: '早上五分鐘', structure: '營收從哪裡來', points: '看懂這家公司的三個重點', others: '其他公司', mention: n => '近期提到' + n + '的日報', related: '相關頁面',
      note: '數字取自公司最新一期財報，每季財報公布後更新；內容為一般性說明，不構成投資建議', cta: ['每天五分鐘，看懂財經新聞', '每天早上送達，完全免費'] },
    en: { idx: 'Financials', home: 'FiveMinute Daily', structure: 'Where the revenue comes from', points: 'Three things to know', others: 'Other companies', mention: n => 'Recent issues that mention ' + n, related: 'Related pages',
      note: 'Figures come from each company\'s latest financial report and are updated after every quarterly report. General information only, not investment advice.', cta: ['Understand the market news in five minutes a day', 'Free, in your inbox every morning.'] },
  };
  const words = (c, en) => (c.words && c.words[en ? 'en' : 'zh']) || (en ? [short(c, true)] : [short(c, false), short(c, true)]);
  for (const lang of ['zh', 'en']) {
    const en = lang === 'en', base = en ? '/en' : '', L = T[lang];
    for (const { c, d } of list) {
      const p = '/companies/' + c.slug + '/', nm = nameOf(c, en), tk = c.ticker;
      const h1 = en ? nm + ' (' + tk + ') explained' : nm + '（' + tk + '）財報分析';
      const title = en ? nm + ' (' + tk + ') financials explained: where the money comes from | FiveMinute Daily'
        : nm + '（' + tk + '）財報分析：營收從哪裡來、每 100 元剩多少｜早上五分鐘';
      const firstView = d.views[0];
      const desc = en ? 'How ' + short(c, true) + ' makes money, in plain English: revenue by ' + (firstView ? firstView.title.en.replace(/^By /, '') : 'segment') + ', profit by segment, where each dollar goes, balance sheet and cash flow, from the latest quarterly report.'
        : short(c, false) + '靠什麼賺錢？以白話解析最新一期財報：營收來源、各部門利潤、每 100 元營收的去向、資產負債與現金流，每季更新';
      const mentions = corpus[lang].filter(i => hit(i.text, words(c, en), en)).slice(0, 5).map(i => i.x);
      const others = list.filter(x => x.c !== c).map(x => '<a class="btn ghost small" href="' + base + '/companies/' + x.c.slug + '/">' + esc(short(x.c, en)) + '</a>').join('');
      const rel = c.related_page ? '<a class="btn ghost small" href="' + base + c.related_page.path + '">' + esc(c.related_page[lang]) + '</a>' : '';
      const fyNote = c.fy_note ? note(esc(c.fy_note[lang])) : '';
      const html = head([L.idx, base + '/companies/'], h1, c.one[lang])
        + factHTML(c, d, en) + fyNote + (d.fx_note ? note(esc(d.fx_note[lang])) : '')
        + CH.COLORS + flowChart(c, d, en)
        + (d.views.length ? '<h2 class="sub-h">' + L.structure + '</h2>' + d.views.map(v => viewHTML(v, d, en)).join('')
          + (d.views.some(v => v.rows.some(r => r.op != null)) ? note(en ? 'Segment operating profit is before head-office costs that are not assigned to any segment, so it does not add up exactly to the company total.' : '部門營業利益未扣除沒有分配到部門的總部費用，加總不一定等於公司整體的營業利益') : '') : '')
        + (flowChart(c, d, en) ? '' : '<h2 class="sub-h">' + (en ? 'Where each ' + (d.cur === 'TWD' ? 'NT$100' : '$100') + ' of revenue goes' : (d.cur === 'TWD' ? '每新台幣 100 元' : '每 100 美元') + '營收的去向') + '</h2>' + flowHTML(d, en)
          + note(en ? 'Figures for ' + periodLabel(c, d, true) + '.' : '期間：' + periodLabel(c, d, false)))
        + trendHTML(d, en) + bsHTML(c, d, en)
        + '<h2 class="sub-h">' + L.points + '</h2><div class="glass faq rise d1" style="padding:8px 4px">'
        + c.points[lang].map(x => '<div style="padding:14px 22px;border-top:1px solid var(--hair)"><h3 style="font-size:18px;margin:6px 0 8px">' + esc(x[0]) + '</h3><p style="margin:0 0 8px;color:var(--ink2)">' + esc(x[1]) + '</p></div>').join('') + '</div>'
        + (mentions.length ? '<h2 class="sub-h">' + L.mention(short(c, en)) + '</h2><div class="glass list">' + mentions.map(x => issueRow(x, en)).join('') + '</div>' : '')
        + '<h2 class="sub-h">' + (rel ? L.related : L.others) + '</h2><div class="row" style="margin-top:0;flex-wrap:wrap">' + rel + others + '</div>'
        + '<p class="muted" style="font-size:13px;margin:22px 6px 0">' + L.note + '</p>';
      write(lang, { path: p, both: true, title, desc, html, cta: L.cta, ld: [
        { '@context': 'https://schema.org', '@type': 'Corporation', name: short(c, true), tickerSymbol: tk, url: SITE + base + p },
        crumbs([[L.home, base + '/'], [L.idx, base + '/companies/'], [nm, base + p]])] });
    }

    // ---------- 總表 /companies/ ----------
    const asof = content.asof;
    const rows = list.slice().sort((a, b) => a.c.rank - b.c.rank).map(({ c, d }) => {
      const v = d.views[c.index_view || 0] || d.views[0], t = v ? top(v) : null;
      const topTxt = t ? (en ? 'Top source: ' + t.en.replace(/\s*\(.*\)$/, '') + ' ' + pct(v.pct ? t.rev : t.rev / sumRev(v) * 100, 0) : '最大來源：' + t.zh.replace(/（.*）$/, '') + ' ' + pct(v.pct ? t.rev : t.rev / sumRev(v) * 100, 0)) : '';
      const margin = pct(d.is.net / d.is.revenue * 100, 0);
      const sub = en ? 'Market value ' + money(c.cap, 'USD', true) + ' · Net margin ' + margin : '市值 ' + money(c.cap, 'USD', false) + '｜淨利率 ' + margin;
      return '<a class="issue-row" href="' + base + '/companies/' + c.slug + '/"><div class="dbox"><small>' + (en ? 'NO.' : '第') + '</small><b>' + c.rank + '</b></div>'
        + '<div class="t">' + esc(nameOf(c, en)) + ' <span class="muted" style="font-weight:600;font-size:13px">' + esc(c.ticker) + '</span><small style="display:block">' + esc(sub) + (topTxt ? '<br>' + esc(topTxt) : '') + '</small></div><span class="go">›</span></a>';
    }).join('');
    const src = '<a href="' + esc(content.rank_source.url) + '" target="_blank" rel="noopener">' + esc(content.rank_source.name) + '</a>';
    const html = head(null, en ? 'The world\'s 10 largest companies, explained' : '全球市值前 10 大公司，靠什麼賺錢',
      en ? 'How each of the world\'s most valuable companies makes money, read from its latest financial report: where revenue comes from, which businesses earn the profit, and what is left at the end.'
        : '從最新一期財報看懂全球市值最大的公司：營收從哪裡來、哪個事業最賺錢、每 100 元營收最後剩多少')
      + '<div class="glass list rise d1">' + rows + '</div>'
      + note(en ? 'Ranked by market value on ' + dateText(asof, true) + ' (source: ' + src + '). Net margin is for each company\'s latest reported period.'
        : '依 ' + dateText(asof, false) + ' 的市值排名（來源：' + src + '）；淨利率是各公司最近一期財報的數字')
      + '<h2 class="sub-h">' + (en ? 'How these pages work' : '資料怎麼來') + '</h2><div class="glass faq rise d1" style="padding:8px 4px">'
      + (en ? [['Where do the numbers come from?', 'US-listed companies file quarterly reports (10-Q) and annual reports (10-K) with the US Securities and Exchange Commission. These pages read the figures straight from those filings and update automatically after each new one. TSMC and Saudi Aramco do not file quarterly reports with the SEC, so their figures come from their own quarterly reports.'],
        ['Why do the periods differ?', 'Companies close their books at different times, and some use fiscal years that do not match the calendar. Each page shows the calendar months its figures cover.'],
        ['Is this investment advice?', 'No. These pages explain how each business is structured. They do not say whether a stock is worth buying or selling.']]
        : [['數字從哪裡來', '美國上市公司每季要向美國證券交易委員會（SEC）申報季報（10-Q）、每年申報年報（10-K），這些頁面直接讀取申報文件裡的數字，新財報公布後自動更新；台積電與沙烏地阿美沒有向 SEC 申報季報，數字取自公司自己的季報'],
          ['為什麼每家公司的期間不一樣', '各公司結算的時間不同，有些公司的財年也和日曆年不同，每一頁都會寫明數字涵蓋的月份'],
          ['這是投資建議嗎', '不是，這些頁面說明公司的事業結構與賺錢方式，不判斷股票該買或該賣']])
        .map(x => '<div style="padding:14px 22px;border-top:1px solid var(--hair)"><h3 style="font-size:18px;margin:6px 0 8px">' + esc(x[0]) + '</h3><p style="margin:0 0 8px;color:var(--ink2)">' + esc(x[1]) + '</p></div>').join('') + '</div>'
      + '<p class="muted" style="font-size:13px;margin:22px 6px 0">' + T[lang].note + '</p>';
    write(lang, { path: '/companies/', both: true,
      title: en ? 'The world\'s 10 largest companies explained: how Apple, NVIDIA and TSMC make money | FiveMinute Daily' : '全球市值前 10 大公司財報分析：蘋果、輝達、台積電靠什麼賺錢｜早上五分鐘',
      desc: en ? 'How the world\'s 10 most valuable companies make money, from their latest financial reports: revenue sources, profit by business, costs, balance sheet and cash flow, in plain English.'
        : '全球市值前 10 大公司靠什麼賺錢？以白話解析最新一期財報：營收來源、各事業利潤、成本結構、資產負債與現金流，每季更新',
      html, cta: T[lang].cta, ld: [
        { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: list.slice().sort((a, b) => a.c.rank - b.c.rank).map(({ c }) => ({ '@type': 'ListItem', position: c.rank, url: SITE + base + '/companies/' + c.slug + '/', name: nameOf(c, en) })) },
        crumbs([[T[lang].home, base + '/'], [T[lang].idx, base + '/companies/']])] });
  }
};
