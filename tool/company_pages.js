// 看懂公司 /companies/、/companies/<slug>/（英文 /en/companies/…），由 tool/seo_pages.js 呼叫。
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
  let stories = {};
  try { stories = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'company_stories.json'), 'utf8')).stories || {}; } catch (e) { stories = {}; }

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
  // 完整故事版：圖表上方一句「和故事的對照」
  const capHTML = t => t ? '<p class="st-cap">' + esc(t) + '</p>' : '';

  // 營收拆分（柱狀圖＋清單）：每項的比重、金額；有部門利潤就在清單寫營業利益與利潤率。超過 6 項時後面併成「其他」
  const shortName = (t, en) => en ? t.replace(/\s*\(.*\)\s*$/, '') : t.replace(/（.*）$/, '');
  const viewRows = (v, en) => CH.fold(v.rows.map(r => ({ name: en ? r.en : r.zh, short: shortName(en ? r.en : r.zh, en), v: r.rev, op: r.op })), en);
  const viewHTML = (v, d, en, cap) => {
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
    return '<h3 style="font-size:16px;margin:18px 6px 8px">' + esc(v.title[en ? 'en' : 'zh']) + '</h3>' + capHTML(cap)
      + (lead ? '<p style="margin:0 6px 10px;color:var(--ink2)">' + lead + '</p>' : '')
      + '<div class="glass rise d1 cc" style="padding:4px 0;overflow:hidden">' + CH.columns(cr, v.pct ? null : r => money(r.v, d.cur, en)) + '</div>'
      + (v.note ? note(esc(v.note[en ? 'en' : 'zh'])) : '');
  };

  // 金流圖：左邊營收來源（第一張拆分或 index_view，依比例畫到總營收），右邊錢的去向。
  // 右邊依序是淨利、稅與其他（營業利益減淨利）、營業費用、營業成本；有負數（業外收益大於稅、其他營業收益）就改用較簡單的分法；
  // 虧損或分不出來就不畫，改用原本的文字清單
  const flowChart = (c, d, en, cap) => {
    const I = d.is, R = I.revenue;
    if (!(I.net > 0) || !(I.op > 0)) return '';
    const v = d.views[c.index_view || 0] || d.views[0];
    if (!v) return '';
    const cur = d.cur, amt = x => money(x, cur, en), share = x => pct(x / R * 100, 0);
    const T = k => ({ net: en ? 'Net income' : '淨利', cost: term(d, 'cost', en, en ? 'Cost of revenue' : '營業成本'),
      opex: en ? 'Operating expenses' : '營業費用', taxo: en ? 'Tax and other' : '稅與其他', op: en ? 'Operating profit' : '營業利益', costs: en ? 'Costs and expenses' : '成本與費用' }[k]);
    const short = t => t.replace(/（.*）$/, '').replace(/\s*\(.*\)\s*$/, '').replace(/^./, x => x.toUpperCase());
    const node = (k, x, color, strong) => ({ k, v: x, c: color, label: short(T(k)), label2: amt(x).replace(/^新台幣 /, '') + (strong ? (en ? ' · ' : '・') + share(x) : '') });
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
      { h: Math.max(280, 50 * Math.max(left.length, right.length)), aria: (en ? 'Revenue sources and where the money goes: ' : '營收來源與去向：') + right.map(x => x.label + ' ' + x.label2).join(en ? ', ' : '、') });
    const per = x => n(x / R * 100, 1);
    const hasNet = right[0].k === 'net';
    const sum = hasNet
      ? (en ? 'Of every ' + (cur === 'TWD' ? 'NT$100' : '$100') + ' of revenue, ' + per(I.net) + ' is left as net income' + (I.rnd ? '; R&D takes ' + per(I.rnd) : '') + '.'
        : (cur === 'TWD' ? '每新台幣 100 元' : '每 100 美元') + '的營收，最後剩下 ' + per(I.net) + (cur === 'TWD' ? ' 元' : ' 美元') + '的淨利' + (I.rnd ? '；其中研發花掉 ' + per(I.rnd) + (cur === 'TWD' ? ' 元' : ' 美元') : ''))
      : (en ? 'Operating profit is ' + per(I.op) + ' of every 100 of revenue; net income, after tax and non-operating items, is ' + amt(I.net) + '.'
        : '每 100 元營收的營業利益是 ' + per(I.op) + '；加計稅與業外收支後，淨利 ' + amt(I.net));
    return '<h2 class="sub-h">' + (en ? 'Where the money comes from and goes' : '錢從哪裡來、到哪裡去') + '</h2>' + capHTML(cap)
      + '<p style="margin:0 6px 10px;color:var(--ink2)">' + esc(sum) + '</p>'
      + '<div class="glass rise d1 cc" style="padding:4px 16px">' + svg + '</div>'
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

  // 季度營收直條圖（至少 4 季連續才畫）；文字固定大小（tool/company_charts.js 的 bars）
  const trendHTML = (d, en) => {
    const q = d.quarters || [];
    if (q.length < 4) return '';
    const unit = en ? (d.cur === 'TWD' ? 'NT$ billions' : 'US$ billions') : (d.cur === 'TWD' ? '新台幣億元' : '億美元');
    const rows = q.map((r, i) => {
      const t = ym(r[0]);
      return { v: r[1], strong: i === q.length - 1, label: String(t.y).slice(2) + '/' + t.m,
        value: en ? n(r[1] / 1e9, r[1] >= 1e12 ? 0 : 1) : n(r[1] / 1e8, 0) };
    });
    return '<h2 class="sub-h">' + (en ? 'Revenue by quarter' : '每季營收') + '</h2><div class="glass rise d1" style="padding:22px 16px 14px">'
      + CH.bars(rows, (en ? 'Quarterly revenue, ' : '每季營收，') + unit + '：' + rows.map(r => r.label + ' ' + r.value).join(en ? ', ' : '、')) + '</div>'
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

  // ---------- 完整故事版（content/company_stories.json）----------
  // 故事、護城河、風險、關鍵人物、每季看什麼、精選影片與書；影片先顯示縮圖，讀者點了才載入 YouTube（site/index.html 的 [data-yt]）
  const STORY_CSS = '<style>'
    + '.st-top{padding:20px 24px 16px;margin-bottom:14px}.st-top small{display:block;color:var(--muted);font-size:13px;font-weight:700;letter-spacing:.02em}'
    + '.st-top ul{margin:10px 0 0;padding:0;list-style:none}.st-top li{position:relative;padding:8px 0 8px 26px;border-top:1px solid var(--hair);color:var(--ink)}.st-top li:first-child{border-top:0}'
    + '.st-top li::before{content:"";position:absolute;left:4px;top:17px;width:9px;height:9px;border-radius:50%;background:var(--hi)}'
    + '.st-yr{display:inline-block;font-size:12px;font-weight:800;letter-spacing:.04em;color:var(--hi);font-variant-numeric:tabular-nums}'
    + '.st-tabs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 0 12px;padding:2px 2px 4px}.st-tabs::-webkit-scrollbar{display:none}'
    + '.st-tab{flex:none;font:inherit;font-size:14px;font-weight:700;color:var(--ink2);background:var(--glass);border:1px solid var(--edge);border-radius:14px;padding:0 14px;cursor:pointer;line-height:1.2;min-height:44px;white-space:nowrap}'
    + '.st-tab small{display:inline;margin-right:6px;font-size:inherit;font-weight:600;color:var(--muted);font-variant-numeric:tabular-nums}'
    + '.st-tab[aria-current]{background:var(--on);color:var(--on-fg);border-color:var(--on)}.st-tab[aria-current] small{color:var(--on-fg)}'
    + '.st-tab:focus{outline:none}.st-tab:focus-visible{outline:2px solid var(--hi);outline-offset:2px}'
    + '.st-pages{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding:0;overscroll-behavior-x:contain}.st-pages::-webkit-scrollbar{display:none}'
    + '.st-pages:focus{outline:none}.st-pages:focus-visible{outline:2px solid var(--hi);outline-offset:2px}'
    + '.st-page{flex:0 0 100%;min-width:0;scroll-snap-align:start;scroll-snap-stop:always;box-sizing:border-box;padding:26px 30px 24px}'
    + '@media (max-width:560px){.st-page{padding:22px 20px 20px}}'
    + '.st-ph{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px}.st-cnt{font-size:12px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}'
    + '.st-page h3{font-size:22px;line-height:1.35;margin:0 0 10px}@media (max-width:560px){.st-page h3{font-size:20px}}'
    + '.st-key{margin:0 0 16px;font-size:17px;font-weight:600;line-height:1.65;color:var(--ink)}'
    + '.st-stat{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding:12px 16px;border-radius:16px;background:var(--glass-strong);border:1px solid var(--hair);margin:0 0 16px}'
    + '.st-stat b{font-family:var(--display);font-size:26px;line-height:1.1;color:var(--hi);font-variant-numeric:tabular-nums}.st-stat span{font-size:14px;color:var(--ink2);font-weight:600}'
    + '.st-pts{margin:0;padding:0;list-style:none}.st-pts li{position:relative;padding:0 0 0 18px;margin:0 0 10px;color:var(--ink2);font-size:15px;line-height:1.7}'
    + '.st-pts li:last-child{margin-bottom:0}.st-pts li::before{content:"";position:absolute;left:2px;top:.72em;width:6px;height:6px;border-radius:50%;background:var(--hi)}'
    + '.st-nav{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:12px 0 0}.st-nav .btn{min-height:44px}.st-nav .btn[disabled]{visibility:hidden}'
    + '.st-dots{display:flex;gap:6px}.st-dots i{width:7px;height:7px;border-radius:50%;background:var(--hair);transition:width .2s}.st-dots i.on{width:20px;border-radius:4px;background:var(--hi)}'
    + '@media (max-width:360px){.st-dots{display:none}}'
    + '.st-hint{font-size:13px;margin:8px 6px 0;text-align:center}'
    + '.st-cap{margin:0 6px 12px;padding:10px 14px;border-left:3px solid var(--hi);border-radius:0 12px 12px 0;background:var(--glass);color:var(--ink2);font-size:15px}'
    + '.st-grid{display:grid;grid-template-columns:1fr;gap:12px}@media (min-width:720px){.st-grid{grid-template-columns:1fr 1fr}}'
    + '.st-card{padding:16px 20px}.st-card h3{font-size:17px;margin:0 0 6px}.st-card p{margin:0;color:var(--ink2);font-size:15px;line-height:1.75}'
    + '.st-row{padding:14px 20px;border-top:1px solid var(--hair)}.st-row:first-child{border-top:0}.st-row h3{font-size:17px;margin:0 0 4px;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}'
    + '.st-row h3 small{font-size:12px;font-weight:700;color:var(--muted)}.st-row p{margin:0;color:var(--ink2);font-size:15px;line-height:1.75}'
    + '.st-num{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:var(--hi);color:var(--bg);font-size:12px;font-weight:800;flex:none}'
    + '.st-vids{display:grid;grid-template-columns:1fr;gap:14px}@media (min-width:720px){.st-vids{grid-template-columns:1fr 1fr}}'
    + '.st-vid{overflow:hidden;padding:0}.st-th{position:relative;display:block;width:100%;aspect-ratio:16/9;border:0;padding:0;margin:0;background:#0b1f17;cursor:pointer;overflow:hidden}'
    + '.st-th img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .3s}.st-th:hover img{transform:scale(1.03)}'
    + '.st-th .pl{position:absolute;left:50%;top:50%;width:60px;height:42px;margin:-21px 0 0 -30px;border-radius:12px;background:rgba(0,0,0,.72)}'
    + '.st-th .pl::after{content:"";position:absolute;left:24px;top:12px;border-style:solid;border-width:9px 0 9px 15px;border-color:transparent transparent transparent #fff}'
    + '.st-th:hover .pl,.st-th:focus-visible .pl{background:#d6332a}.st-th:focus-visible{outline:3px solid var(--lime);outline-offset:-3px}'
    + '.st-th .ln{font-family:inherit;position:absolute;right:8px;bottom:8px;padding:2px 7px;border-radius:6px;background:rgba(0,0,0,.78);color:#fff;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums}'
    + '.st-vid iframe{display:block;width:100%;aspect-ratio:16/9;border:0}'
    + '.st-vm{padding:14px 18px 16px}.st-vm b{display:block;font-size:16px;line-height:1.45}.st-vm small{display:block;color:var(--muted);font-size:13px;margin:4px 0 8px}'
    + '.st-vm p{margin:0;color:var(--ink2);font-size:14.5px;line-height:1.7}.st-vm a{font-size:13px;font-weight:700}'
    + '.st-kind{display:inline-block;font-size:12px;font-weight:800;color:var(--hi);border:1px solid currentColor;border-radius:999px;padding:0 8px;line-height:20px}'
    + '.st-src summary{cursor:pointer;color:var(--muted);font-size:13px;font-weight:700;margin:12px 6px 0;padding:12px 0;min-height:44px;box-sizing:border-box}.st-src ul{margin:8px 6px 0;padding-left:18px;font-size:13px;color:var(--muted)}'
    + '</style>';
  const lenText = (s, en) => {
    const p = s.split(':').map(Number), h = p.length === 3 ? p[0] : 0, m = p.length === 3 ? p[1] : p[0];
    return en ? (h ? h + ' hr ' : '') + (m ? m + ' min' : '') : (h ? h + ' 小時 ' : '') + (m ? m + ' 分' : '');
  };
  const langText = (l, en) => ({ en: en ? 'English' : '英文', zh: en ? 'Mandarin' : '中文', 'en-zh': en ? 'English, Chinese subtitles' : '英文，有中文字幕' }[l] || '');
  const videoHTML = (v, en) => {
    const lang = en ? 'en' : 'zh', t = v.t[lang];
    return '<div class="glass st-vid rise d1" data-yt="' + esc(v.yt) + '" data-title="' + esc(t) + '">'
      + '<button type="button" class="st-th" aria-label="' + esc((en ? 'Play: ' : '播放：') + t) + '"><img src="https://i.ytimg.com/vi/' + esc(v.yt) + '/hqdefault.jpg" alt="" loading="lazy" width="480" height="360"><span class="pl"></span><span class="ln">' + esc(v.len.replace(/^0:/, '')) + '</span></button>'
      + '<div class="st-vm"><b>' + esc(t) + '</b><small>' + esc([v.by, langText(v.lang, en), lenText(v.len, en), String(v.year)].join(en ? ' · ' : '・')) + '</small>'
      + '<p>' + esc(v.why[lang]) + '</p>'
      + '<p style="margin-top:8px"><a href="https://www.youtube.com/watch?v=' + esc(v.yt) + '" target="_blank" rel="noopener">' + (en ? 'Open on YouTube ↗' : '在 YouTube 開啟 ↗') + '</a></p></div></div>';
  };
  const readingHTML = (r, en) => {
    const lang = en ? 'en' : 'zh', url = r.url && (typeof r.url === 'string' ? r.url : r.url[lang]);
    const title = url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(r.t[lang]) + ' ↗</a>' : esc(r.t[lang]);
    return '<div class="st-row"><h3><span class="st-kind">' + esc(r.kind[lang]) + '</span>' + title + '</h3>'
      + '<p class="muted" style="font-size:13px;margin:0 0 4px">' + esc(r.meta[lang]) + '</p><p>' + esc(r.why[lang]) + '</p></div>';
  };
  const storyTop = (S, en) => '<div class="glass st-top rise d1"><small>' + (en ? 'In 30 seconds · ' : '30 秒看懂｜') + esc(S.read) + '</small><ul>'
    + S.tldr.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
  // 故事分成一章一頁：上方年份可以跳章，中間左右滑動（scroll-snap），下方上一章／下一章；切換的程式在 site/index.html 的 .st-book
  const storyChapters = (S, nm, en) => {
    const N = S.chapters.length, title = en ? 'The story' : nm + '的故事';
    const tabs = S.chapters.map((ch, i) => '<button type="button" class="st-tab" data-go="' + i + '"' + (i ? '' : ' aria-current="true"') + '><small>' + esc(ch.yr.replace(/[–-].*$/, '')) + '</small>' + esc(ch.tab) + '</button>').join('');
    const pages = S.chapters.map((ch, i) => '<section class="st-page" aria-roledescription="' + (en ? 'chapter' : '章') + '" aria-label="' + (en ? 'Chapter ' + (i + 1) + ' of ' + N : '第 ' + (i + 1) + ' 章，共 ' + N + ' 章') + '">'
      + '<div class="st-ph"><span class="st-yr">' + esc(ch.yr) + '</span><span class="st-cnt">' + (i + 1) + ' / ' + N + '</span></div>'
      + '<h3>' + esc(ch.h) + '</h3><p class="st-key">' + esc(ch.key) + '</p>'
      + (ch.stat ? '<div class="st-stat"><b>' + esc(ch.stat[0]) + '</b><span>' + esc(ch.stat[1]) + '</span></div>' : '')
      + '<ul class="st-pts">' + ch.pts.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></section>').join('');
    const dots = S.chapters.map((ch, i) => '<i' + (i ? '' : ' class="on"') + '></i>').join('');
    return '<h2 class="sub-h">' + esc(title) + '</h2>'
      + '<div class="st-book" data-n="' + N + '" data-lastlabel="' + (en ? 'See today\'s numbers ↓' : '看今天的數字 ↓') + '" data-nextlabel="' + (en ? 'Next →' : '下一章 →') + '">'
      + '<div class="st-tabs" role="group" aria-label="' + esc(title) + '">' + tabs + '</div>'
      + '<div class="glass st-pages rise d1" tabindex="0" aria-roledescription="carousel" aria-label="' + esc(title) + '">' + pages + '</div>'
      + '<div class="st-nav"><button type="button" class="btn ghost small" data-prev disabled>' + (en ? '← Previous' : '← 上一章') + '</button>'
      + '<span class="st-dots" aria-hidden="true">' + dots + '</span>'
      + '<button type="button" class="btn primary small" data-next>' + (en ? 'Next →' : '下一章 →') + '</button></div>'
      + '<p class="muted st-hint">' + esc(S.book_hint || '') + '</p></div>';
  };
  const storyCards = (h, items) => '<h2 class="sub-h">' + esc(h) + '</h2><div class="st-grid">'
    + items.map(x => '<div class="glass st-card rise d1"><h3>' + esc(x[0]) + '</h3><p>' + esc(x[1]) + '</p></div>').join('') + '</div>';
  const storyPeople = S => '<h2 class="sub-h">' + esc(S.people_h) + '</h2><div class="glass rise d1" style="padding:4px 0">'
    + S.people.map(x => '<div class="st-row"><h3>' + esc(x[0]) + '<small>' + esc(x[1]) + '</small></h3><p>' + esc(x[2]) + '</p></div>').join('') + '</div>';
  const storyWatch = S => '<h2 class="sub-h">' + esc(S.watch_h) + '</h2><p style="margin:0 6px 12px;color:var(--ink2)">' + esc(S.watch_lead) + '</p><div class="glass rise d1" style="padding:4px 0">'
    + S.watch.map((x, i) => '<div class="st-row"><h3><span class="st-num">' + (i + 1) + '</span>' + esc(x[0]) + '</h3><p>' + esc(x[1]) + '</p></div>').join('') + '</div>';
  const storyRes = (st, S, en) => '<h2 class="sub-h">' + esc(S.res_h) + '</h2><p style="margin:0 6px 12px;color:var(--ink2)">' + esc(S.res_lead) + '</p>'
    + (st.videos && st.videos.length ? '<div class="st-vids">' + st.videos.map(v => videoHTML(v, en)).join('') + '</div>' : '')
    + (st.reading && st.reading.length ? '<div class="glass rise d1" style="padding:4px 0;margin-top:14px">' + st.reading.map(r => readingHTML(r, en)).join('') + '</div>' : '')
    + note(en ? 'Videos load from YouTube only when you press play.' : '影片在按下播放後才會從 YouTube 載入');
  const storySources = (st, en) => (st.sources && st.sources.length ? '<details class="st-src"><summary>' + (en ? 'Sources for the story' : '故事的資料來源') + '</summary><ul>'
    + st.sources.map(s => '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a></li>').join('') + '</ul></details>' : '');

  // ---------- 單一公司頁 ----------
  const T = {
    zh: { idx: '看懂公司', home: '早上五分鐘', structure: '營收從哪裡來', points: '看懂這家公司的三個重點', others: '其他公司', mention: n => '近期提到' + n + '的日報', related: '相關頁面',
      note: '數字取自公司最新一期財報，每季財報公布後更新；內容為一般性說明，不構成投資建議', cta: ['每天五分鐘，看懂財經新聞', '每天早上送達，完全免費'] },
    en: { idx: 'Companies', home: 'FiveMinute Daily', structure: 'Where the revenue comes from', points: 'Three things to know', others: 'Other companies', mention: n => 'Recent issues that mention ' + n, related: 'Related pages',
      note: 'Figures come from each company\'s latest financial report and are updated after every quarterly report. General information only, not investment advice.', cta: ['Understand the market news in five minutes a day', 'Free, in your inbox every morning.'] },
  };
  const words = (c, en) => (c.words && c.words[en ? 'en' : 'zh']) || (en ? [short(c, true)] : [short(c, false), short(c, true)]);
  for (const lang of ['zh', 'en']) {
    const en = lang === 'en', base = en ? '/en' : '', L = T[lang];
    for (const { c, d } of list) {
      const p = '/companies/' + c.slug + '/', nm = nameOf(c, en), tk = c.ticker;
      const st = stories[c.slug], S = st && st[lang];
      const h1 = S ? S.h1 : en ? nm + ' (' + tk + ') explained' : nm + '（' + tk + '）怎麼賺錢';
      const title = S ? (en ? 'Understanding ' + nm + ' (' + tk + '): its story, how it makes money and what to watch | FiveMinute Daily'
          : '看懂' + nm + '（' + tk + '）：從創立到今天的故事、靠什麼賺錢、每季看什麼｜早上五分鐘')
        : en ? nm + ' (' + tk + ') financials explained: where the money comes from | FiveMinute Daily'
        : nm + '（' + tk + '）怎麼賺錢：營收從哪裡來、每 100 元剩多少｜早上五分鐘';
      const firstView = d.views[0];
      const desc = S ? S.lead : en ? 'How ' + short(c, true) + ' makes money, in plain English: revenue by ' + (firstView ? firstView.title.en.replace(/^By /, '') : 'segment') + ', profit by segment, where each dollar goes, balance sheet and cash flow, from the latest quarterly report.'
        : short(c, false) + '靠什麼賺錢？以白話解析最新一期財報：營收來源、各部門利潤、每 100 元營收的去向、資產負債與現金流，每季更新';
      const mentions = corpus[lang].filter(i => hit(i.text, words(c, en), en)).slice(0, 5).map(i => i.x);
      const others = list.filter(x => x.c !== c).map(x => '<a class="btn ghost small" href="' + base + '/companies/' + x.c.slug + '/">' + esc(short(x.c, en)) + '</a>').join('');
      const rel = c.related_page ? '<a class="btn ghost small" href="' + base + c.related_page.path + '">' + esc(c.related_page[lang]) + '</a>' : '';
      const fyNote = c.fy_note ? note(esc(c.fy_note[lang])) : '';
      const fig = S ? S.fig : {};
      const numbers = factHTML(c, d, en) + fyNote + (d.fx_note ? note(esc(d.fx_note[lang])) : '')
        + CH.COLORS + flowChart(c, d, en, fig.flow)
        + (d.views.length ? '<h2 class="sub-h">' + L.structure + '</h2>' + d.views.map((v, i) => viewHTML(v, d, en, fig.views && fig.views[i])).join('')
          + (d.views.some(v => v.rows.some(r => r.op != null)) ? note(en ? 'Segment operating profit is before head-office costs that are not assigned to any segment, so it does not add up exactly to the company total.' : '部門營業利益未扣除沒有分配到部門的總部費用，加總不一定等於公司整體的營業利益') : '') : '')
        + (flowChart(c, d, en) ? '' : '<h2 class="sub-h">' + (en ? 'Where each ' + (d.cur === 'TWD' ? 'NT$100' : '$100') + ' of revenue goes' : (d.cur === 'TWD' ? '每新台幣 100 元' : '每 100 美元') + '營收的去向') + '</h2>' + flowHTML(d, en)
          + note(en ? 'Figures for ' + periodLabel(c, d, true) + '.' : '期間：' + periodLabel(c, d, false)))
        + trendHTML(d, en) + bsHTML(c, d, en);
      const pointsHTML = '<h2 class="sub-h">' + L.points + '</h2><div class="glass faq rise d1" style="padding:8px 4px">'
        + c.points[lang].map(x => '<div style="padding:14px 22px;border-top:1px solid var(--hair)"><h3 style="font-size:18px;margin:6px 0 8px">' + esc(x[0]) + '</h3><p style="margin:0 0 8px;color:var(--ink2)">' + esc(x[1]) + '</p></div>').join('') + '</div>';
      const tail = (mentions.length ? '<h2 class="sub-h">' + L.mention(short(c, en)) + '</h2><div class="glass list">' + mentions.map(x => issueRow(x, en)).join('') + '</div>' : '')
        + '<h2 class="sub-h">' + (rel ? L.related : L.others) + '</h2><div class="row" style="margin-top:0;flex-wrap:wrap">' + rel + others + '</div>';
      const html = S
        ? head([L.idx, base + '/companies/'], h1, S.lead) + STORY_CSS + storyTop(S, en) + storyChapters(S, short(c, en), en)
          + '<h2 class="sub-h" id="st-num" style="margin-top:40px;scroll-margin-top:90px">' + esc(S.numbers_h) + '</h2>' + numbers
          + storyCards(S.moat_h, S.moat) + storyCards(S.risk_h, S.risks) + storyPeople(S) + storyWatch(S) + storyRes(st, S, en)
          + tail + storySources(st, en)
          + '<p class="muted" style="font-size:13px;margin:22px 6px 0">' + L.note + (en ? ' Story last reviewed ' + dateText(st.updated, true) + '.' : '；故事內容最後檢查於 ' + dateText(st.updated, false)) + '</p>'
        : head([L.idx, base + '/companies/'], h1, c.one[lang]) + numbers + pointsHTML + tail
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
        + '<div class="t">' + esc(nameOf(c, en)) + ' <span class="muted" style="font-weight:600;font-size:13px">' + esc(c.ticker) + '</span>' + (stories[c.slug] ? ' <span class="st-kind" style="font-size:11px;line-height:18px;vertical-align:2px">' + (en ? 'Full story' : '完整故事') + '</span>' : '') + '<small style="display:block">' + esc(sub) + (topTxt ? '<br>' + esc(topTxt) : '') + '</small></div><span class="go">›</span></a>';
    }).join('');
    const src = '<a href="' + esc(content.rank_source.url) + '" target="_blank" rel="noopener">' + esc(content.rank_source.name) + '</a>';
    const storyNames = list.filter(x => stories[x.c.slug]).map(x => short(x.c, en));
    const html = '<style>.st-kind{display:inline-block;font-weight:800;color:var(--hi);border:1px solid currentColor;border-radius:999px;padding:0 8px}.st-cap{padding:10px 14px;border-left:3px solid var(--hi);border-radius:0 12px 12px 0;background:var(--glass);color:var(--ink2);font-size:15px}</style>'
      + head(null, en ? 'The world\'s 10 largest companies, explained' : '看懂全球市值前 10 大公司',
      en ? 'How each of the world\'s most valuable companies makes money, read from its latest financial report: where revenue comes from, which businesses earn the profit, and what is left at the end.'
        : '從最新一期財報看懂全球市值最大的公司：營收從哪裡來、哪個事業最賺錢、每 100 元營收最後剩多少')
      + (storyNames.length ? '<p class="st-cap" style="margin:0 6px 14px">' + (en ? 'Full story: ' + storyNames.join(', ') + ', from founding to today, with the videos and books worth your time. More companies are on the way.'
        : '完整故事版：' + storyNames.join('、') + '，從創立講到今天，附上值得一看的影片與書，其他公司陸續補上') + '</p>' : '')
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
      title: en ? 'The world\'s 10 largest companies explained: how Apple, NVIDIA and TSMC make money | FiveMinute Daily' : '看懂全球市值前 10 大公司：蘋果、輝達、台積電靠什麼賺錢｜早上五分鐘',
      desc: en ? 'How the world\'s 10 most valuable companies make money, from their latest financial reports: revenue sources, profit by business, costs, balance sheet and cash flow, in plain English.'
        : '全球市值前 10 大公司靠什麼賺錢？以白話解析最新一期財報：營收來源、各事業利潤、成本結構、資產負債與現金流，每季更新',
      html, cta: T[lang].cta, ld: [
        { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: list.slice().sort((a, b) => a.c.rank - b.c.rank).map(({ c }) => ({ '@type': 'ListItem', position: c.rank, url: SITE + base + '/companies/' + c.slug + '/', name: nameOf(c, en) })) },
        crumbs([[T[lang].home, base + '/'], [T[lang].idx, base + '/companies/']])] });
  }
};
