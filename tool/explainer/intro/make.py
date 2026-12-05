# 置頂自我介紹短片（2026-12-05，使用者看過成品說「整體 ok」「這個速度非常可以」）的稿子產生器
# 用法（在 repo 根目錄）：
#   python3 tool/explainer/intro/make.py                 → tool/explainer/intro/intro.json（截圖用這個資料夾的絕對路徑）
#   GEMINI_MODELS=gemini-3.1-flash-tts-preview python3 tool/explainer/voice.py tool/explainer/intro/intro.json _intro   （成品用 3.1 念，約 4 次額度）
#   node tool/explainer/render.js tool/explainer/intro/intro.json _intro _intro/intro.mp4
# 截圖都是真實畫面、沒有個人資料：Gmail 那封信只截內文（不含寄件人、主旨、頭像）、LINE 官方帳號的卡片、網站訂閱區
# 第 1 段的新聞卡是 11/28–12/5 信裡真的引用過的標題（不截別家網站的整頁畫面）
import json, os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
D = HERE.replace(os.sep, '/')
def pct(img,x0,y0,x1,y1,w):
    W,H=Image.open(os.path.join(HERE, img)).size; sc=(w-44)/W; th=H*sc+44
    return [round((22+x0*sc)/w*100,2),round((22+y0*sc)/th*100,2),round((x1-x0)*sc/w*100,2),round((y1-y0)*sc/th*100,2)]
def shot(img,tag,sub,w,h,hl=None,tone=''):
    it={"at":0,"tag":tag,"sub":sub,"src":"file:///"+D+"/"+img,"w":w}
    if tone: it['tone']=tone
    if hl: it['hl']={"at":hl[0],"box":pct(img,*hl[1:],w)}
    return {"type":"shots","at":0,"h":h,"items":[it]}
CARDS=[
 ["中央社","台股一週漲 9%，外資卻連賣 10 天","#0b5aa6","cna.com.tw"],
 ["REUTERS","U.S. saw surprise November job losses","#ff8000","reuters.com"],
 ["工商時報","外資 11 月賣台股破兆，外資券商看法分歧","#b8860b","ctee.com.tw"],
 ["AL JAZEERA","Nvidia CEO Jensen Huang testifies before US Senate","#c98a00","aljazeera.com"],
 ["行政院","美國擬對 14 國加關稅，台灣列最低的 15%","#7a4b2a","ey.gov.tw"],
 ["COINDESK","U.S. says AI discoveries affect cryptography in use","#1a5cff","coindesk.com"],
 ["優分析","台股一天漲 1,811 點，外資終於回頭買","#2e8b57","uanalyze.com.tw"],
 ["FOX BUSINESS","Jobless claims hit 181,000, a low since 1969","#003366","foxbusiness.com"],
 ["美聯社","Nvidia CEO's marathon House interview leaves lawmakers unsatisfied","#c0392b","apnews.com"],
 ["THE NEXT WEB","OpenAI's revenue stalls 20% below its internal target","#e7298a","thenextweb.com"],
 ["SEOUL ECONOMIC DAILY","U.S. Treasury yields climb; 10-year tops 5% again","#5b3fa0","sedaily.com"],
 ["美國 SEC","NVIDIA Form NT 10-Q（延後申報季報）","#1f3a68","sec.gov"]]
POS=[(10,0,-4),(330,25,3),(140,60,-2),(300,100,4),(20,135,-4),(320,170,2),(110,205,-3),(310,240,3),(0,270,-2),(280,300,-3),(70,330,2),(230,355,-1)]
def pile_then_mail():
    e=shot('shot_mail_body.png','每天早上','一封信整理好',900,600)
    e['items'][0]['at']=1
    e['items'].insert(0,{"at":0,"tag":"新聞","sub":"每天這麼多","gap":0.15,
      "pile":[c+list(p) for c,p in zip(CARDS,POS)]})
    return e
j={"date": "2026-12-05", "lang": "zh", "style": "v6", "hook": "direct", "title": "第一次來？這裡是早上五分鐘：每天早上一封信，免費訂閱", "series": "認識我們", "head": "這裡是早上五分鐘", "head_hl": "每天一封信，免費", "cover": ["這裡是", "早上五分鐘"], "cover_num": "免費", "voice_style": "A"}
j['scenes']=[
 {"type":"beat","lines":["新聞那麼多，一則一則找很累","我們每天早上幫你整理好，泡杯茶的時間就看完"],
  "source":"實際內容｜這一週信裡引用的新聞，和 12/5 收到的那封信",
  "els":[pile_then_mail()]},
 {"type":"beat","lines":["每一則都附上原始網址","想看原文，點一下就到，不用自己找"],
  "source":"實際內容｜2026.12.05 那一期附的網址",
  "els":[{"type":"links","at":0,"label":"12/5 那一期附的網址","items":[
     ["路透","美國 11 月就業","globalnews.ca/news/…",0],
     ["美國 SEC","輝達延後申報季報","sec.gov/Archives/…",0],
     ["聯準會","12 月開會行事曆","federalreserve.gov/…",1]]}]},
 {"type":"beat","lines":["不用錢，就當每天早上有人跟你說聲早安","用 Email 或 LINE 都收得到"],
  "source":"實際畫面｜LINE 官方帳號 早上五分鐘 2026.12.05",
  "els":[shot('shot_line.png','LINE','也收得到',480,790,tone='line')]},
 {"type":"beat","lines":["想試試看的話，到網站訂閱，連結在下方","覺得有用，按個追蹤，我們每天早上見。"],
  "source":"實際畫面｜fiveminute.today 訂閱頁",
  "els":[shot('shot_site.png','網站','fiveminute.today',600,840,(0,40,280,880,585))]}]
json.dump(j,open(os.path.join(HERE,'intro.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('ok')
