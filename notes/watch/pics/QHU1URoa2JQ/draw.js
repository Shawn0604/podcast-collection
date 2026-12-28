// 鳳凰城資料中心的圖，畫法和工具在 tool/supply_art.js。第 1 張是封面，其他照文章裡的順序
'use strict';
module.exports = ({ world, t, tag, lead, INK, BG, MUT, AMB, AMD, SE, SB, SR }) => {
const pages = [], GR = ['#C9CED4', '#8E96A1', '#737B87'];
// 1 封面，夜景
{ const w = world(740, 385, 33); let b = '';
b+=w.dc(-2.4,-3.4,11,5.6,2.1,{ol:'#2B3855',or:'#1C263D',edge:'#52618A',det:2.2,rows:4,n:14});
const nh={l:'#8E93A3',r:'#646A7C',ro1:'#4A5169',ro2:'#363D53',win:'#F6C878'};
[-2.6,.1,2.8,5.5].forEach(x=>b+=w.house(x,5,1,nh));
pages.push({ night: true, title: ['家後面蓋起超大機房', '鄰居擋不掉'], sub: ['美國鳳凰城的資料中心', '裡面全是電腦'], src: '來源：AZFamily、ABC15 鳳凰城', scene: b }); }
// 2 資料中心是什麼
{const w=world(600,425,39);let b='';
b+=w.dc(-4.6,-3.6,7.4,4.6,2,{det:2.2,rows:3,n:10});
// 變電站
b+=w.shadow(4.2,-3.6,3.4,3.2,.16)+w.box(4.2,-3.6,0,3.4,3.2,.12,['#DADEE1','#B8BEC5','#A0A7B0']);
[[4.6,-3.2],[6.1,-3.2],[4.6,-1.7],[6.1,-1.7]].forEach(([x,y])=>{b+=w.box(x,y,.12,1,.9,.95,GR);[.25,.7].forEach(k=>b+=w.ln([[x+k,y+.45,1.07],[x+k,y+.45,1.75]],INK,4)+w.box(x+k-.1,y+.35,1.7,.2,.2,.2,['#F6C878',AMB,AMD]))});
// 發電機
for(let i=0;i<5;i++)b+=w.shadow(-4.4+i*1.5,2.3,.95,1.5,.12)+w.box(-4.4+i*1.5,2.3,0,.95,1.5,.85,['#F6C878',AMB,AMD])+w.box(-4.2+i*1.5,2.5,.85,.25,.25,.5,GR);
[-3.4,-.8,1.8].forEach(x=>b+=w.house(x,6,1));
const c1=w.P(-1,-1.2,1.9),c2=w.P(6.6,-2.8,1.9),c3=w.P(2.45,3.3,.85),c4=w.P(4.6,7.4,.6);

b+=lead(330,262,c1[0]-70,c1[1]-20)+tag(322,276,'一排排電腦',INK,'end');
b+=lead(940,330,c2[0],c2[1])+tag(945,316,'變電站',INK,'middle');
b+=lead(740,628,c3[0],c3[1])+tag(752,644,'柴油發電機',INK,'start');
b+=tag(165,560,'住家',INK,'start');

pages.push({ title: ['資料中心，就是放電腦的大房子'], foot: '示意圖，不是實際位置', src: '來源：Pew 研究中心', scene: b }); }
// 3 當成辦公室
{const w=world(600,505,54);let b=w.dc(-3.2,-2.6,8.2,4.6,2.3,{det:2.6,rows:3,n:10});
b+=w.poly([[-1.6,2.08,.5],[3.2,2.08,.5],[3.2,2.08,1.95],[-1.6,2.08,1.95]],'#fff',`stroke="${INK}" stroke-width="3"`)+w.wallText(.8,2.08,.92,58,'辦公室',INK,SE);

pages.push({ title: ['市府把它當成辦公室，就通過了'], sub: ['2024 年，還沒有資料中心的規定'], src: '來源：鳳凰城市府', scene: b }); }
// 4 用電 10 到 50 倍，一格是一份電
{let b='';const cube=['#F6C878',AMB,AMD],pale=['#F6E7CB','#EBD3A6','#DFC08A'];
const a=world(262,470,40),d=world(770,412,40);
b+=a.shadow(-.5,-.5,1,1,.2)+a.box(-.5,-.5,0,1,1,1,cube);
b+=d.shadow(-5,-2.5,10,5,.14);
for(let y=0;y<5;y++)for(let x=0;x<10;x++)b+=d.box(-5+x+.06,-2.5+y+.06,0,.88,.88,y===4?.88:.5,y===4?cube:pale);
b+=t(262,640,46,'一般辦公室',INK,SE,'middle')+t(262,700,42,'1 份電',MUT,SR,'middle');
b+=t(770,640,46,'資料中心',INK,SE,'middle')+t(770,700,42,'10 到 50 份電',AMD,SB,'middle');
pages.push({ title: ['房子一樣大', '用電差 10 到 50 倍'], src: '來源：美國能源部', scene: b }); }
// 5 5 棟等於幾戶人家
{const a=world(285,455,21),h=world(800,345,24);let b='';
for(let i=0;i<5;i++)b+=a.dc(-3.4+(i%2)*5.2,-3.2+Math.floor(i/2)*4.1,4.3,2.9,1.5,{rows:2,n:6});
let c=0;for(let y=0;y<8;y++)for(let x=0;x<8;x++){if(c++>=58)continue;b+=h.house(x*1.55,y*1.55,.72,{l:'#ECEEF0',r:'#C8CDD2',ro1:AMB,ro2:AMD})}
b+=t(497,500,96,'=',INK,SE,'middle')+t(800,700,42,'一間代表 1 千戶',MUT,SR,'middle');
pages.push({ title: ['5 棟資料中心用的電', '夠 5 萬 8 千戶人家用'], src: '來源：ABC15 鳳凰城', scene: b }); }
// 6 時間軸
{let b='';const X=[118,340,562,784,1006],Y=440,s=29;
const line=600;b+=`<path d="M${X[0]} ${line}H${X[4]}" stroke="#C9CED4" stroke-width="8" stroke-linecap="round"/><path d="M${X[0]} ${line}H${X[1]}" stroke="${AMB}" stroke-width="8" stroke-linecap="round"/>`;
const e=world(X[0],Y,s);b+=e.dc(-1.9,-1.7,3.8,3.2,1.7,{rows:2,n:5,det:1.2})+e.poly([[-1.35,1.56,.35],[1.35,1.56,.35],[1.35,1.56,1.4],[-1.35,1.56,1.4]],'#fff')+e.wallText(0,1.56,.62,24,'辦公室',INK,SE);
const g=world(X[1],Y+20,34);b+=g.poly([[-1.3,-2.4,0],[1.3,-2.4,0],[1.3,2.6,0],[-1.3,2.6,0]],'#E3E6E8')+g.gate(-1.5,.2,3);
const h=world(X[2],Y+20,42);b+=[[-1.3,.4],[0,0],[1.2,-.6],[.3,1.5]].map(q=>h.person(...q,1)).join('');
const k=world(X[3]-6,Y+8,25);b+=k.shadow(-2.6,-2,5.2,4,.16)+k.box(-2.6,-2,0,5.2,4,.12,['#DADEE1','#B8BEC5','#A0A7B0'])+k.frame(-2.3,-1.7,4.4,3.4,1.9,4,3,'#59637A',2.6)+k.crane(2.6,-2,4.2,1.4,3.6,INK,1.8);
const m=world(X[4]-6,Y,s);b+=m.dc(-1.9,-1.7,3.8,3.2,1.7,{rows:2,n:5,det:1.2});
[['2024 年','市府核准',1],['2025 年','新規定'],['2026/2','居民去問'],['2026/4','開工'],['2027 年初','預計完工']].forEach(([y,l,on],i)=>{b+=`<circle cx="${X[i]}" cy="${line}" r="13" fill="${on?AMB:i===4?BG:INK}" stroke="${on?AMB:INK}" stroke-width="5"/>`+t(X[i],672,43,l,on?AMD:INK,SE,'middle')+t(X[i],728,38,y,MUT,SR,'middle')});
pages.push({ title: ['先核准，規定才來', '居民去問已經來不及'], src: '來源：AZFamily、ABC15 鳳凰城', scene: b }); }
// 7 市府被兩邊求償
{let b='';const w=world(561,470,36);
b+=w.shadow(-2.6,-2.6,5.2,5.2,.25)+w.box(-2.6,-2.6,0,5.2,5.2,.3,['#E9ECEE','#C4CAD0','#A9B0B8'])+w.box(-2.1,-2.1,.3,4.2,4.2,2.3,['#3A4660','#1F2A40','#141C2D']);
[-1.8,-.95,-.1,.75,1.6].forEach(x=>b+=w.box(x-.12,2.1,.3,.34,.3,2,['#fff','#EEF0F1','#D0D4D8']));
b+=w.box(-2.4,-2.4,2.6,4.8,4.9,.35,['#4A5672','#2B3855','#1C263D'])+w.wallText(0,2.5,2.66,1,'',INK);
b+=w.ln([[0,0,2.95],[0,0,5]],INK,4)+w.poly([[0,0,5],[1.3,0,5],[1.3,0,4.3],[0,0,4.3]],AMB);
const L=world(196,430,34),R=world(930,430,34);
b+=L.house(-2.2,-1.6,1)+L.house(.5,-1.6,1)+[[-1.6,2],[.1,1.9],[1.7,1.6]].map(q=>L.person(...q,1)).join('');
b+=R.shadow(-2.4,-2,4.8,4,.14)+R.box(-2.4,-2,0,4.8,4,.14,['#E4E0D4','#C4BFAF','#A9A494'])+[[-2.2,-1.8],[2.1,-1.8],[2.1,1.7],[-2.2,1.7]].map(([x,y])=>R.box(x,y,.14,.16,.16,.8,['#F6C878',AMB,AMD])).join('')+R.ln([[-2.1,-1.7,.75],[2.2,-1.7,.75],[2.2,1.8,.75],[-2.1,1.8,.75],[-2.1,-1.7,.75]],AMD,2.5,'stroke-dasharray="8 7"')+R.person(-.5,.2,0)+R.person(.9,-.2,0);
const ar=(x1,x2)=>`<path d="M${x1} 440H${x2}m${x2>x1?-16:16} -14l${x2>x1?16:-16} 14l${x2>x1?-16:16} 14" fill="none" stroke="${AMB}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;b+=ar(325,405)+ar(800,720);
b+=t(561,640,46,'市府',INK,SE,'middle');
b+=t(196,600,46,'居民',INK,SE,'middle')+t(196,658,42,'1100 萬美元',AMD,SB,'middle')+t(196,718,36,'新規定該管這個案子',MUT,SR,'middle');
b+=t(926,600,46,'地主',INK,SE,'middle')+t(926,658,42,'7.53 億美元',AMD,SB,'middle')+t(926,718,36,'新規定讓土地變便宜',MUT,SR,'middle');
pages.push({ title: ['市府被兩邊求償'], src: '來源：KTAR、KJZZ', scene: b }); }
return pages;
};
