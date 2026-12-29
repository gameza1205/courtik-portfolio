(() => {
  'use strict';
  const $ = (selector,root=document)=>root.querySelector(selector);
  const all = (selector,root=document)=>[...root.querySelectorAll(selector)];
  const nav = $('#nav'), menu = $('.mobile-nav'), mast = $('.mast'), links=all('.nav a');
  const sections=links.map(a=>$(a.hash));
  const tilt=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  for(const frame of all('.work .visual')){
    const art=$('.art',frame);
    if(!art||art.classList.contains('orbit'))continue;
    frame.addEventListener('pointermove',ev=>{
      if(!tilt.matches||ev.pointerType!=='mouse'||$('.hero').classList.contains('paused'))return;
      const r=frame.getBoundingClientRect();
      const x=(ev.clientX-r.left)/r.width-.5,y=(ev.clientY-r.top)/r.height-.5;
      art.style.setProperty('--tilt','rotateX('+(-y*6)+'deg) rotateY('+(x*8)+'deg)');
    });
    const reset=()=>art.style.removeProperty('--tilt');
    frame.addEventListener('pointerleave',reset);
    frame.addEventListener('pointercancel',reset);
  }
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
      text:'Подойдёт для портфолио, лендинга или сайта компании. Точный срок зависит от числа страниц и готовности материалов.',
      stages:[
        ['Задача и структура','Обсуждаем аудиторию и главное действие на сайте. Составляю карту страниц и список нужных текстов и фотографий.'],
        ['Дизайн и прототип','Собираю кликабельный макет главной страницы. Вместе проверяем путь от первого экрана до заявки на телефоне и компьютере.'],
        ['Вёрстка и разработка','Собираю адаптивные страницы, добавляю анимации, подключаю формы и настраиваю отправку заявок.'],
        ['Проверка и запуск','Проверяю скорость загрузки, ссылки и формы в разных браузерах. Настраиваю домен и показываю, как обновлять контент.']
      ]
    },
    {
      title:'Веб-приложение',duration:'Ориентир — 4–8 недель',
      text:'Для сервиса с личным кабинетом, каталогом или системой бронирования. Начинаем с основных функций первой версии.',
      stages:[
        ['Сценарии и роли','Определяем, что могут делать клиенты и сотрудники. Выбираем сценарии, без которых первую версию нельзя запустить.'],
        ['Прототип и данные','Собираю прототип ключевых экранов, проектирую базу данных и описываю обмен данными с внешними сервисами.'],
        ['Разработка сервиса','Связываю интерфейс с сервером, добавляю авторизацию и права доступа. Показываю работающие функции по мере готовности.'],
        ['Тесты и выпуск','Проверяю основные сценарии и обработку ошибок. Разворачиваю приложение, настраиваю мониторинг и передаю документацию.']
      ]
    },
    {
      title:'Telegram-бот',duration:'Ориентир — 3–7 дней',
      text:'Для записи клиентов, сбора заявок или уведомлений о заказах. Срок зависит от числа сценариев и подключаемых сервисов.',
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
    $('#plan-title').textContent=plan.title;$('#estimate').textContent=plan.duration;$('#plan-text').textContent=plan.text;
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
  choices('.plan-tabs',0,setPlan);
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
    const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' ₽';
    function update(){
      const d=Number(days.value),rate=d<7?15000:13500;
      $('#days-label').textContent=d===1||d===21?d+' день':([2,3,4,22,23,24].includes(d)?d+' дня':d+' дней');
      days.setAttribute('aria-valuetext',$('#days-label').textContent);
      $('#total').textContent=money(d*rate+(delivery.checked?2000:0));
      $('#rate').textContent=money(rate)+' в сутки. '+(d<7?'При аренде от 7 дней действует скидка 10%.':'Скидка 10% за аренду от 7 дней уже учтена.');
    }
    days.addEventListener('input',update);delivery.addEventListener('change',update);update();
  }
  function architecture(){
    const initial=$('#forma-info').textContent;
    choices('.home-tabs',0,i=>{
      $('#architecture img').hidden=i===1;
      $('.floor').toggleAttribute('hidden',i===0);
      $('#forma-info').textContent=i===0?initial:'В центре дома находится гостиная с выходом на террасу. Обе спальни находятся в тихом правом крыле.';
    });
  }
  all('.work[data-demo]').forEach(button=>button.addEventListener('click',()=>{
    const name=button.dataset.demo;
    open('demo-'+name,$('strong',button).textContent);
    offerExample(name);
    if(name==='apex')rental();
    if(name==='forma')architecture();
    if(name==='orbit')document.dispatchEvent(new Event('openSculpture'));
  }));
  // Only keep choices in memory. An ordinary link opens Telegram with a draft.
  const formats=[
    {
      topic:'сайта',
      features:['Форма заявки','Онлайн-запись','Каталог','Онлайн-оплата','Калькулятор','3D-анимация'],
      hint:'Например, у нас барбершоп в Казани. Хотим, чтобы клиенты выбирали мастера и время.'
    },
    {
      topic:'веб-приложения',
      features:['Личный кабинет','Вход по почте','Панель управления','Уведомления','Оплата','Отчёты'],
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
    open('brief','Заявка на проект','Обсудить с Даниилом');
    const note=$('#message'),when=$('#brief-when'),features=$('.feature-list');
    const ref=$('.brief-reference'),text=$('#brief-text'),send=$('#send');
    const copy=$('#copy-brief'),feedback=$('#copy-feedback'),clear=$('#clear-brief');
    let draft,format,copyTimer;
    function prepare(){
      const parts=['Даниил, привет! Хочу обсудить разработку '+format.topic+'.'];
      if(draft.example)parts.push('Мне понравился проект '+draft.example+'.');
      if(draft.features.size)parts.push('Что нужно сделать\n'+[...draft.features].map(s=>'• '+s).join('\n'));
      if(draft.note.trim())parts.push(draft.note.trim());
      if(draft.when)parts.push('Желаемый запуск — '+draft.when+'.');
      parts.push('Подскажешь, сколько это будет стоить и какие сроки возможны?');
      const message=parts.join('\n\n');
      text.textContent=message;
      send.href='https://t.me/HmWhoAreYou?text='+encodeURIComponent(message);
      ref.hidden=!draft.example;
      $('span',ref).textContent='Пример — '+draft.example;
      clear.disabled=!(draft.features.size||draft.example||draft.when);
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
    $('button',ref).onclick=()=>{draft.example='';prepare();features.firstElementChild.focus()};
    note.oninput=()=>{draft.note=note.value;prepare()};
    when.onchange=()=>{draft.when=when.value;prepare()};
    clear.onclick=()=>{
      draft.features.clear();draft.example='';draft.when='';
      choose(lastType);
      features.firstElementChild.focus({preventScroll:true});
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

  // The standalone landing page can link directly to a prefilled project brief.
  if(location.hash==='#brief-boroda'){
    history.replaceState(null,'','#boroda');
    const card=$('#boroda');
    card.scrollIntoView({behavior:'instant',block:'center'});
    card.focus({preventScroll:true});
    showBrief(0,'«Борода» с онлайн-записью');
  }

  // Close the demo before opening the brief so that its animation is released.
  function offerExample(name){
    const cta=document.createElement('button');
    cta.className='demo-brief btn';cta.type='button';
    cta.textContent='Хочу похожий проект';
    cta.onclick=()=>{
      let example;
      if(name==='apex')example='Apex Drive — калькулятор аренды';
      if(name==='forma')example='Forma — '+$('.home-tabs [aria-pressed=true]').textContent.toLowerCase();
      if(name==='orbit')example='Orbit Lab — 3D-фигура «'+$('.knot-tabs [aria-pressed=true]').textContent+'»';
      modal.addEventListener('close',()=>showBrief(0,example),{once:true});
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
