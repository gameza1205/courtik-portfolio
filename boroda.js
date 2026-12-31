(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const all = sel => [...document.querySelectorAll(sel)];
  const book = $('#book'), viewer = $('#viewer');
  const services = all('.service').map(el => ({
    title: el.querySelector('strong').textContent,
    photo: el.querySelector('img').src,
    price: el.querySelector('.price').textContent,
    duration: el.dataset.min + ' мин'
  }));
  const masters = all('.master').map(el => ({
    title: el.querySelector('h3').textContent,
    photo: el.querySelector('img').src,
    info: el.querySelector('p').textContent
  }));
  const draft = {service:null, master:null, day:null, time:null};
  const dayMs = 86400000;
  const localDay = () => {
    const parts = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date());
    const d = Object.fromEntries(parts.map(({type,value}) => [type,Number(value)]));
    return Date.UTC(d.year,d.month-1,d.day);
  };
  const dateText = (ms, options={day:'numeric',month:'long'}) =>
    new Date(ms).toLocaleDateString('ru-RU',{timeZone:'UTC',...options});

  function option(name,value,title,caption) {
    const label=document.createElement('label');
    const radio=document.createElement('input');
    radio.type='radio'; radio.name=name; radio.value=value;
    radio.checked=draft[name]===value;
    const span=document.createElement('span');
    if(caption) {
      const small=document.createElement('small');
      small.textContent=caption;
      span.append(small);
      radio.setAttribute('aria-label',dateText(value,{weekday:'long',month:'long',day:'numeric'}));
    }
    span.append(title);
    label.append(radio,span);
    return label;
  }
  const minutes=t=>Number(t.split(':')[0])*60+Number(t.split(':')[1]);
  const clock=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
  const duration=()=>Number.parseInt(services[draft.service].duration,10);
  const endTime=()=>clock(minutes(draft.time)+duration());
  function interval(){
    $('#finish-time').textContent='Визит с '+draft.time+' до '+endTime()+' · '+duration()+' мин';
  }
  function times(){
    const offset=(draft.day/dayMs+draft.master)%3;
    // Sample gaps between appointments. Never suggest a visit after closing.
    const windows=[[600,720],[750,870],[915,1035],[1050,1185],[1200,1260]];
    const slots=[];
    windows.forEach(([start,end],i)=>{
      const first=start+(offset+i)%3*15;
      for(let t=first;t+duration()<=end;t+=duration()+15)slots.push(clock(t));
    });
    if(!slots.includes(draft.time))draft.time=slots[0];
    $('.times').replaceChildren(...slots.map(t=>option('time',t,t)));
    interval();
  }
  function schedule(){
    const start=localDay();
    const days=Array.from({length:7},(_,i)=>start+(i+1)*dayMs);
    if(!days.includes(draft.day)) draft.day=days[0];
    $('#month').textContent=[...new Set(days.map(d=>dateText(d,{month:'long'})))].join(' / ');
    $('.days').replaceChildren(...days.map(d=>option('day',d,new Date(d).getUTCDate(),dateText(d,{weekday:'short'}))));
    times();
  }
  $('#schedule').addEventListener('change',({target})=>{
    if(target.name==='day'){ draft.day=Number(target.value); times(); }
    else {draft.time=target.value;interval()}
  });

  // One history entry for each screen. Closing the dialog returns to its opener.
  const key='borodaClub';
  let screen=null, origin=null, closing=false;
  const state=()=>history.state?.[key];
  function push(kind,step,fromMaster=false){
    if(screen)history.replaceState({...history.state,draft:{...draft}},'');
    const target={kind,step,fromMaster,depth:(screen?.depth||0)+1};
    if(!screen) origin=document.activeElement;
    history.pushState({[key]:target,draft:{...draft}},'');
    render(target);
  }
  function closeAll(){
    if(!screen||closing)return;
    closing=true;
    history.go(-screen.depth);
  }
  function back(){
    if(closing)return;
    closing=true;
    history.back();
  }
  function render(next){
    const old=screen;
    screen=next;
    closing=false;
    const active=next?.kind==='booking'?book:next?.kind==='photo'?viewer:null;
    [book,viewer].forEach(el=>{if(el!==active&&el.open)el.close()});
    if(!active){
      if(old && origin?.isConnected)origin.focus({preventScroll:true});
      return;
    }
    if(!active.open)active.showModal();
    if(active===book)showBooking(next.step);
    else showPhoto(next.step);
  }
  addEventListener('popstate',()=>{
    const s=state();
    if(s && (!screen || s.depth>screen.depth))Object.assign(draft,history.state.draft);
    render(s);
  });
  [book,viewer].forEach(el=>{
    el.addEventListener('cancel',e=>{e.preventDefault();closeAll()});
    el.addEventListener('click',e=>{if(e.target===el)closeAll()});
    el.querySelector('.close').onclick=closeAll;
  });
  $('.prev-step').onclick=back;
  const openStep=step=>push('booking',step);
  all('[data-book]').forEach(el=>el.onclick=()=>openStep(1));
  all('.service').forEach((el,i)=>el.onclick=()=>{draft.service=i;openStep(2)});
  all('.pick').forEach((el,i)=>el.onclick=()=>{draft.master=i;push('booking',2,true)});

  function choice(item,i,step){
    const btn=document.createElement('button');
    const field=step===1||screen.fromMaster?'service':'master';
    const image=new Image();
    image.src=item.photo;image.alt='';
    const name=document.createElement('span'), info=document.createElement('small');
    info.textContent=item.info||item.duration+' · '+item.price;
    name.append(item.title,info);
    const arrow=$('.choose svg').cloneNode(true);
    btn.append(image,name,arrow);
    btn.setAttribute('aria-pressed',String(draft[field]===i));
    btn.onclick=()=>{draft[field]=i;openStep(step+1)};
    return btn;
  }
  function showBooking(step){
    const svc=services[draft.service], master=masters[draft.master];
    const titles=['Выберите услугу','Выберите мастера','Дата и время','Проверьте запись','Пробная запись'];
    $('#step-label').textContent=step===5?'Демо / Борода':'Онлайн-запись / 0'+step+' из 04';
    $('.meter span').style.width=Math.min(100,step*25)+'%';
    const heading=$('#step-title');
    heading.textContent=screen.fromMaster?titles[0]:titles[step-1];
    const choices=step===1||screen.fromMaster?services:step===2?masters:[];
    $('#choices').replaceChildren(...choices.map((item,i)=>choice(item,i,step)));
    $('#schedule').hidden=step!==3;
    $('#review').hidden=step<4;
    if(step===3)schedule();
    if(step>=4){
      $('#what').textContent=svc.title+' · '+svc.duration;
      $('#price').textContent=svc.price;
      $('#who').textContent=master.title;
      $('#when').textContent=dateText(draft.day)+' с '+draft.time+' до '+endTime();
    }
    $('#summary').textContent=screen.fromMaster?'Мастер · '+master.title:step===2||step===3?
      [svc.title,svc.duration,svc.price,step===3?master.title:null].filter(Boolean).join(' · '):'';
    const go=$('#proceed');
    go.hidden=step<3;
    go.textContent=step===3?'Продолжить':step===4?'Подтвердить пробную запись':'Вернуться на сайт';
    go.onclick=()=>{
      if(step===5){closeAll();return}
      if(draft.day<=localDay()){
        if(step===4)back();else schedule();
        return;
      }
      openStep(step+1);
    };
    $('#disclaimer').textContent=step===5?'Это пример подтверждения. Время осталось свободным.':'Демо барбершопа. Пробная запись не бронирует время.';
    book.scrollTop=0;
    heading.focus({preventScroll:true});
  }

  const reel=$('.reel'), photos=all('.reel img');
  function progress(){
    const limit=reel.scrollWidth-reel.clientWidth;
    $('.arrows .prev').disabled=reel.scrollLeft<=1;
    $('.arrows .next').disabled=reel.scrollLeft>=limit-1;
    const line=$('.rule span');
    line.style.width=(100*reel.clientWidth/reel.scrollWidth)+'%';
    line.style.transform='translateX('+(100*reel.scrollLeft/reel.clientWidth)+'%)';
  }
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  function slide(dir){
    const stride=reel.children[1].offsetLeft-reel.children[0].offsetLeft;
    reel.scrollBy({left:stride*dir,behavior:motion.matches?'instant':'smooth'});
  }
  $('.arrows .prev').onclick=()=>slide(-1);
  $('.arrows .next').onclick=()=>slide(1);
  new ResizeObserver(progress).observe(reel);
  reel.addEventListener('scroll',progress,{passive:true});
  photos.forEach((img,i)=>img.parentElement.onclick=()=>push('photo',i));
  function showPhoto(i){
    $('#large').src=photos[i].src;
    $('#large').alt=photos[i].alt;
    $('#viewer p').textContent=photos[i].alt+' · '+(i+1)+' / '+photos.length;
  }
  function changePhoto(dir){
    screen.step=(screen.step+dir+photos.length)%photos.length;
    history.replaceState({...history.state,[key]:screen},'');
    showPhoto(screen.step);
  }
  $('#viewer .prev').onclick=()=>changePhoto(-1);
  $('#viewer .next').onclick=()=>changePhoto(1);
  viewer.onkeydown=e=>{
    if(e.key==='ArrowLeft')changePhoto(-1);
    if(e.key==='ArrowRight')changePhoto(1);
  };
  let touchX;
  $('#large').ontouchstart=e=>{touchX=e.touches.length===1?e.touches[0].clientX:null};
  $('#large').ontouchend=e=>{
    if(touchX===null)return;
    const dx=e.changedTouches[0].clientX-touchX;
    if(Math.abs(dx)>50)changePhoto(dx>0?-1:1);
    touchX=null;
  };

  const up=$('.up');
  const toggleUp=()=>{up.hidden=scrollY<innerHeight*.8};
  addEventListener('scroll',toggleUp,{passive:true});
  toggleUp();
  if(!motion.matches){
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        entry.target.classList.add('reveal');
        observer.unobserve(entry.target);
      }
    });
    all('.section-head,.service,.master,.location').forEach(el=>observer.observe(el));
  }
  if(state()){
    Object.assign(draft,history.state.draft);
    render(state());
  }
})();
