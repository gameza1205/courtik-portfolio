(() => {
  const questions=document.querySelectorAll('.faq-row button');
  for(const button of questions){
    button.addEventListener('click',()=>{
      for(const row of questions){
        const open=row===button;
        row.setAttribute('aria-expanded',String(open));
        document.getElementById(row.getAttribute('aria-controls')).toggleAttribute('inert',!open);
      }
    });
  }
})();
(() => {
  'use strict';
  const $ = (selector,root=document)=>root.querySelector(selector);
  const all = (selector,root=document)=>[...root.querySelectorAll(selector)];
  const nav = $('#nav'), menu = $('.mobile-nav'), mast = $('.mast'), links=all('.nav a');
  const sections=links.map(a=>$(a.hash));
  // Two independent selectors share a chain. A clutch allows the outer ring
  // to rotate while the unheld selector returns to the chosen detent.
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const motion=()=>!reduced.matches&&!$('.hero').classList.contains('paused');
  function transmission(){
    const shafts=[0,1].map(()=>({input:0,hub:0,rim:0,rest:0,render:null,load:0}));
    let raf=0,last=0;
    function frame(t){
      raf=0;
      const dt=last?Math.min(.12,Math.max(0,(t-last)/1000)):1/60;
      last=t;
      const enabled=motion()&&!document.hidden;
      let moving=false;
      for(const s of shafts){
        // Tension first reaches the chain, then the opposite rim. Integrate
        // small intervals so the delay is consistent on slower displays.
        let left=dt;
        while(left>0){
          const h=Math.min(left,1/120);
          s.hub+=(s.input-s.hub)*(1-Math.exp(-h*24));
          s.rim+=(s.hub-s.rim)*(1-Math.exp(-h*14));
          s.rest+=(s.rim-s.rest)*(1-Math.exp(-h*4.8));
          left-=h;
        }
        const gap=Math.abs(s.input-s.hub)+Math.abs(s.hub-s.rim)+Math.abs(s.rim-s.rest);
        if(!enabled||gap<.0009)s.hub=s.rim=s.rest=s.input;
        else moving=true;
        s.load=enabled?Math.min(1,Math.abs(s.input-s.hub)*5+Math.abs(s.hub-s.rim)*2):0;
      }
      const [a,b]=shafts;
      for(let i=0;i<2;i++){
        const s=shafts[i],other=shafts[1-i];
        const pull=-.28*Math.tanh(2.35*(other.rim-other.rest));
        s.render?.(pull,other.rim,Math.min(1,s.load+other.load));
      }
      document.dispatchEvent(new CustomEvent('wheel-drive',{detail:{
        links:2*(a.hub-b.hub),load:Math.max(a.load,b.load),source:a.load>=b.load?0:1
      }}));
      if(moving)raf=requestAnimationFrame(frame);
      else last=0;
    }
    return {
      bind(i,fn){shafts[i].render=fn},
      turn(i,amount){
        if(!motion()||!amount)return;
        shafts[i].input+=amount;
        if(!raf)raf=requestAnimationFrame(frame);
      }
    };
  }
  const drive=transmission();

  // Shared navigation for page scroll, direct links, swipes and keyboard.
  const page=$('#projects'),cards=all('.wheel-card'),stories=all('.wheel-story');
  const anchors=all('.project-anchor').map(el=>'#'+el.id),track=$('.deck'),spreads=all('.spread');
  const backdrop=$('#studio .tint');
  const mod=n=>(n+cards.length)%cards.length;
  const stage=$('.showcase',page);
  let active=-1,shown=-1,tour,fadeTimer;

  function showProject(n){
    if(n===shown)return;
    const moveFocus=shown>=0&&spreads[shown].contains(document.activeElement);
    shown=n;
    spreads.forEach((panel,i)=>{
      panel.inert=i!==n;
      panel.setAttribute('aria-hidden',String(i!==n));
      panel.classList.toggle('onstage',i===n);
      stories[i].toggleAttribute('data-current',i===n);
    });
    $('[role="status"].wheel-live').textContent=stories[n].querySelector('h3').textContent+', проект '+(n+1)+' из '+cards.length;
    backdrop.dataset.scene=page.dataset.scene=spreads[n].classList[1];
    if(moveFocus)cards[n].focus({preventScroll:true});
  }

  function finishFocus(){
    stage.removeEventListener('transitionend',finishBlend);
    clearTimeout(fadeTimer);
    stage.classList.remove('dimming','changing');
    for(const panel of spreads)panel.classList.remove('leaving');
    showProject(active);
  }
  function canFade(){
    return !document.documentElement.classList.contains('flinging')&&shown>=0&&motion()&&tour?.nearProjects()&&!document.hidden;
  }
  function blendPreviews(){
    if(active===shown||!canFade())return finishFocus();
    // Only switch the palette once the old waves and copy have disappeared.
    spreads[shown].classList.add('leaving');
    stage.classList.replace('dimming','changing');
    showProject(active);
    // Keep both panels until the incoming image actually finishes rendering.
    stage.addEventListener('transitionend',finishBlend);
    fadeTimer=setTimeout(finishBlend,1600); // Transition cancelled or suppressed.
  }
  function finishBlend(event){
    if(event&&(event.target!==spreads[shown]||event.propertyName!=='opacity'))return;
    stage.removeEventListener('transitionend',finishBlend);
    clearTimeout(fadeTimer);
    stage.classList.remove('changing');
    spreads.forEach(panel=>panel.classList.remove('leaving'));
    if(active!==shown)startFade();
  }
  document.addEventListener('courtik-fling',finishFocus);
  function startFade(){
    if(!canFade())return finishFocus();
    // A quick scroll can change the destination without replaying the fade.
    // Backtracking before the preview changes restores the current project.
    if(stage.classList.contains('changing'))return;
    if(active===shown)return finishFocus();
    if(stage.classList.contains('dimming'))return;
    const fadeOut=210;
    stage.style.setProperty('--waves-out',fadeOut+'ms');
    stage.classList.add('dimming');
    fadeTimer=setTimeout(blendPreviews,fadeOut+160);
  }
  function chooseProject(index,dir=1,write=true){
    const n=mod(index);
    if(active===n)return;
    const prev=active;
    active=n;
    if(write&&anchors.includes(location.hash))history.replaceState(null,'',anchors[n]);
    if(prev>=0&&!document.documentElement.classList.contains("flinging"))drive.turn(0,dir*Math.min(mod(prev-n),mod(n-prev)));
    startFade();
  }
  reduced.addEventListener('change',()=>{if(reduced.matches)finishFocus()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finishFocus()});
  function jump(index){
    const n=mod(index);
    chooseProject(n,index<active?-1:1);
    tour?.seek('projects',n);
  }
  // Keep the controls outside the swipe surface. Measure the actual gutters.
  const moons=[];
  for(const direction of [-1,1]){
    const moon=document.createElement('button');
    const left=direction<0, key=left?'moon-prev':'moon-next';
    moon.type='button';
    moon.className='moon '+key;
    moon.setAttribute('aria-label',left?'Предыдущий проект':'Следующий проект');
    moon.innerHTML=`<span class="moon-shift"><svg aria-hidden="true" viewBox="0 0 160 360">
      <defs>
        <linearGradient id="${key}-light" x1="0" x2=".18" y1="0" y2="1">
          <stop stop-color="currentColor" stop-opacity=".16"/>
          <stop offset=".25" stop-color="currentColor"/>
          <stop offset=".46" stop-color="white"/>
          <stop offset=".59" stop-color="var(--ice)"/>
          <stop offset=".82" stop-color="currentColor"/>
          <stop offset="1" stop-color="currentColor" stop-opacity=".05"/>
        </linearGradient>
        <path id="${key}-body" d="M142 15 C-14 80 -14 280 142 345 C18 274 18 86 142 15Z"/>
      </defs>
      <g class="moon-float">
        <path d="M111 12 C-22 98 -22 262 111 348" fill="none" stroke="currentColor" opacity=".46" stroke-width=".8"/>
        <path d="M85 34 C-17 121 -17 239 85 326" fill="none" stroke="var(--ice)" opacity=".32" stroke-width=".65" stroke-dasharray="1 6"/>
        <use href="#${key}-body" fill="currentColor" style="filter:blur(13px)" opacity=".8"/>
        <use href="#${key}-body" fill="url(#${key}-light)"/>
        <path d="M142 15 C18 86 18 274 142 345" stroke="white" opacity=".7" fill="none" stroke-width=".95"/>
        <g fill="var(--ice)"><circle cx="24" cy="118" r="2"/><circle cx="60" cy="298" r="1.4"/><circle cx="96" cy="23" r="1.2"/></g>
        <path class="moon-spark" d="M111 12 C-22 98 -22 262 111 348" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="round" pathLength="100" stroke-dasharray=".5 100"/>
      </g>
      <path class="moon-arrow" d="M111 164 L95 180 111 196" stroke="var(--ice)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </svg></span>`;
    stage.append(moon);
    moons.push(moon);
    moon.addEventListener('click',()=>jump(active+direction));
    const shift=moon.firstElementChild;
    moon.addEventListener('pointermove',e=>{
      if(!motion()||e.pointerType==='touch')return;
      const r=moon.getBoundingClientRect();
      shift.style.transform='translate('+((e.clientX-r.left-r.width/2)*.17)+'px,'+((e.clientY-r.top-r.height/2)*.11)+'px)';
    });
    moon.addEventListener('pointerleave',()=>shift.style.transform='');
  }
  const cover=page.querySelector('.cover');
  const fitMoons=()=>{
    const gap=Math.max(0,(stage.clientWidth-cover.offsetWidth)/2);
    for(const moon of moons){
      moon.style.width=Math.max(0,gap-2)+'px';
      moon.style.height=Math.min(cover.offsetHeight*.91,gap*2.35)+'px';
    }
  };
  const moonSize=new ResizeObserver(fitMoons);
  moonSize.observe(stage);moonSize.observe(cover);fitMoons();
  function fromHash(){
    const idx=anchors.indexOf(location.hash);
    if(idx>=0)chooseProject(idx,idx<active?-1:1,false);
  }
  chooseProject(Math.max(0,anchors.indexOf(location.hash)),1,false);
  addEventListener('hashchange',fromHash);
  addEventListener('pageshow',fromHash);
  page.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home'||e.key==='End')jump(e.key==='Home'?0:cards.length-1);
    else jump(active+(e.key==='ArrowRight'?1:-1));
  });
  let drag=null,suppress=false;
  track.addEventListener('dragstart',e=>e.preventDefault());
  track.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    suppress=false;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,index:active};
  });
  track.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!suppress&&Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>8){drag=null;return}
    // A horizontal gesture selects a direction only. Never drag the artwork.
    if(!suppress&&Math.abs(dx)>9){
      suppress=true;
      track.setPointerCapture(e.pointerId);
    }
  });
  function drop(e){
    if(!drag||e.pointerId!==undefined&&e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x,{index}=drag;
    drag=null;
    if(active===index&&e.type==='pointerup'&&suppress&&Math.abs(dx)>34)jump(active-Math.sign(dx));
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture','blur'])window.addEventListener(name,drop);
  track.addEventListener('click',e=>{
    if(suppress&&e.detail){e.preventDefault();e.stopPropagation();suppress=false}
  },true);

  $('#year').textContent=String(new Date().getFullYear());
  function mobile(open){
    nav.classList.toggle('visible',open);
    menu.setAttribute('aria-expanded',String(open));
    menu.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню');
    $('use',menu).setAttribute('href',open?'#i-close':'#i-menu');
  }
  menu.addEventListener('click',()=>mobile(!nav.classList.contains('visible')));
  document.addEventListener('click',e=>{if(!menu.contains(e.target))mobile(false)});
  document.addEventListener('focusin',e=>{if(!mast.contains(e.target)&&nav.classList.contains('visible'))mobile(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('visible')){mobile(false);menu.focus()}});
  function current(){
    const extent=document.documentElement.scrollHeight-innerHeight;
    const atEnd=scrollY>=extent-4;
    $('.read-line').style.transform='scaleX('+Math.max(0,Math.min(1,scrollY/Math.max(1,extent)))+')';
    mast.classList.toggle('scrolled',scrollY>20);
    let active=-1;
    for(let i=0;i<sections.length;i++){
      if(sections[i].getBoundingClientRect().top<=Math.max(mast.offsetHeight+80,innerHeight*.44))active=i;
    }
    if(atEnd)active=sections.length-1;
    links.forEach((a,i)=>{
      if(a.classList.contains('active')===(i===active)) return;
      a.classList.toggle('active',i===active);
      if(i===active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
    });
  }
  let waiting=false;
  function checkSection(){
    if(!waiting)requestAnimationFrame(()=>{waiting=false;current()});
    waiting=true;
  }
  addEventListener('scroll',checkSection,{passive:true});
  addEventListener('resize',()=>{checkSection();if(innerWidth>760)mobile(false)});
  current();
  new ResizeObserver(checkSection).observe(document.body);
  const plans=[
    {
      title:'Сайт для бизнеса',duration:'Ориентир — 1–2 недели',
      text:'Соберу лендинг или сайт компании с услугами, примерами работ и заявками в Telegram. Срок зависит от числа страниц и готовности материалов.',
      stages:[
        ['Задача и структура','Обсуждаем аудиторию и главное действие на сайте. Составляю карту страниц и список нужных текстов и фотографий.'],
        ['Дизайн и прототип','Собираю кликабельный макет главной страницы. Вместе проверяем путь от первого экрана до заявки на телефоне и компьютере.'],
        ['Вёрстка и разработка','Собираю адаптивные страницы, добавляю анимации, подключаю формы и настраиваю отправку заявок.'],
        ['Проверка и запуск','Проверяю скорость загрузки, ссылки и формы в разных браузерах. Настраиваю домен и показываю, как обновлять контент.']
      ]
    },
    {
      title:'Веб-сервис',duration:'Ориентир — 4–8 недель',
      text:'Сделаю сервис с личным кабинетом, расчётом цены или бронированием. Сначала выберем ключевые функции первой версии.',
      stages:[
        ['Сценарии и роли','Определяем, что могут делать клиенты и сотрудники. Выбираем сценарии, без которых первую версию нельзя запустить.'],
        ['Прототип и данные','Собираю прототип ключевых экранов, проектирую базу данных и описываю обмен данными с внешними сервисами.'],
        ['Разработка сервиса','Связываю интерфейс с сервером, добавляю авторизацию и права доступа. Показываю работающие функции по мере готовности.'],
        ['Тесты и выпуск','Проверяю основные сценарии и обработку ошибок. Разворачиваю приложение, настраиваю мониторинг и передаю документацию.']
      ]
    },
    {
      title:'Telegram-бот',duration:'Ориентир — 3–7 дней',
      text:'Соберу бота, который запишет клиента, напомнит о визите и сообщит о переносе. Срок зависит от сценариев и интеграций.',
      stages:[
        ['Схема диалога','Разбираем типичные обращения клиентов. Продумываю сообщения, кнопки и переходы между шагами.'],
        ['Прототип бота','Запускаю тестовый диалог в Telegram. Проверяем, как пользователь выбирает услугу, уточняет детали и подтверждает заявку.'],
        ['Логика и интеграции','Подключаю хранилище заявок и настраиваю уведомления. Если нужно, связываю бота с календарём или CRM.'],
        ['Проверка и запуск','Тестирую повторные заявки, отмену и возврат на шаг назад. Запускаю бота на сервере и передаю инструкцию по управлению.']
      ]
    }
  ];
  let picked=0, stepIndex=0;
  const stepTabs=all('.step-nav button');
  function selectStep(n,force=false){
    if(n===stepIndex&&!force)return;
    const d=n<stepIndex?-1:1;stepIndex=n;
    const steps=all('#steps .beat');
    stepTabs.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(i===n));
      b.setAttribute('aria-label','0'+(i+1)+'. '+plans[picked].stages[i][0]);
      b.classList.toggle('seen',i<n);
      steps[i].hidden=i!==n;
    });
    if(!motion()||force||document.documentElement.classList.contains('flinging'))return;
    [...steps[n].children].forEach((el,i)=>{
      el.getAnimations().forEach(a=>a.cancel());
      el.animate([{opacity:0,transform:'translateY('+(d*26)+'px)',clipPath:d>0?'inset(0 0 70%)':'inset(70% 0 0)'},
        {opacity:1,transform:'none',clipPath:'inset(0)'}],{duration:490,easing:'cubic-bezier(.19,.8,.2,1)',delay:i*65,fill:'backwards'});
    });
  }
  function goToStep(index){
    const n=Math.max(0,Math.min(index,3));
    selectStep(n);
    tour?.seek('plan',n);
  }
  stepTabs.forEach((button,n)=>button.onclick=()=>goToStep(n));
  $('.step-nav').addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    goToStep(e.key==='Home'?0:e.key==='End'?3:stepIndex+(e.key==='ArrowRight'?1:-1));
    stepTabs[stepIndex].focus({preventScroll:true});
  });
  function setPlan(n){
    picked=n;
    const plan=plans[n];
    const sample=$('.plan-example');
    sample.href=['#boroda','#work-apex','#work-kadr'][n];
    sample.textContent=['Пример сайта — «Борода»','Пример сервиса — Apex Drive','Пример бота — «Кадр»'][n];
    $('#plan-title').textContent=plan.title;
    $('#plan-text').textContent=plan.text;
    $('#steps').replaceChildren(...plan.stages.map(([title,text],i)=>{
      const item=document.createElement('div'), head=document.createElement('h3');
      const note=document.createElement('p');
      head.textContent=title;note.textContent=text;item.className='beat';
      item.append(head,note);return item;
    }));
    selectStep(stepIndex,true);
  }
  function choices(selector,initial,action){
    const buttons=all(selector+' button');
    function activate(n){
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
      action(n);
    }
    buttons.forEach((b,i)=>b.addEventListener('click',()=>activate(i)));
    activate(initial);
  }
  const services=$('.services');
  function switchService(n){
    drive.turn(1,n-picked);
    setPlan(n);
    const buttons=all('.service-item');
    buttons.forEach((b,i)=>b.toggleAttribute('data-current',n===i));
    const angles=buttons.map((_,i)=>Math.sin((n-i)*Math.PI*2/3)*.29);
    services.dispatchEvent(new CustomEvent('service-angle',{detail:angles}));
    lastType=n;
    renderScope();
    if(motion()){
      for(const el of [$('.summary'),$('#options')]){
        el.getAnimations().forEach(a=>a.cancel());
        el.animate([{opacity:.3,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:380,easing:'ease-out'});
      }
    }
  }
  const modal=$('#modal'),body=$('#modal-body');
  function open(id,heading,kind='Демо проекта'){
    $('#modal-title').textContent=heading;$('#modal-kind').textContent=kind;
    body.replaceChildren($('#'+id).content.cloneNode(true));
    modal.showModal();modal.scrollTop=0;
    $('.close').focus({preventScroll:true});
  }
  $('.close').addEventListener('click',()=>modal.close());
  modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
  modal.addEventListener('close',()=>{body.replaceChildren()});
  $('.switch').addEventListener('click',()=>{
    open('link-view','Цепь','3D-модель');
    document.dispatchEvent(new Event('inspectChain'));
  });
  function rental(){
    const days=$('#days'),delivery=$('#delivery');
    const currency=new Intl.NumberFormat('ru-RU');
    const money=n=>currency.format(n)+' ₽';
    let rate;
    function update(){
      const d=Number(days.value),base=d*rate,discount=d>=7?base/10:0;
      const label=d===1||d===21?'день':([2,3,4,22,23,24].includes(d)?'дня':'дней');
      $('#days-label').textContent=d+' '+label;
      days.setAttribute('aria-valuetext',$('#days-label').textContent);
      $('#subtotal').textContent=d+' × '+money(rate)+' = '+money(base);
      $('#discount-row').hidden=!discount;
      $('#discount').textContent='−'+money(discount);
      $('#total').textContent=money(base-discount+(delivery.checked?2000:0));
      $('#rate').textContent=discount?'Скидка 10% за аренду от 7 дней уже учтена.':'До скидки 10% '+(d===6?'остался 1 день':'осталось '+(7-d)+(d<3?' дней':' дня'))+'.';
    }
    choices('.car-tabs',0,i=>{rate=[15000,17000,21000][i];update()});
    days.addEventListener('input',update);delivery.addEventListener('change',update);
  }

  // Local demo. A pending change never overwrites a confirmed slot.
  function kadr(){
    const feed=$('#chat-feed'),buttons=$('#chat-input'),start=$('#restart');
    const parts=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'numeric',year:'numeric'}).formatToParts(new Date());
    const date=Object.fromEntries(parts.map(p=>[p.type,Number(p.value)]));
    const tomorrow=new Date(Date.UTC(date.year,date.month-1,date.day+1));
    const dates=Array.from({length:3},(_,i)=>{
      const date=new Date(tomorrow);date.setUTCDate(tomorrow.getUTCDate()+i);
      return date.toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
    });
    const halls=['Циклорама','Лофт'];
    let room=0,day=0,time,booking=null;
    const label=b=>[halls[b.room],dates[b.day],b.time].join(' · ');
    function message(text,from='incoming'){
      const bubble=document.createElement('p');bubble.className=from;
      bubble.textContent=text;feed.append(bubble);
      while(feed.childElementCount>12)feed.firstElementChild.remove();
    }
    function ask(question,options,initial=false){
      if(!feed.childElementCount){
        const photo=document.createElement('img');
        photo.src='art/kadr.webp';photo.alt='Зал с белой циклорамой';
        feed.append(photo);
      }
      message(question);
      buttons.replaceChildren(...options.map(([text,action])=>{
        const reply=document.createElement('button');
        reply.type='button';reply.textContent=text;
        reply.addEventListener('click',()=>{message(text,'outgoing');action()});
        return reply;
      }));
      feed.scrollTop=feed.scrollHeight;
      if(!initial)buttons.firstElementChild.focus({preventScroll:true});
    }
    function begin(initial=false){
      booking=null;feed.replaceChildren();
      ask('Привет! Выберите зал для часовой съёмки.',halls.map((name,i)=>[name,()=>{room=i;pickDay()}]),initial);
    }
    function pickDay(){
      ask('На какой день показать свободное время?',[
        ...dates.map((date,i)=>[date,()=>{day=i;pickTime()}]),
        booking?['Оставить как было',()=>confirmed('Бронь осталась прежней.')]:['Другой зал',()=>begin()]
      ]);
    }
    function pickTime(){
      const slots=(room?['10:00','13:00','16:00','19:00']:['09:00','12:00','15:00','18:00'])
        .filter((t,i)=>i!==day&&!(booking&&booking.day===day&&booking.time===t));
      ask('Свободное время на '+dates[day]+'. Время московское.',[
        ...slots.map(t=>[t,()=>{time=t;review()}]),['Другая дата',pickDay]
      ]);
    }
    function review(){
      ask('Проверьте запись на один час.\n'+label({room,day,time}),[
        [booking?'Подтвердить перенос':'Подтвердить',()=>{
          const note=booking?'Запись перенесена.':'Пробная запись готова.';
          booking={room,day,time};confirmed(note);
        }],
        ['Другое время',pickTime],
        ...(booking?[['Оставить как было',()=>confirmed('Бронь осталась прежней.')]]:[])
      ]);
    }
    function confirmed(note){
      ask(note+'\n'+label(booking),[
        ['Перенести',pickDay],
        ['Отменить запись',()=>ask('Отменить эту запись?',[
          ['Да, отменить',()=>{booking=null;ask('Запись отменена.',[['Выбрать зал',()=>begin()]])}],
          ['Оставить',()=>confirmed('Запись сохранена.')]
        ])]
      ]);
    }
    start.onclick=()=>begin();begin(true);
  }

  function architecture(){
    const initial=$('#forma-info').textContent,headline=$('#room-name'),info=$('#forma-info');
    const notes=[
      'В центре дома находится гостиная. Через широкие двери внизу плана можно выйти прямо на террасу.',
      'Кухня слева от гостиной. Её отделяет короткая перегородка с проходом к обеденной зоне.',
      'Две спальни в правом крыле выходят окнами в сад. В каждую ведёт отдельный вход из гостиной.',
      'Кабинет рядом с входом. В него можно попасть из холла, минуя гостиную.',
      'Терраса идёт вдоль кухни и гостиной. Выход на неё находится в гостиной.',
      'Из входного холла можно пройти в кабинет или на кухню. Встроенный шкаф расположен у входной двери.'
    ];
    const paths=all('#highlights path'),tabs=all('.zone-tabs button');
    let active=0;
    function select(i){
      active=i;
      paths.forEach((p,j)=>p.style.opacity=i===j?'1':'0');
      tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      headline.textContent=tabs[i].textContent;
      info.textContent=notes[i];
    }
    tabs.forEach((b,i)=>b.onclick=()=>select(i));
    $('.floor').onclick=e=>{
      const svg=e.currentTarget;
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const i=paths.findIndex(path=>path.isPointInFill(point));
      if(i>=0)select(i);
    };
    const host=$('.villa'),controls=$('.villa-controls'),start=$('.villa-start');
    const walkButton=$('.home-tabs button:last-child');
    let tour,failed=false,bed=4;
    $('.floor').addEventListener('click',e=>{
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse());
      if(active===2){bed=point.y<128?4:5;headline.textContent=bed===4?'Спальня 1':'Спальня 2'}
    });
    function display(i){
      const walk=i===2;
      host.hidden=controls.hidden=!walk;
      $('#architecture').hidden=walk;
      $('#architecture img').hidden=i!==0;
      $('.floor').toggleAttribute('hidden',i!==1);
      $('#zones').hidden=i!==1;
      start.hidden=i!==1||failed;
      headline.hidden=info.hidden=walk;
      if(walk){
        try{
          if(!tour)tour=window.formaTour(body,modal);
          tour.resize();
        }catch(error){
          console.warn(error);failed=true;
          $('.home-tabs button').click();
          walkButton.disabled=true;
          info.textContent='Для прогулки нужен WebGL 2. Откройте демо в браузере с аппаратным ускорением. Фасад и план доступны здесь.';
        }
      } else if(i===1)select(active);
      else{headline.textContent='Дом среди сосен';info.textContent=initial}
    }
    start.onclick=()=>{walkButton.click();tour?.go([0,1,bed,3,6,2][active])};
    choices('.home-tabs',2,display);
  }
  const projects={
    boroda:{type:0,example:'«Борода» с онлайн-записью',feature:'Онлайн-запись'},
    apex:{type:1,example:'Apex Drive с расчётом аренды',feature:'Калькулятор'},
    kadr:{type:2,example:'«Кадр» с выбором времени и переносом брони',feature:'Запись на услугу'},
    orbit:{type:0,example:'Orbit Lab с интерактивной 3D-моделью',feature:'3D-анимация'},
    forma:{type:0,example:'Forma с интерактивным планом дома',feature:'Интерактивная схема'}
  };
  all('[data-demo]').forEach(button=>button.addEventListener('click',()=>{
    const name=button.dataset.demo;
    open('demo-'+name,button.dataset.brand,'Интерактивное демо');
    if(name==='apex')rental();
    if(name==='forma')architecture();
    if(name==='kadr')kadr();
    if(name==='orbit')document.dispatchEvent(new Event('openSculpture'));
    offerExample(name);
  }));
  // Only keep choices in memory. An ordinary link opens Telegram with a draft.
  const formats=[
    {
      topic:'сайта',
      features:['Форма заявки','Онлайн-запись','Каталог','Онлайн-оплата','Интерактивная схема','3D-анимация','Калькулятор'],
      hint:'Например, у нас барбершоп в Казани. Хотим, чтобы клиенты выбирали мастера и время.'
    },
    {
      topic:'веб-сервиса',
      features:['Личный кабинет','Калькулятор','Панель управления','Уведомления','Оплата','Отчёты'],
      hint:'Например, нужен сервис, где клиенты смогут отслеживать свои заказы.'
    },
    {
      topic:'Telegram-бота',
      features:['Сбор заявок','Запись на услугу','Напоминания','Приём платежей','Меню с кнопками','Связь с CRM'],
      hint:'Например, бот должен напоминать о занятиях и позволять перенести запись.'
    }
  ];
  const drafts=formats.map(()=>({features:new Set(),note:'',when:'',example:''}));
  let lastType=0;
  function renderScope(){
    const draft=drafts[picked];
    $('#options').replaceChildren(...formats[picked].features.map(title=>{
      const button=document.createElement('button');
      button.type='button';button.textContent=title;
      const mark=()=>button.setAttribute('aria-pressed',String(draft.features.has(title)));
      mark();
      button.onclick=()=>{
        if(draft.referenceFeature===title)draft.referenceFeature=null;
        if(draft.features.has(title))draft.features.delete(title);
        else draft.features.add(title);
        lastType=picked;
        mark();
      };
      return button;
    }));
  }
  choices('.services',0,switchService);
  modal.addEventListener('close',renderScope);
  function showBrief(initial,example=''){
    if(example)drafts[initial].example=example;
    open('brief','Обсудить проект','Черновик для Telegram');
    const note=$('#message'),when=$('#brief-when'),features=$('.feature-list');
    const ref=$('.brief-reference'),text=$('#brief-text'),send=$('#send');
    const copy=$('#copy-brief'),feedback=$('#copy-feedback'),clear=$('#clear-brief');
    const brief=$('.brief'),edit=$('#edit-draft');
    function preview(on){
      brief.classList.toggle('reviewing',on);
      $('#modal-title').textContent=on?'Сообщение':'Обсудить проект';
      modal.scrollTop=0;
      (on?text:$('.brief-tabs [aria-pressed=true]')).focus({preventScroll:true});
    }
    $('#read-draft').onclick=()=>preview(true);
    edit.onclick=()=>preview(false);
    let draft,format,copyTimer;
    function prepare(){
      const parts=['Даниил, привет! Хочу обсудить разработку '+format.topic+'.'];
      if(draft.example)parts.push('Мне понравился проект '+draft.example+'.');
      if(draft.features.size)parts.push('Нужны такие функции\n'+[...draft.features].map(s=>'• '+s).join('\n'));
      if(draft.note.trim())parts.push(draft.note.trim());
      if(draft.when)parts.push('Желаемый запуск — '+draft.when+'.');
      parts.push('Подскажешь, сколько это будет стоить и какие сроки возможны?');
      const message=parts.join('\n\n');
      text.textContent=message;
      send.href='https://t.me/HmWhoAreYou?text='+encodeURIComponent(message);
      ref.hidden=!draft.example;
      $('span',ref).textContent='Пример — '+draft.example;
      clear.disabled=!(draft.features.size||draft.example||draft.when||draft.note);
      feedback.textContent='';
      $('use',copy).setAttribute('href','#i-copy');
    }
    function choose(n){
      lastType=n;
      draft=drafts[n];format=formats[n];
      note.value=draft.note;note.placeholder=format.hint;when.value=draft.when;
      features.replaceChildren(...format.features.map(title=>{
        const option=document.createElement('button');
        option.type='button';
        option.textContent=title;
        const mark=()=>option.setAttribute('aria-pressed',String(draft.features.has(title)));
        option.onclick=()=>{
          if(draft.referenceFeature===title)draft.referenceFeature=null;
          if(draft.features.has(title))draft.features.delete(title);
          else draft.features.add(title);
          mark();prepare();
        };
        mark();
        return option;
      }));
      prepare();
    }
    choices('.brief-tabs',initial,choose);
    $('button',ref).onclick=()=>{draft.example='';
      if(draft.referenceFeature)draft.features.delete(draft.referenceFeature);
      draft.referenceFeature=null;choose(lastType);features.firstElementChild.focus()};
    note.oninput=()=>{draft.note=note.value;prepare()};
    when.onchange=()=>{draft.when=when.value;prepare()};
    clear.onclick=()=>{
      draft.features.clear();draft.referenceFeature=null;draft.example='';draft.when='';draft.note='';
      choose(lastType);
      if(brief.classList.contains('reviewing'))preview(false);
      else features.firstElementChild.focus({preventScroll:true});
    };
    copy.onclick=async()=>{
      const message=text.textContent;
      let done=false;
      try{await navigator.clipboard.writeText(message);done=true}
      catch{
        if(!text.isConnected)return;
        const range=document.createRange(),selection=getSelection();
        range.selectNodeContents(text);selection.removeAllRanges();selection.addRange(range);
        try{done=document.execCommand('copy')}catch{}
        if(done)selection.removeAllRanges();
      }
      if(!text.isConnected||text.textContent!==message)return;
      clearTimeout(copyTimer);
      feedback.textContent=done?'Текст скопирован':'Скопируйте выделенный текст';
      if(done)$('use',copy).setAttribute('href','#i-tick');
      copyTimer=setTimeout(()=>{
        feedback.textContent='';$('use',copy).setAttribute('href','#i-copy');
      },2400);
    };
  }
  all('[data-brief]').forEach(button=>button.addEventListener('click',()=>{
    showBrief(button.closest('#services')?picked:lastType);
  }));

  function similar(name,example){
    const item=projects[name];
    const draft=drafts[item.type];
    if(draft.referenceFeature)draft.features.delete(draft.referenceFeature);
    draft.referenceFeature=draft.features.has(item.feature)?null:item.feature;
    draft.features.add(item.feature);
    showBrief(item.type,example||item.example);
  }
  tour=createCourtikMotion({
    count:cards.length, motion, step:selectStep, project:n=>chooseProject(n,n<active?-1:1,false),
    currentProject:()=>active, currentStep:()=>stepIndex
  });

  // The standalone landing page can link directly to a prefilled project brief.
  if(location.hash==='#brief-boroda'){
    history.replaceState(null,'','#boroda');
    $('#projects').scrollIntoView({behavior:'instant',block:'start'});
    $('.wheel-card[data-case=boroda]').focus({preventScroll:true});
    similar('boroda');
  }

  // Close the demo before opening the brief so that its animation is released.
  function offerExample(name){
    const cta=document.createElement('button');
    cta.className='demo-brief btn';cta.type='button';
    cta.textContent='Хочу похожий проект';
    cta.onclick=()=>{
      let example;
      if(name==='apex')example='Apex Drive с выбором тарифа и расчётом скидки';
      if(name==='forma')example='Forma с панорамной прогулкой по дому';
      if(name==='orbit')example='Orbit Lab — 3D-фигура «'+$('.knot-tabs [aria-pressed=true]').textContent+'»';
      modal.addEventListener('close',()=>similar(name,example),{once:true});
      modal.close();
    };
    $('.panel',body).append(cta);
  }
  let timeout;
  $('.copy').addEventListener('click',async()=>{
    const handle=$('.copy span'),status=$('.copy-status'),icon=$('.copy use');
    let copied=false;
    try{await navigator.clipboard.writeText(handle.textContent);copied=true}
    catch{
      const selection=getSelection(),range=document.createRange();
      range.selectNodeContents(handle);selection.removeAllRanges();selection.addRange(range);
      try{copied=document.execCommand('copy')}catch{}
      if(copied)selection.removeAllRanges();
    }
    status.textContent=copied?'Ник скопирован':'Выделите ник и нажмите «Скопировать»';
    if(copied)icon.setAttribute('href','#i-tick');
    clearTimeout(timeout);
    timeout=setTimeout(()=>{status.textContent='';icon.setAttribute('href','#i-copy')},3200);
  });
})();
