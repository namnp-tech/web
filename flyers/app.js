/* Flyers Fun – ứng dụng ôn luyện (HTML tĩnh, không cần máy chủ) */
(function(){
"use strict";
var D = window.FLYERS;
var app = document.getElementById("app");

/* ---------- tiện ích ---------- */
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c];});}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function sample(a,n){return shuffle(a).slice(0,n);}
function norm(s){
  s=String(s||"").toLowerCase().replace(/[’‘`]/g,"'").replace(/[.,!?;:"“”]/g," ").replace(/\s+/g," ").trim();
  s=s.replace(/^(a|an|the) /,"");
  return s;
}
function normTime(s){return norm(s).replace(/(\d+)[.:h ](\d\d)/,"$1:$2");}
function matches(input,answers){
  var v=norm(input), vt=normTime(input);
  if(!v) return false;
  for(var i=0;i<answers.length;i++){
    if(v===norm(answers[i])||vt===normTime(answers[i])) return true;
  }
  return false;
}
function toast(msg){var t=document.getElementById("toast");t.textContent=msg;t.classList.add("show");clearTimeout(toast._t);toast._t=setTimeout(function(){t.classList.remove("show");},3200);}
function confetti(){var em=["⭐","🎉","✨","🌟","🎈"];for(var i=0;i<18;i++){var s=document.createElement("span");s.className="confetti";s.textContent=em[i%em.length];s.style.left=(Math.random()*100)+"vw";s.style.animationDelay=(Math.random()*0.6)+"s";document.body.appendChild(s);setTimeout(function(n){return function(){n.remove();};}(s),2600);}}
function starsFor(p){return p>=90?3:p>=70?2:p>=40?1:0;}
function starStr(n,max){max=max||3;var s="";for(var i=0;i<max;i++)s+=i<n?"⭐":"☆";return s;}

/* ---------- lưu tiến độ trên máy ---------- */
var store={
  get:function(k,d){try{var v=localStorage.getItem("flyers_"+k);return v===null?d:JSON.parse(v);}catch(e){return d;}},
  set:function(k,v){try{localStorage.setItem("flyers_"+k,JSON.stringify(v));}catch(e){}}
};
function saveScore(key,pct){var p=store.get("progress",{});if(!(key in p)||pct>p[key])p[key]=pct;store.set("progress",p);}
function best(key){var p=store.get("progress",{});return key in p?p[key]:null;}

/* ---------- đọc to (text-to-speech) ---------- */
var TTS={
  ok:("speechSynthesis" in window),
  slow:store.get("slow",false),
  voices:[],
  load:function(){if(!this.ok)return;this.voices=speechSynthesis.getVoices().filter(function(v){return /^en/i.test(v.lang);});},
  pick:function(){
    var pref=["en-GB","en-US","en-AU","en-IE","en-CA"];
    for(var i=0;i<pref.length;i++){for(var j=0;j<this.voices.length;j++){if(this.voices[j].lang.replace("_","-")===pref[i])return this.voices[j];}}
    return this.voices[0]||null;
  },
  stop:function(){if(this.ok)speechSynthesis.cancel();},
  say:function(lines,onEnd){
    if(!this.ok){toast("Trình duyệt này chưa đọc to được. Hãy mở bằng Chrome, Edge hoặc Safari bản mới.");return;}
    this.stop();
    if(typeof lines==="string")lines=[["N",lines]];
    var v=this.pick(), pitch={M:0.75,W:1.15,B:1.3,G:1.55,N:1}, rate=this.slow?0.68:0.9;
    lines.forEach(function(l,i){
      var u=new SpeechSynthesisUtterance(l[1]);
      if(v){u.voice=v;u.lang=v.lang;}else{u.lang="en-GB";}
      u.rate=rate;u.pitch=pitch[l[0]]||1;
      if(i===lines.length-1&&onEnd)u.onend=onEnd;
      speechSynthesis.speak(u);
    });
  }
};
if(TTS.ok){TTS.load();speechSynthesis.onvoiceschanged=function(){TTS.load();};}
var slowBtn=document.getElementById("slowBtn");
function paintSlow(){slowBtn.textContent="🐢 Đọc chậm: "+(TTS.slow?"bật":"tắt");slowBtn.classList.toggle("on",TTS.slow);}
slowBtn.onclick=function(){TTS.slow=!TTS.slow;store.set("slow",TTS.slow);paintSlow();toast(TTS.slow?"Đã bật đọc chậm 🐢":"Đã tắt đọc chậm");};
paintSlow();

/* ---------- nghe giọng nói (phần Nói) ---------- */
function listenOnce(cb){
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){toast("Trình duyệt này chưa nghe được giọng nói. Em cứ nói to, rồi bấm “Xem câu mẫu” nhé.");return;}
  TTS.stop();
  var r=new SR();r.lang="en-GB";r.interimResults=false;r.maxAlternatives=1;
  toast("🎤 Em nói đi nhé…");
  r.onresult=function(e){cb(e.results[0][0].transcript);};
  r.onerror=function(){toast("Máy chưa nghe rõ. Em thử lại, nói to và chậm hơn nhé.");};
  try{r.start();}catch(e){toast("Chưa bật được micro. Hãy cho phép trình duyệt dùng micro.");}
}

/* ---------- danh mục bài ---------- */
var EX={};
D.listening.forEach(function(e){e.skill="listening";EX[e.id]=e;});
D.reading.forEach(function(e){e.skill="reading";EX[e.id]=e;});
var SKILL={listening:{name:"Nghe",en:"Listening",icon:"🎧"},reading:{name:"Đọc & Viết",en:"Reading & Writing",icon:"📖"}};
var VOCAB_MODES=[["cards","🃏 Thẻ từ"],["listen","🎧 Nghe và chọn hình"],["look","👀 Nhìn hình chọn từ"],["spell","✍️ Đánh vần"]];
function allKeys(){
  var k=[];
  D.vocab.forEach(function(t){["listen","look","spell"].forEach(function(m){k.push(["V-"+t.id+"-"+m,"Từ vựng · "+t.name+" · "+VOCAB_MODES.filter(function(x){return x[0]===m;})[0][1]]);});});
  D.listening.forEach(function(e){k.push([e.id,"Nghe · "+e.part+" · "+e.title]);});
  D.reading.forEach(function(e){k.push([e.id,"Đọc & Viết · "+e.part+" · "+e.title]);});
  ["diff","info","story","personal"].forEach(function(s){k.push(["S-"+s,"Nói · "+D.speaking[s].title]);});
  k.push(["TEST","Kiểm tra nhanh 20 câu"]);
  return k;
}

/* ---------- điều hướng ---------- */
function setNav(h){var a=document.querySelectorAll(".topnav a");for(var i=0;i<a.length;i++)a[i].classList.toggle("on",h.indexOf(a[i].getAttribute("href").slice(1))===0);}
function route(){
  TTS.stop();
  var h=(location.hash||"#home").slice(1), p=h.split("-");
  setNav(h);
  try{
    if(p[0]==="vocab"&&p[1])vocabTopic(p[1],p[2]||"cards");
    else if(p[0]==="vocab")vocabHome();
    else if((p[0]==="listening"||p[0]==="reading")&&p[1])exercise(p[1]);
    else if(p[0]==="listening"||p[0]==="reading")skillHome(p[0]);
    else if(p[0]==="speaking"&&p[1])speakingPart(p[1]);
    else if(p[0]==="speaking")speakingHome();
    else if(p[0]==="test")testView();
    else if(p[0]==="progress")progressView();
    else home();
  }catch(err){app.innerHTML='<div class="panel">Có lỗi khi mở trang. <a href="#home">Về trang chủ</a></div>';if(window.console)console.error(err);}
  window.scrollTo(0,0);
}
window.addEventListener("hashchange",route);

/* ---------- TRANG CHỦ ---------- */
function home(){
  var name=store.get("name","");
  var total=0,got=0,keys=allKeys();keys.forEach(function(k){total+=3;var b=best(k[0]);if(b!==null)got+=starsFor(b);});
  var nV=D.vocab.reduce(function(s,t){return s+t.words.length;},0);
  app.innerHTML=
  '<section class="hero"><div class="clouds">☁️✈️</div>'+
   '<h1>Chào <span>'+esc(name||"em")+'</span>! 👋</h1>'+
   '<p>Mỗi ngày ôn một chút, em sẽ tự tin bước vào kỳ thi tiếng Anh trình độ A2 Flyers.</p>'+
   '<div class="namebox"><input id="nm" maxlength="30" placeholder="Em tên là gì?" value="'+esc(name)+'" aria-label="Tên của em"><button class="btn amber" id="nmSave">Lưu tên</button>'+
   '<span>Em đã có <b>'+got+'</b> / '+total+' ⭐</span></div></section>'+
  '<div class="grid">'+
   card("#vocab","📚","Từ vựng","Vocabulary · "+D.vocab.length+" chủ đề · "+nV+" từ")+
   card("#listening","🎧","Nghe","Listening · "+D.listening.length+" bài")+
   card("#reading","📖","Đọc & Viết","Reading & Writing · "+D.reading.length+" bài")+
   card("#speaking","🗣️","Nói","Speaking · 4 phần")+
   card("#test","⏱️","Kiểm tra nhanh","20 câu ngẫu nhiên, mỗi lần một khác")+
   card("#progress","⭐","Tiến độ của em","Xem số sao từng bài")+
  '</div>'+
  '<div class="panel"><h2>🗺️ Bài thi Flyers gồm những gì?</h2>'+
   '<table class="examtable"><tr><th>Kỹ năng</th><th>Thời gian</th><th>Nội dung</th></tr>'+
   '<tr><td>🎧 Nghe</td><td>khoảng 25 phút</td><td>5 phần, 25 câu: nối tên, nghe điền từ, chọn tranh, tô màu và viết</td></tr>'+
   '<tr><td>📖 Đọc & Viết</td><td>40 phút</td><td>7 phần, 44 câu: định nghĩa từ, hội thoại, đọc truyện điền từ, viết câu, viết truyện theo tranh</td></tr>'+
   '<tr><td>🗣️ Nói</td><td>7–9 phút</td><td>4 phần: tìm điểm khác nhau, hỏi đáp thông tin, kể chuyện theo tranh, trả lời về bản thân</td></tr></table>'+
   '<p class="muted">Kết quả bài thi thật tính bằng khiên (tối đa 5 khiên mỗi kỹ năng). Trên website này, mỗi bài được tối đa 3 sao ⭐.</p></div>'+
  '<div class="panel"><h2>👨‍👩‍👧 Gợi ý cho bố mẹ</h2><ul>'+
   '<li>Cho bé học 15–20 phút mỗi ngày: 1 chủ đề từ vựng + 1 bài nghe hoặc đọc.</li>'+
   '<li>Phần nghe dùng giọng đọc của trình duyệt. Mở bằng Chrome, Edge hoặc Safari và bật loa. Nếu bé nghe chưa kịp, bấm “🐢 Đọc chậm”.</li>'+
   '<li>Phần viết truyện (Đọc & Viết, phần 7) và phần Nói không chấm tự động. Bố mẹ có thể đọc cùng bé và so với câu mẫu.</li>'+
   '<li>Tiến độ chỉ lưu trên máy đang dùng. Mỗi bé nên dùng một trình duyệt hoặc một máy riêng.</li></ul></div>';
  document.getElementById("nmSave").onclick=function(){var v=document.getElementById("nm").value.trim();store.set("name",v);toast(v?"Chào "+v+"! Cùng học nhé 🎉":"Đã xóa tên");home();};
}
function card(href,icon,title,sub,stars){
  return '<a class="card" href="'+href+'"><div class="big">'+icon+'</div><h3>'+esc(title)+'</h3><div class="muted">'+esc(sub)+'</div>'+(stars!==undefined?'<div class="stars">'+stars+'</div>':'')+'</a>';
}

/* ---------- TỪ VỰNG ---------- */
function vocabHome(){
  var h='<a class="back" href="#home">← Trang chủ</a><h1>📚 Từ vựng theo chủ đề</h1><p class="muted">Chọn một chủ đề. Mỗi chủ đề có thẻ từ, nghe và chọn hình, nhìn hình chọn từ và đánh vần.</p><div class="grid">';
  D.vocab.forEach(function(t){
    var s=0;["listen","look","spell"].forEach(function(m){var b=best("V-"+t.id+"-"+m);if(b!==null)s+=starsFor(b);});
    h+=card("#vocab-"+t.id,t.icon,t.name,t.en+" · "+t.words.length+" từ",starStr(s,9));
  });
  app.innerHTML=h+'</div>';
}
function vocabTopic(id,mode){
  var t=D.vocab.filter(function(x){return x.id===id;})[0];
  if(!t){vocabHome();return;}
  var h='<a class="back" href="#vocab">← Các chủ đề</a><h1>'+t.icon+' '+esc(t.name)+' <span class="en">'+esc(t.en)+'</span></h1><div class="tabs">';
  VOCAB_MODES.forEach(function(m){h+='<button data-m="'+m[0]+'" class="'+(m[0]===mode?"on":"")+'">'+m[1]+'</button>';});
  h+='</div><div id="vbody" class="panel"></div>';
  app.innerHTML=h;
  var tabs=app.querySelectorAll(".tabs button");
  for(var i=0;i<tabs.length;i++)tabs[i].onclick=function(){location.hash="#vocab-"+id+"-"+this.getAttribute("data-m");};
  var body=document.getElementById("vbody");
  if(mode==="cards")flashcards(body,t);
  else vocabQuiz(body,t,mode);
}
function flashcards(el,t){
  var h='<p class="muted">Chạm vào thẻ để nghe từ và câu ví dụ. Chạm lần nữa để nghe lại.</p><div class="flash">';
  t.words.forEach(function(w,i){h+='<div class="fc" data-i="'+i+'" tabindex="0" role="button" aria-label="'+esc(w[1])+'"><div class="e">'+w[0]+'</div><div class="w">'+esc(w[1])+'</div><div class="vi">'+esc(w[2])+'</div><div class="ex">🔊 '+esc(w[3])+'</div></div>';});
  el.innerHTML=h+'</div><div class="row" style="margin-top:14px"><button class="btn green" id="goQuiz">Học xong rồi, làm bài nghe ➜</button></div>';
  var cs=el.querySelectorAll(".fc");
  for(var i=0;i<cs.length;i++){cs[i].onclick=function(){var w=t.words[+this.getAttribute("data-i")];this.classList.add("open");TTS.say([["N",w[1]],["N",w[3]]]);};cs[i].onkeydown=function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();this.click();}};}
  document.getElementById("goQuiz").onclick=function(){location.hash="#vocab-"+t.id+"-listen";};
}
function vocabQuiz(el,t,mode){
  var words=shuffle(t.words), rounds=words.slice(0,10).map(function(w){
    var others=sample(t.words.filter(function(x){return x[1]!==w[1];}),3), opts=shuffle([w].concat(others));
    if(mode==="listen")return {speak:w[1],prompt:'<button class="btn" data-say>🔊 Nghe lại</button>',promptCls:"text",opts:opts.map(function(o){return {html:o[0],val:o[1],emo:true};}),answer:w[1],why:w[0]+" "+w[1]+" = "+w[2]};
    if(mode==="look")return {prompt:w[0],opts:opts.map(function(o){return {html:esc(o[1]),val:o[1]};}),answer:w[1],why:w[1]+" = "+w[2],speakAfter:w[1]};
    return {prompt:w[0],sub:esc(w[2])+" · "+hint(w[1]),speak:w[1],input:true,answer:w[1],why:w[1]+" = "+w[2]};
  });
  runQuiz(el,rounds,"V-"+t.id+"-"+mode,{
    intro: mode==="listen"?"Nghe từ và chọn hình đúng.":mode==="look"?"Nhìn hình và chọn từ đúng.":"Nghe, nhìn hình rồi viết từ tiếng Anh.",
    again:function(){vocabTopic(t.id,mode);}
  });
}
function hint(w){return w.split("").map(function(c,i){return c===" "?"  ":(i===0?c:"_");}).join(" ");}

/* bộ chạy câu hỏi có phản hồi ngay (dùng cho từ vựng và kiểm tra nhanh) */
function runQuiz(el,rounds,key,o){
  var i=0,score=0,wrong=[];
  function show(){
    if(i>=rounds.length)return finish();
    var r=rounds[i], h='<p class="muted">'+esc(o.intro)+'</p><div class="quiz"><div class="bar"><i style="width:'+(i/rounds.length*100)+'%"></i></div><div class="muted">Câu '+(i+1)+' / '+rounds.length+'</div>';
    if(r.tag)h+='<span class="tag">'+esc(r.tag)+'</span>';
    h+='<div class="prompt '+(r.promptCls||"")+'">'+r.prompt+'</div>';
    if(r.sub)h+='<div class="muted" style="font-size:20px;letter-spacing:1px">'+r.sub+'</div>';
    if(r.speak&&!r.input&&r.promptCls!=="text")h+='<button class="btn small" data-say>🔊 Nghe</button>';
    if(r.input){h+='<div class="row" style="justify-content:center;margin:12px 0"><button class="btn small ghost" data-say>🔊 Nghe từ</button><input class="txt" id="qin" autocomplete="off" autocapitalize="off" spellcheck="false" style="font-size:22px;width:240px" aria-label="Viết từ"><button class="btn" id="qok">Kiểm tra</button></div>';}
    else{h+='<div class="qopts">';r.opts.forEach(function(op,k){h+='<button class="qopt'+(op.emo?" emo":"")+'" data-k="'+k+'">'+op.html+'</button>';});h+='</div>';}
    h+='<div class="fb" id="fb"></div><div id="nx"></div></div>';
    el.innerHTML=h;
    var sb=el.querySelectorAll("[data-say]");for(var s=0;s<sb.length;s++)sb[s].onclick=function(){TTS.say(r.speak);};
    if(r.speak&&(r.promptCls==="text"))setTimeout(function(){TTS.say(r.speak);},250);
    if(r.input){
      var inp=document.getElementById("qin");inp.focus();
      var go=function(){answer(matches(inp.value,[r.answer]),inp.value);inp.disabled=true;document.getElementById("qok").disabled=true;};
      document.getElementById("qok").onclick=go;inp.onkeydown=function(e){if(e.key==="Enter")go();};
    }else{
      var bs=el.querySelectorAll(".qopt");
      for(var b=0;b<bs.length;b++)bs[b].onclick=function(){
        var k=+this.getAttribute("data-k"), ok=r.opts[k].val===r.answer;
        for(var x=0;x<bs.length;x++){bs[x].disabled=true;if(r.opts[x].val===r.answer)bs[x].classList.add("right");}
        if(!ok)this.classList.add("wrong");
        answer(ok);
      };
    }
  }
  function answer(ok){
    var r=rounds[i], fb=document.getElementById("fb");
    if(ok){score++;fb.className="fb ok";fb.innerHTML="🎉 Đúng rồi! "+esc(r.why||"");}
    else{wrong.push(r);fb.className="fb bad";fb.innerHTML="😅 Chưa đúng. Đáp án: <b>"+esc(r.answer)+"</b>. "+esc(r.why||"");}
    if(r.speakAfter)TTS.say(r.speakAfter);
    var nx=document.getElementById("nx");nx.innerHTML='<button class="btn green" id="nextQ">'+(i+1<rounds.length?"Câu tiếp ➜":"Xem kết quả 🏁")+'</button>';
    var nb=document.getElementById("nextQ");nb.focus();nb.onclick=function(){i++;show();};
  }
  function finish(){
    TTS.stop();
    var pct=Math.round(score/rounds.length*100), st=starsFor(pct);
    saveScore(key,pct);
    var h='<div class="result show"><div class="score">'+score+' / '+rounds.length+'</div><div class="stars">'+starStr(st)+'</div><p>'+praise(pct)+'</p><div class="row" style="justify-content:center"><button class="btn" id="again">🔁 Làm lại</button><a class="btn ghost" href="'+(o.backHref||"#home")+'" style="text-decoration:none">'+(o.backText||"Về trang chủ")+'</a></div></div>';
    if(wrong.length){h+='<div class="panel"><h3>Các câu cần ôn lại</h3><ul>';wrong.forEach(function(r){h+='<li><b>'+esc(r.answer)+'</b> – '+esc(r.why||"")+'</li>';});h+='</ul></div>';}
    el.innerHTML=h;if(st===3)confetti();
    document.getElementById("again").onclick=o.again;
  }
  show();
}
function praise(p){return p===100?"Tuyệt vời! Em làm đúng hết 🏆":p>=90?"Xuất sắc! Em gần như hoàn hảo 🌟":p>=70?"Giỏi lắm! Ôn thêm một chút là được 3 sao 💪":p>=40?"Cố lên! Em xem lại giải thích rồi làm lại nhé 📘":"Không sao đâu, mình học lại từ từ nhé 🤗";}

/* ---------- DANH SÁCH BÀI NGHE / ĐỌC ---------- */
function skillHome(skill){
  var S=SKILL[skill], list=skill==="listening"?D.listening:D.reading;
  var h='<a class="back" href="#home">← Trang chủ</a><h1>'+S.icon+' '+S.name+' <span class="en">'+S.en+'</span></h1>';
  h+=skill==="listening"?'<p class="muted">Bấm ▶️ để nghe. Em được nghe nhiều lần. Bài thi thật cho nghe mỗi phần 2 lần, em hãy tập làm bài sau 2 lần nghe.</p>':'<p class="muted">Đọc kỹ đề, làm hết rồi bấm “Nộp bài” để xem điểm và giải thích.</p>';
  h+='<div class="grid">';
  list.forEach(function(e){var b=best(e.id);h+='<a class="card" href="#'+skill+'-'+e.id+'"><span class="tag">'+esc(e.part)+'</span><h3>'+esc(e.title)+'</h3><div class="en" style="font-size:15px">'+esc(e.en)+'</div><div class="stars">'+(b===null?'<span class="muted" style="font-size:14px">Chưa làm</span>':starStr(starsFor(b))+' <span class="muted" style="font-size:14px">'+b+'%</span>')+'</div></a>';});
  app.innerHTML=h+'</div>';
}

/* ---------- MỘT BÀI LUYỆN ---------- */
function exercise(id){
  var e=EX[id]; if(!e){home();return;}
  var S=SKILL[e.skill];
  var h='<a class="back" href="#'+e.skill+'">← '+S.name+'</a><span class="tag">'+esc(e.part)+'</span><h1>'+esc(e.title)+'</h1><div class="en">'+esc(e.en)+'</div>';
  if(e.tip)h+='<div class="tip">'+esc(e.tip)+'</div>';
  if(e.script)h+=playerHtml();
  h+='<div class="panel" id="exbody">'+renderBody(e)+'</div>';
  h+='<div class="row" style="margin-top:14px"><button class="btn green" id="submit">✅ Nộp bài</button><button class="btn ghost" id="reset">🔁 Làm lại</button></div>';
  h+='<div class="result" id="res"></div>';
  if(e.script)h+='<div id="scr" class="script" style="display:none"><h3>📜 Lời bài nghe</h3>'+e.script.map(function(l){return '<p><b>'+spk(l[0])+':</b> '+esc(l[1])+'</p>';}).join("")+'</div>';
  app.innerHTML=h;
  var body=document.getElementById("exbody");
  if(e.script)bindPlayer(app,e.script);
  bindBody(e,body);
  var sub=document.getElementById("submit");
  sub.onclick=function(){
    if(e.kind==="write"){checkWrite(e,body);return;}
    var r=checkBody(e,body);
    body.classList.add("done");
    sub.disabled=true;
    var pct=Math.round(r.score/r.total*100), st=starsFor(pct);
    saveScore(e.id,pct);
    var res=document.getElementById("res");
    res.innerHTML='<div class="score">'+r.score+' / '+r.total+'</div><div class="stars">'+starStr(st)+'</div><p>'+praise(pct)+'</p><p class="muted">Xem giải thích ở từng câu bên trên.</p>';
    res.classList.add("show");
    if(e.script)document.getElementById("scr").style.display="block";
    if(st===3)confetti();
    res.scrollIntoView({behavior:"smooth",block:"center"});
  };
  document.getElementById("reset").onclick=function(){exercise(id);};
}
function spk(c){return {M:"Man",W:"Woman",B:"Boy",G:"Girl",N:""}[c]||c;}
function playerHtml(){return '<div class="player"><span class="lbl">🎧 Bài nghe:</span><button class="btn" data-play>▶️ Nghe</button><button class="btn ghost" data-stop>⏹️ Dừng</button><span class="muted" data-count>Đã nghe: 0 lần</span></div>';}
function bindPlayer(root,script){
  var n=0;
  var play=root.querySelector("[data-play]"), stop=root.querySelector("[data-stop]"), cnt=root.querySelector("[data-count]");
  play.onclick=function(){n++;cnt.textContent="Đã nghe: "+n+" lần";play.textContent="🔊 Đang đọc…";TTS.say(script,function(){play.textContent="▶️ Nghe lại";});};
  stop.onclick=function(){TTS.stop();play.textContent="▶️ Nghe lại";};
}
function optsHtml(name,opts){return '<div class="opts">'+opts.map(function(o,k){return '<label class="opt" data-k="'+k+'"><input type="radio" name="'+name+'" value="'+k+'"><span>'+esc(o)+'</span></label>';}).join("")+'</div>';}
function whyHtml(ans,why){return '<div class="why">✔️ Đáp án: <span class="ans">'+esc(ans)+'</span><br>'+esc(why||"")+'</div>';}
function selHtml(name,items,cls){return '<select class="sel '+(cls||"")+'" name="'+name+'"><option value="">— chọn —</option>'+items.map(function(w){return '<option value="'+esc(w)+'">'+esc(w)+'</option>';}).join("")+'</select>';}

function renderBody(e){
  var h="";
  if(e.kind==="match"){
    h+='<div class="scene">'+esc(e.scene)+'</div><div class="people">';
    e.people.forEach(function(p){h+='<div class="person"><div class="id">'+p.id+'</div><div class="e">'+p.e+'</div><small>'+esc(p.d)+'</small></div>';});
    h+='</div><p><b>Nối mỗi tên với một người (chọn chữ cái):</b></p>';
    var letters=e.people.map(function(p){return p.id;});
    e.names.forEach(function(n,i){h+='<div class="q" data-q="'+i+'"><span class="num">'+(i+1)+'</span><b style="font-size:20px">'+esc(n.n)+'</b>'+optsHtml("m"+i,letters)+whyHtml(n.a,n.why)+'</div>';});
  }
  else if(e.kind==="mc"){
    e.qs.forEach(function(q,i){
      h+='<div class="q" data-q="'+i+'"><span class="num">'+(i+1)+'</span><b>'+esc(q.q)+'</b>';
      if(q.script)h+=' <button class="btn small" data-qs="'+i+'">▶️ Nghe</button>';
      h+=optsHtml("q"+i,q.opts)+whyHtml(q.opts[q.a],q.why);
      if(q.script)h+='<div class="why" style="background:#f1f5f9">📜 '+q.script.map(function(l){return '<b>'+spk(l[0])+':</b> '+esc(l[1]);}).join("<br>")+'</div>';
      h+='</div>';
    });
  }
  else if(e.kind==="input"){
    if(e.text&&e.inline){
      var t=esc(e.text).replace(/\{(\d+)\}/g,function(m,n){return '<span class="gapnum">('+n+')</span><input class="txt" data-f="'+(n-1)+'" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Chỗ trống '+n+'">';});
      h+='<div class="story inline">'+t+'</div>';
      e.fields.forEach(function(f,i){h+='<div class="q gaprow" data-q="'+i+'"><span class="num">'+(i+1)+'</span><span class="muted">Chỗ trống '+(i+1)+'</span>'+whyHtml(f.a[0],f.why)+'</div>';});
    }else{
      if(e.text&&e.showText)h+='<div class="story">'+esc(e.text)+'</div>';
      e.fields.forEach(function(f,i){h+='<div class="q" data-q="'+i+'"><span class="num">'+(i+1)+'</span>'+esc(f.q).replace("______",'<input class="txt" data-f="'+i+'" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Câu '+(i+1)+'">')+whyHtml(f.a[0],f.why)+'</div>';});
    }
  }
  else if(e.kind==="bank"){
    h+='<p><b>Các từ để chọn:</b></p><div class="bankbox">'+e.bank.map(function(w){return '<span>'+esc(w)+'</span>';}).join("")+'</div>';
    e.qs.forEach(function(q,i){h+='<div class="q" data-q="'+i+'"><span class="num">'+(i+1)+'</span>'+esc(q.q)+'<div style="margin-top:6px">'+selHtml("b"+i,e.bank)+'</div>'+whyHtml(q.a,q.why)+'</div>';});
  }
  else if(e.kind==="gap"){
    if(!e.mcGaps)h+='<p><b>Các từ để chọn:</b></p><div class="bankbox">'+e.bank.map(function(w){return '<span>'+esc(w)+'</span>';}).join("")+'</div>';
    var tx=esc(e.text).replace(/\{(\d+)\}/g,function(m,n){var g=e.gaps[n-1];return '<span class="gapnum">('+n+')</span>'+selHtml("g"+(n-1),e.mcGaps?g.opts:e.bank);});
    h+='<div class="story inline">'+tx+'</div>';
    e.gaps.forEach(function(g,i){h+='<div class="q gaprow" data-q="'+i+'"><span class="num">'+(i+1)+'</span><span class="muted">Chỗ trống '+(i+1)+'</span>'+whyHtml(e.mcGaps?g.opts[g.a]:g.a,g.why)+'</div>';});
    if(e.titleQ){var tq=e.titleQ;h+='<div class="q" data-q="title"><span class="num">★</span><b>'+esc(tq.q)+'</b>'+optsHtml("title",tq.opts)+whyHtml(tq.opts[tq.a],tq.why)+'</div>';}
  }
  else if(e.kind==="colour"){
    h+='<div class="scene">'+esc(e.scene)+'</div><p><b>1. Chọn màu:</b></p><div class="palette">'+e.palette.map(function(p){return '<button class="sw" data-c="'+p[0]+'" style="background:'+p[1]+'" title="'+p[0]+'">'+p[0]+'</button>';}).join("")+'<button class="sw" data-c="" style="background:#fff;color:#334155;text-shadow:none" title="xóa">xóa</button></div>';
    h+='<p><b>2. Chạm vào đồ vật để tô:</b></p><div class="beach">'+e.items.map(function(it){return '<div class="itemwrap"><button class="item'+(it.big?" big":"")+'" data-it="'+it.id+'" aria-label="'+esc(it.label)+'">'+it.e+'<small>'+esc(it.label)+'</small></button></div>';}).join("")+'</div>';
    e.targets.forEach(function(t,i){h+='<div class="q gaprow" data-q="'+i+'"><span class="num">'+(i+1)+'</span><span class="muted">Màu số '+(i+1)+'</span>'+whyHtml(labelOf(e,t.id)+" → "+t.c,t.why)+'</div>';});
    if(e.write)h+='<div class="q" data-q="write"><span class="num">✍️</span>'+esc(e.write.q)+' <input class="txt" data-w autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Tên con thuyền">'+whyHtml(e.write.a[0].toUpperCase(),e.write.why)+'</div>';
  }
  else if(e.kind==="write"){
    h+='<div class="storypics">'+e.pics.map(function(p,i){return '<div class="sp"><div class="muted">Tranh '+(i+1)+'</div><div class="e">'+p[0]+'</div><small class="muted">'+esc(p[1])+'</small></div>';}).join("")+'</div>';
    h+='<p>Từ gợi ý: '+e.words.map(function(w){return '<span class="tag">'+esc(w)+'</span>';}).join(" ")+'</p>';
    h+='<textarea id="wr" placeholder="Write your story here…" spellcheck="true" aria-label="Bài viết"></textarea><div class="row"><span class="wcount" id="wc">0 từ</span><span class="muted">(cần ít nhất '+e.min+' từ)</span></div>';
    h+='<div class="why" id="sample" style="background:#ecfccb">📝 <b>Bài mẫu:</b> '+esc(e.sample)+' <button class="btn small" id="sayS">🔊 Nghe bài mẫu</button><br><b>Tự kiểm tra:</b> Em đã viết về cả 3 tranh chưa? Dùng thì quá khứ chưa? Có dấu chấm và chữ hoa đầu câu chưa?</div>';
  }
  return h;
}
function labelOf(e,id){for(var i=0;i<e.items.length;i++)if(e.items[i].id===id)return e.items[i].label;return id;}
function bindBody(e,body){
  if(e.kind==="mc"){var b=body.querySelectorAll("[data-qs]");for(var i=0;i<b.length;i++)b[i].onclick=function(){TTS.say(e.qs[+this.getAttribute("data-qs")].script);};}
  if(e.kind==="colour"){
    var cur=null, sws=body.querySelectorAll(".sw"), its=body.querySelectorAll(".item"), map={};
    e.palette.forEach(function(p){map[p[0]]=p[1];});
    for(var s=0;s<sws.length;s++)sws[s].onclick=function(){for(var x=0;x<sws.length;x++)sws[x].classList.remove("on");this.classList.add("on");cur=this.getAttribute("data-c");};
    for(var t=0;t<its.length;t++)its[t].onclick=function(){
      if(body.classList.contains("done"))return;
      if(cur===null){toast("Em chọn một màu trước nhé 🎨");return;}
      this.setAttribute("data-col",cur);this.style.background=cur?map[cur]:"#ffffffaa";
    };
  }
  if(e.kind==="write"){
    var ta=body.querySelector("#wr"), wc=body.querySelector("#wc");
    ta.value=store.get("write_"+e.id,"");
    var upd=function(){var n=(ta.value.trim().match(/[A-Za-z']+/g)||[]).length;wc.textContent=n+" từ";wc.style.color=n>=e.min?"var(--green)":"var(--ink)";store.set("write_"+e.id,ta.value);};
    ta.oninput=upd;upd();
    body.querySelector("#sayS").onclick=function(){TTS.say(e.sample);};
  }
}
function radioVal(body,name){var r=body.querySelector('input[name="'+name+'"]:checked');return r?+r.value:null;}
function markOpts(q,correct,chosen){var ls=q.querySelectorAll(".opt");for(var i=0;i<ls.length;i++){var k=+ls[i].getAttribute("data-k");if(k===correct)ls[i].classList.add("right");else if(k===chosen)ls[i].classList.add("wrong");}var ins=q.querySelectorAll("input");for(var j=0;j<ins.length;j++)ins[j].disabled=true;}
function mark(q,ok){if(q){q.classList.add(ok?"ok":"bad");}}
function checkBody(e,body){
  var score=0,total=0;
  function qel(i){return body.querySelector('[data-q="'+i+'"]');}
  if(e.kind==="match"){
    var letters=e.people.map(function(p){return p.id;});
    e.names.forEach(function(n,i){total++;var v=radioVal(body,"m"+i),ok=v!==null&&letters[v]===n.a;if(ok)score++;mark(qel(i),ok);markOpts(qel(i),letters.indexOf(n.a),v);});
  }
  else if(e.kind==="mc"){
    e.qs.forEach(function(q,i){total++;var v=radioVal(body,"q"+i),ok=v===q.a;if(ok)score++;mark(qel(i),ok);markOpts(qel(i),q.a,v);});
  }
  else if(e.kind==="input"){
    e.fields.forEach(function(f,i){total++;var inp=body.querySelector('[data-f="'+i+'"]'),ok=matches(inp.value,f.a);if(ok)score++;inp.classList.add(ok?"ok-in":"bad-in");inp.disabled=true;mark(qel(i),ok);});
  }
  else if(e.kind==="bank"){
    e.qs.forEach(function(q,i){total++;var s=body.querySelector('[name="b'+i+'"]'),ok=s.value===q.a;if(ok)score++;s.classList.add(ok?"ok-in":"bad-in");s.disabled=true;mark(qel(i),ok);});
  }
  else if(e.kind==="gap"){
    e.gaps.forEach(function(g,i){total++;var s=body.querySelector('[name="g'+i+'"]'),ans=e.mcGaps?g.opts[g.a]:g.a,ok=s.value===ans;if(ok)score++;s.classList.add(ok?"ok-in":"bad-in");s.disabled=true;mark(qel(i),ok);});
    if(e.titleQ){total++;var v=radioVal(body,"title"),ok=v===e.titleQ.a;if(ok)score++;mark(qel("title"),ok);markOpts(qel("title"),e.titleQ.a,v);}
  }
  else if(e.kind==="colour"){
    e.targets.forEach(function(t,i){total++;var it=body.querySelector('[data-it="'+t.id+'"]'),ok=it.getAttribute("data-col")===t.c;if(ok)score++;it.classList.add(ok?"ok-it":"bad-it");mark(qel(i),ok);});
    if(e.write){total++;var w=body.querySelector("[data-w]"),okw=matches(w.value,e.write.a);if(okw)score++;w.classList.add(okw?"ok-in":"bad-in");w.disabled=true;mark(qel("write"),okw);}
  }
  return {score:score,total:total};
}
function checkWrite(e,body){
  var ta=body.querySelector("#wr"), n=(ta.value.trim().match(/[A-Za-z']+/g)||[]).length;
  body.classList.add("done");
  var res=document.getElementById("res");
  var pct=n>=e.min?100:Math.round(n/e.min*100);
  saveScore(e.id,pct);
  res.innerHTML='<div class="score">'+n+' từ</div><div class="stars">'+starStr(starsFor(pct))+'</div><p>'+(n>=e.min?"Em đã viết đủ số từ. So bài của em với bài mẫu bên trên nhé!":"Em cần viết thêm "+(e.min-n)+" từ nữa. Hãy kể thêm về từng bức tranh.")+'</p><p class="muted">Bài viết không chấm tự động. Sao ở đây chỉ tính theo số từ, nhờ thầy cô hoặc bố mẹ đọc giúp nhé.</p>';
  res.classList.add("show");
  res.scrollIntoView({behavior:"smooth",block:"center"});
}

/* ---------- NÓI ---------- */
function speakingHome(){
  var h='<a class="back" href="#home">← Trang chủ</a><h1>🗣️ Nói <span class="en">Speaking</span></h1><p class="muted">Nói to thành tiếng nhé! Bấm 🔊 để nghe câu hỏi, 🎤 để máy nghe em nói (nếu trình duyệt hỗ trợ), và “Xem câu mẫu” để so sánh.</p><div class="grid">';
  [["diff","🔍"],["info","💬"],["story","📚"],["personal","🙋"]].forEach(function(s){var P=D.speaking[s[0]],b=best("S-"+s[0]);h+=card("#speaking-"+s[0],s[1],P.title,P.en,b===null?'<span class="muted" style="font-size:14px">Chưa luyện</span>':"⭐⭐⭐");});
  app.innerHTML=h+'</div>';
}
function speakDone(key){return '<div class="row" style="margin-top:16px"><button class="btn green" id="sdone">✅ Em đã luyện xong phần này</button></div>';}
function bindDone(key){document.getElementById("sdone").onclick=function(){saveScore(key,100);confetti();toast("Giỏi lắm! Em đã luyện xong 🎉");};}
function speakingPart(part){
  var P=D.speaking[part]; if(!P){speakingHome();return;}
  var h='<a class="back" href="#speaking">← Nói</a><h1>'+esc(P.title)+' <span class="en">'+esc(P.en)+'</span></h1><div class="tip">'+esc(P.tip)+'</div><div class="panel" id="sbody"></div>';
  app.innerHTML=h;
  var b=document.getElementById("sbody");
  if(part==="diff"){
    var x='<div class="diffwrap"><div class="pic"><h3>Tranh A</h3><div class="cells">'+P.cells.map(function(c){return '<div class="cell">'+c.a+'</div>';}).join("")+'</div></div><div class="pic"><h3>Tranh B (chạm vào ô khác)</h3><div class="cells">'+P.cells.map(function(c,i){return '<button class="cell" data-i="'+i+'">'+c.b+'</button>';}).join("")+'</div></div></div>';
    x+='<div class="row" style="margin-top:12px"><button class="btn" id="chk">🔍 Kiểm tra</button><span class="muted">Có '+P.cells.filter(function(c){return c.diff;}).length+' điểm khác nhau.</span></div><div id="dres"></div>'+speakDone();
    b.innerHTML=x;
    var cells=b.querySelectorAll("button.cell");
    for(var i=0;i<cells.length;i++)cells[i].onclick=function(){this.classList.toggle("pick");};
    document.getElementById("chk").onclick=function(){
      var found=0,wrongPick=0,out='<h3 style="margin-top:12px">Nói thành câu như sau:</h3>';
      P.cells.forEach(function(c,i){var el=cells[i],picked=el.classList.contains("pick");el.classList.remove("pick");
        if(c.diff){el.classList.add(picked?"found":"miss");if(picked)found++;out+='<div class="q"><button class="btn small" data-say="'+i+'">🔊</button> '+(picked?"✅":"👀")+' '+esc(c.say)+'</div>';}
        else if(picked)wrongPick++;});
      document.getElementById("dres").innerHTML='<p><b>Em tìm được '+found+' / '+P.cells.filter(function(c){return c.diff;}).length+' điểm khác.</b>'+(wrongPick?' ('+wrongPick+' ô em chọn thật ra giống nhau.)':'')+'</p>'+out;
      var sb=document.querySelectorAll("#dres [data-say]");for(var k=0;k<sb.length;k++)sb[k].onclick=function(){TTS.say(P.cells[+this.getAttribute("data-say")].say);};
    };
    bindDone("S-diff");
  }
  else if(part==="info"){
    var y='<h3>Bước 1: Trả lời câu hỏi về thẻ thông tin này</h3><table class="infocard"><tr><td colspan="2" style="font-size:20px">🧒 '+esc(P.card.name)+'</td></tr>'+P.card.rows.map(function(r){return '<tr><td>'+esc(r[0])+'</td><td>'+esc(r[1])+'</td></tr>';}).join("")+'</table>';
    P.answer.forEach(function(q,i){y+=qaRow("a"+i,q[0],q[1],true);});
    y+='<h3 style="margin-top:18px">Bước 2: Em hỏi về kỳ nghỉ của Peter</h3><p class="muted">Nhìn gợi ý, tự đặt câu hỏi, nói to rồi bấm “Xem câu mẫu”.</p>';
    P.ask.forEach(function(q,i){y+='<div class="q"><span class="num">'+(i+1)+'</span><b>'+esc(q[0])+'</b> <button class="btn small ghost" data-mic="k'+i+'">🎤 Nói</button> <button class="btn small amber" data-show="k'+i+'">Xem câu mẫu</button><div class="heard" id="hk'+i+'"></div><div class="model" id="mk'+i+'">❓ '+esc(q[1])+' <button class="btn small" data-tts="'+esc(q[1])+'">🔊</button><br>💬 Peter: '+esc(q[2])+'</div></div>';});
    b.innerHTML=y+speakDone();
    bindQA(b);bindDone("S-info");
  }
  else if(part==="story"){
    var z='<h3>📖 '+esc(P.name)+'</h3><div class="storypics">'+P.pics.map(function(p,i){return '<div class="sp"><div class="muted">Tranh '+(i+1)+'</div><div class="e">'+p[0]+'</div><div style="font-size:15px">'+esc(p[1])+'</div><div class="row" style="justify-content:center;margin-top:6px"><button class="btn small ghost" data-mic="s'+i+'">🎤</button><button class="btn small amber" data-show="s'+i+'">Câu mẫu</button></div><div class="heard" id="hs'+i+'"></div><div class="model'+(i===0?" show":"")+'" id="ms'+i+'">'+esc(p[2])+' <button class="btn small" data-tts="'+esc(p[2])+'">🔊</button></div></div>';}).join("")+'</div>';
    z+='<div class="row" style="margin-top:12px"><button class="btn" id="allStory">🔊 Nghe cả câu chuyện mẫu</button></div>';
    b.innerHTML=z+speakDone();
    bindQA(b);bindDone("S-story");
    document.getElementById("allStory").onclick=function(){TTS.say(P.pics.map(function(p){return ["N",p[2]];}));};
  }
  else if(part==="personal"){
    var w='';P.qs.forEach(function(q,i){w+=qaRow("p"+i,q[0],q[1],false);});
    b.innerHTML=w+speakDone();
    bindQA(b);bindDone("S-personal");
  }
}
function qaRow(id,q,model,isAnswer){
  return '<div class="q"><button class="btn small" data-tts="'+esc(q)+'">🔊</button> <b>'+esc(q)+'</b><div class="row" style="margin-top:6px"><button class="btn small ghost" data-mic="'+id+'">🎤 Em trả lời</button><button class="btn small amber" data-show="'+id+'">Xem câu mẫu</button></div><div class="heard" id="h'+id+'"></div><div class="model" id="m'+id+'">💬 '+esc(model)+' <button class="btn small" data-tts="'+esc(model)+'">🔊</button></div></div>';
}
function bindQA(root){
  var t=root.querySelectorAll("[data-tts]");for(var i=0;i<t.length;i++)t[i].onclick=function(){TTS.say(this.getAttribute("data-tts"));};
  var s=root.querySelectorAll("[data-show]");for(var j=0;j<s.length;j++)s[j].onclick=function(){document.getElementById("m"+this.getAttribute("data-show")).classList.add("show");};
  var m=root.querySelectorAll("[data-mic]");for(var k=0;k<m.length;k++)m[k].onclick=function(){var id=this.getAttribute("data-mic");listenOnce(function(txt){document.getElementById("h"+id).textContent="🎤 Máy nghe được: “"+txt+"”";});};
}

/* ---------- KIỂM TRA NHANH ---------- */
function testView(){
  app.innerHTML='<a class="back" href="#home">← Trang chủ</a><h1>⏱️ Kiểm tra nhanh <span class="en">Quick test</span></h1><div class="panel" id="tbody"></div>';
  var all=[];D.vocab.forEach(function(t){t.words.forEach(function(w){all.push({w:w,t:t});});});
  var rounds=[];
  sample(D.grammar,8).forEach(function(g){rounds.push({tag:"Ngữ pháp",prompt:esc(g.q),promptCls:"text",opts:shuffle(g.opts.map(function(o){return {html:esc(o),val:o};})),answer:g.opts[g.a],why:g.why});});
  sample(all,6).forEach(function(x){var others=sample(x.t.words.filter(function(y){return y[1]!==x.w[1];}),3);rounds.push({tag:"Nhìn hình chọn từ",prompt:x.w[0],opts:shuffle([x.w].concat(others)).map(function(o){return {html:esc(o[1]),val:o[1]};}),answer:x.w[1],why:x.w[1]+" = "+x.w[2],speakAfter:x.w[1]});});
  sample(all,6).forEach(function(x){var others=sample(x.t.words.filter(function(y){return y[1]!==x.w[1];}),3);rounds.push({tag:"Nghe chọn hình",speak:x.w[1],prompt:'<button class="btn" data-say>🔊 Nghe lại</button>',promptCls:"text",opts:shuffle([x.w].concat(others)).map(function(o){return {html:o[0],val:o[1],emo:true};}),answer:x.w[1],why:x.w[0]+" "+x.w[1]+" = "+x.w[2]});});
  rounds=shuffle(rounds);
  runQuiz(document.getElementById("tbody"),rounds,"TEST",{intro:"20 câu trộn ngẫu nhiên: ngữ pháp, từ vựng, nghe. Mỗi lần làm là một đề khác.",again:testView});
}

/* ---------- TIẾN ĐỘ ---------- */
function progressView(){
  var keys=allKeys(),got=0,done=0;
  var rows=keys.map(function(k){var b=best(k[0]);if(b!==null){done++;got+=starsFor(b);}return '<tr><td>'+esc(k[1])+'</td><td style="white-space:nowrap">'+(b===null?'<span class="muted">chưa làm</span>':starStr(starsFor(b))+' '+b+'%')+'</td></tr>';}).join("");
  app.innerHTML='<a class="back" href="#home">← Trang chủ</a><h1>⭐ Tiến độ của em</h1><div class="panel"><div class="row"><div class="card" style="flex:1"><div class="big">⭐</div><h3>'+got+' / '+keys.length*3+' sao</h3></div><div class="card" style="flex:1"><div class="big">✅</div><h3>'+done+' / '+keys.length+' bài đã làm</h3></div></div>'+
  '<table class="progress-list" style="margin-top:12px">'+rows+'</table><div class="row" style="margin-top:14px"><button class="btn ghost" id="wipe">🧹 Xóa tiến độ trên máy này</button></div></div>';
  var wb=document.getElementById("wipe");wb.onclick=function(){if(wb.getAttribute("data-sure")){store.set("progress",{});progressView();toast("Đã xóa tiến độ");}else{wb.setAttribute("data-sure","1");wb.textContent="⚠️ Bấm lần nữa để xóa hẳn";}};
}

route();
})();
