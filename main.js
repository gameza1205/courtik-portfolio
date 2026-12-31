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

  // Every wheel owns its angle, momentum and controls. Project fragments
  // stay local to the gallery, so selecting a service never alters its route.
  function wheel(root,onService){
    const services=!!onService, dial=$('.services',root);
    const stage=$('.wheel-stage',root),track=$('.wheel-track',root);
    const cards=all('.wheel-card',root),dots=all('.wheel-indicators button',root);
    const stories=all('.wheel-story',root),anchors=all('.project-anchor',root).map(el=>'#'+el.id);
    const titles=stories.map(el=>$('h3',el).textContent);
    const count=cards.length,step=2*Math.PI/count;
    const shaft=services?1:0,cog=$('.coupler svg',root);
    const mod=n=>(n%count+count)%count;
    const delta=n=>mod(n+count/2)-count/2;
    const names=cards.map(el=>el.getAttribute('aria-label'));
    const scale=$('.wheel-scale',root);
    const ticks=document.createElementNS('http://www.w3.org/2000/svg','path');
    const marks=ticks.cloneNode();
    marks.setAttribute('class','register-marks');
    scale.append(ticks,marks);
    function drawScale(angle,power){
      let path='',accents='';
      for(let i=0;i<60;i++){
        const a=(i/60+angle/Math.PI)%1*Math.PI;
        const x=Math.cos(a),y=Math.sin(a),h=i%6===0?13:6;
        const tick='M'+(600-x*588).toFixed(1)+' '+(80+y*73).toFixed(1)+'l'+(x*h).toFixed(1)+' '+(-y*h).toFixed(1);
        if(i%12<2)accents+=tick;
        else path+=tick;
      }
      ticks.setAttribute('d',path);
      marks.setAttribute('d',accents);
      marks.style.opacity=String(.4+.6*power);
    }
    let pos=Math.max(0,anchors.indexOf(location.hash)),goal=pos,selected=-1;
    let reach=0,speed=0,raf=0,stamp=0,grab=null,blockClick=false,cardWidth=0,radius=0,camera=0,lift=0,small=false;
    const live=$('.wheel-live',root);
    function activate(n){
      const index=mod(n);
      if(index===selected)return;
      const moveFocus=stories[selected]?.contains(document.activeElement)||document.activeElement===cards[selected];
      selected=index;
      $('.wheel-count b',root).textContent=String(index+1).padStart(2,'0');
      cards.forEach((card,i)=>{
        const on=i===index;
        card.tabIndex=on?0:-1;
        card.toggleAttribute('data-current',on);
        dots[i].setAttribute('aria-pressed',String(on));
        if(services){
          card.setAttribute('aria-pressed',String(on));
          return;
        }
        card.setAttribute('aria-label',on?names[i]:'Показать проект «'+titles[i]+'»');
        if(card.tagName==='A'){
          if(on){
            card.setAttribute('href','boroda.html');
            card.removeAttribute('role');
          }else{
            card.removeAttribute('href');
            card.setAttribute('role','button');
          }
        }else if(on)card.setAttribute('aria-haspopup','dialog');
        else card.removeAttribute('aria-haspopup');
        stories[i].toggleAttribute('data-current',on);
        stories[i].inert=!on;
        stories[i].setAttribute('aria-hidden',String(!on));
      });
      if(moveFocus)cards[index].focus({preventScroll:true});
      if(services){
        onService(index);
        live.textContent=names[index]+', услуга '+(index+1)+' из '+count;
      }else live.textContent=titles[index]+', проект '+(index+1)+' из '+count;
    }
    let previousPos=pos,coupled=0,nudge=0,power=0;
    drive.bind(shaft,(offset,rotation,force)=>{
      nudge=offset;coupled=rotation;power=force;
      drawWheel();
    });
    function paint(){
      const travel=pos-previousPos;
      previousPos=pos;
      if(travel)drive.turn(shaft,travel);
      activate(Math.round(pos));
      drawWheel();
    }
    function drawWheel(){
      const pose=pos+(grab||!motion()?0:nudge);
      const rim=pos-coupled;
      cog.style.transform='rotate('+((services?-1:1)*rim*150)+'deg)';
      for(let i=0;i<count;i++){
        const d=delta(i-pose),a=d*step,side=Math.sin(a),depth=1-Math.cos(a);
        let x,y,z,yaw;
        if(services){
          // Three objects share a wider, shallower ellipse. Account for the
          // perspective divide to keep both side objects within thumb reach.
          const fit=.62+.38*Math.min(1,d*d);
          z=-camera*depth*(small ? .31 : .22);
          x=reach*side*fit*(1-z/camera)/Math.sin(step);
          y=-lift*depth;
          yaw=-side*(small?8:13);
        }else{
          const fit=1-.50*Math.pow(Math.max(0,1-d*d),1.25);
          x=radius*side*fit;z=-radius*depth;y=-lift*depth;
          yaw=-(small?33:39)*side;
        }
        const card=cards[i];
        card.style.transform='perspective('+camera+'px) translate3d('+x+'px,'+y+'px,'+z+'px) rotateY('+yaw+'deg)';
        card.style.zIndex=String(10+Math.round(100*(2-depth)));
        const alpha=services ? Math.min(1,Math.max(0,(2-depth)*2.5))*(1-depth*.15) : Math.min(1,Math.max(0,(1.89-depth)*1.8));
        card.style.opacity=alpha;
        card.style.pointerEvents=alpha<.2?'none':'auto';
        card.style.setProperty('--shade',Math.min(.82,depth*.48));
      }
      // A mechanical index follows the angular travel between projects.
      drawScale((1-mod(rim)/count)*Math.PI,power);
      if(services){
        const angles=cards.map((_,i)=>-Math.sin((i-pose)*step)*.29);
        dial.dispatchEvent(new CustomEvent('service-angle',{detail:angles}));
      }
    }
    function resize(){
      const width=stage.clientWidth;
      cardWidth=cards[0].offsetWidth;small=services ? matchMedia('(max-width:750px)').matches : width<751;
      reach=width*(small ? .348 : .328);
      camera=cardWidth*(services ? 3 : small ? 1.38 : 1.55);
      radius=cardWidth*(small?1.26:1.42);
      lift=services ? stage.clientHeight*.117 : cardWidth*(small ? .06 : .07);
      paint();
    }
    function frame(t){
      raf=0;
      if(grab?.moved){paint();return}
      const dt=stamp?Math.min((t-stamp)/1000,.18):1/60;
      stamp=t;
      // Analytic critically damped spring, independent of display refresh.
      const k=14.5,x=pos-goal,v=speed+k*x,decay=Math.exp(-k*dt);
      pos=goal+(x+v*dt)*decay;
      speed=(speed-k*v*dt)*decay;
      if(!motion()||Math.abs(pos-goal)+Math.abs(speed)*.025<.001){
        pos=goal;speed=stamp=0;
      }else schedule();
      paint();
    }
    function schedule(){if(!raf)raf=requestAnimationFrame(frame)}
    function turn(target,write=true){
      goal=Math.round(target);
      if(write&&anchors.includes(location.hash)&&location.hash!==anchors[mod(goal)])
        history.replaceState(history.state,'',anchors[mod(goal)]);
      if(!motion()){pos=goal;speed=0;paint()}
      if(!raf)stamp=0;
      schedule();
    }
    function to(i,write=true){turn(goal+delta(i-goal),write)}
    function fromHash(){
      const idx=anchors.indexOf(location.hash);
      if(idx>=0)to(idx,false);
    }
    if(anchors.length){
      addEventListener('hashchange',fromHash);
      addEventListener('pageshow',fromHash);
    }
    $('.wheel-prev',root).onclick=()=>turn(goal-1);
    $('.wheel-next',root).onclick=()=>turn(goal+1);
    dots.forEach((b,i)=>b.onclick=()=>to(i));
    root.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.closest('.plan-content'))return;
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();
      if(e.key==='Home'||e.key==='End')to(e.key==='Home'?0:count-1);
      else turn(goal+(e.key==='ArrowRight'?1:-1));
      if(e.target.closest('.wheel-indicators'))dots[mod(goal)].focus({preventScroll:true});
    });
    track.addEventListener('dragstart',e=>e.preventDefault());
    // Resolve a neighbouring cover before the individual demo click handlers.
    track.addEventListener('click',e=>{
      const card=e.target.closest('.wheel-card'),index=cards.indexOf(card);
      if(index<0)return;
      const dragged=blockClick&&e.detail>0;
      if(services||dragged||index!==selected||selected!==mod(goal)){
        e.preventDefault();e.stopPropagation();
        if(!dragged)to(index);
      }
    },true);
    track.addEventListener('pointerdown',e=>{
      if(grab||!e.isPrimary||e.button!==0)return;
      e.stopPropagation();
      blockClick=false;
      // Let the browser pan vertically. Capture only horizontal movement.
      grab={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientX,time:e.timeStamp,start:pos,moved:false,v:0};
    });
    track.addEventListener('pointermove',e=>{
      if(!grab||e.pointerId!==grab.id)return;
      const dx=e.clientX-grab.x,dy=e.clientY-grab.y;
      if(!grab.moved){
        if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
        if(Math.abs(dy)>Math.abs(dx)){grab=null;return}
        track.setPointerCapture(e.pointerId);
        grab.moved=true;blockClick=true;
        track.classList.add('spinning');
      }
      const unit=services ? reach : cardWidth*(small ? .82 : .70);
      const elapsed=Math.max(5,e.timeStamp-grab.time);
      const v=(grab.last-e.clientX)*1000/(unit*elapsed);
      grab.v=grab.v*.5+v*.5;grab.last=e.clientX;grab.time=e.timeStamp;
      pos=grab.start-dx/unit;speed=0;schedule();
    });
    function settle(e){
      if(e.type==='lostpointercapture'&&e.target!==track)return;
      if(!grab||e.pointerId!==undefined&&grab.id!==e.pointerId)return;
      const g=grab;grab=null;track.classList.remove('spinning');
      if(!g.moved)return;
      speed=e.type==='pointerup'&&e.timeStamp-g.time<90?Math.max(-5,Math.min(5,g.v)):0;
      const travel=pos-g.start;
      let target=Math.round(pos+speed*.10);
      if(target===Math.round(g.start)&&Math.abs(travel)>.18)target+=Math.sign(travel);
      stamp=0;turn(target);
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture','blur'])window.addEventListener(type,settle);
    // A vertical wheel scroll can leave at either end. Horizontal trackpad
    // gestures, drags and explicit controls can spin past either end.
    let lastWheel=-Infinity,amount=0,direction=0,consumed=false,turnTime=0;
    track.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.metaKey||grab||e.defaultPrevented)return;
      const sideways=e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY);
      const value=sideways&&e.deltaX?e.deltaX:e.deltaY;
      if(!value)return;
      const dir=Math.sign(value),idx=mod(goal);
      const compact=e.deltaMode===0&&Math.abs(value)<50;
      const gap=e.timeStamp-lastWheel;
      if(gap>(compact?155:90)||dir!==direction||e.timeStamp-turnTime>550&&consumed){amount=0;consumed=false}
      direction=dir;lastWheel=e.timeStamp;
      if(!sideways){
        const r=stage.getBoundingClientRect();
        if(r.top<mast.offsetHeight-25||r.bottom>innerHeight+25)return;
        if(!consumed&&((dir<0&&idx===0)||(dir>0&&idx===count-1)))return;
      }
      if(!e.cancelable)return;
      e.preventDefault();
      if(consumed)return;
      amount+=Math.abs(value)*(e.deltaMode===1?17:e.deltaMode===2?500:1);
      if(amount>=30){consumed=true;turnTime=e.timeStamp;turn(goal+dir)}
    },{passive:false});
    resize();
    new ResizeObserver(resize).observe(stage);
    new ResizeObserver(resize).observe(cards[0]);
    return to;
  }
  wheel($('#projects'));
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
    let active=0;
    for(let i=0;i<sections.length;i++){
      if(sections[i].getBoundingClientRect().top<=mast.offsetHeight+80)active=i;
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
  addEventListener('resize',()=>{checkSection();if(innerWidth>750)mobile(false)});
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
  let picked=0;
  function setPlan(n){
    picked=n;
    const plan=plans[n];
    const sample=$('.plan-example');
    sample.href=['#boroda','#work-apex','#work-kadr'][n];
    sample.textContent=['Пример сайта — «Борода»','Пример сервиса — Apex Drive','Пример бота — «Кадр»'][n];
    $('#plan-title').textContent=plan.title+'. '+plan.duration;
    $('#plan-text').textContent=plan.text;
    $('#steps').replaceChildren(...plan.stages.map(([title,text],i)=>{
      const step=document.createElement('details');
      step.name='stage';
      const head=document.createElement('summary'),num=document.createElement('span');
      num.className='order';num.textContent=String(i+1).padStart(2,'0');
      head.append(num,title);
      const note=document.createElement('p');note.className='detail-text';note.textContent=text;
      step.append(head,note);step.open=i===0;return step;
    }));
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
  const selectService=wheel($('#plan'),setPlan);
  all('[data-service]').forEach(link=>link.addEventListener('click',()=>{
    selectService(Number(link.dataset.service));
  }));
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
      $('#rate').textContent=discount?'Скидка 10% за аренду от 7 дней уже учтена.':'До скидки 10% осталось '+(7-d)+' '+(d===6?'день':d<3?'дней':'дня')+'.';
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
    choices('.home-tabs',0,i=>{
      $('#architecture img').hidden=i===1;
      $('.floor').toggleAttribute('hidden',i===0);
      $('#zones').hidden=i===0;
      if(i===1)select(active);
      else{headline.textContent='Дом среди сосен';info.textContent=initial}
    });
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
    open('demo-'+name,$('#title-'+name).textContent,'Интерактивное демо');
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
    showBrief(button.closest('#plan')?picked:lastType);
  }));

  function similar(name,example){
    const item=projects[name];
    const draft=drafts[item.type];
    if(draft.referenceFeature)draft.features.delete(draft.referenceFeature);
    draft.referenceFeature=draft.features.has(item.feature)?null:item.feature;
    draft.features.add(item.feature);
    showBrief(item.type,example||item.example);
  }
  all('[data-similar]').forEach(b=>b.onclick=()=>similar(b.dataset.similar));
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
      if(name==='forma')example='Forma с переключением между фасадом и планом дома';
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
