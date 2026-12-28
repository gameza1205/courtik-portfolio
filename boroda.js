(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const form = $('.appointment');
  const ticket = $('dialog');
  const checked = name => form.querySelector('input[name="'+name+'"]:checked');
  const asDate = (date, options) => date.toLocaleDateString('ru-RU', {timeZone:'UTC', ...options});
  const dayMs = 86400000;
  const localDay = () => {
    const parts = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({type,value}) => [type,Number(value)]));
    return Date.UTC(values.year, values.month - 1, values.day);
  };
  let start;
  function option(name, value, selected, title, caption) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type='radio'; radio.name=name; radio.value=String(value); radio.checked=selected;
    const text = document.createElement('span');
    if(caption){
      const small = document.createElement('small');
      small.textContent=caption;
      text.append(small);
    }
    text.append(title);
    label.append(radio,text);
    return label;
  }
  function dates() {
    start = localDay();
    const days = Array.from({length:7},(_,i) => new Date(start + dayMs*(i+1)));
    const month = d => asDate(d,{month:'long'});
    $('#month').textContent = [...new Set(days.map(month))].join(' / ');
    $('.days').replaceChildren(...days.map((d,i) => {
      const item = option('date',d.getTime(),i===0,d.getUTCDate(),asDate(d,{weekday:'short'}));
      item.firstElementChild.setAttribute('aria-label',asDate(d,{weekday:'long',day:'numeric',month:'long'}));
      return item;
    }));
  }
  // Sample availability only. All choices stay in the current page.
  function times() {
    const before = checked('time')?.value;
    const offset = (Number(checked('date').value)/dayMs + (checked('master').value==='Тимур'?0:1))%3;
    const minutes = [600,690,795,900,1005,1110];
    const slots = minutes.map(m => {
      const t=m+offset*15;
      return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
    });
    const selection = slots.includes(before) ? before : slots[0];
    $('.times').replaceChildren(...slots.map(t=>option('time',t,t===selection,t)));
  }
  function refresh() {
    const service=checked('service');
    const price=service.closest('label').querySelector('span:last-child b').textContent;
    const date=asDate(new Date(Number(checked('date').value)),{day:'numeric',month:'long'});
    const slot=date+' в '+checked('time').value;
    $('#summary').textContent=service.value+' · '+service.dataset.min+' мин · '+price;
    $('.slot').textContent=slot;
    $('#who').textContent=checked('master').value;
    $('#what').textContent=service.value;
    $('#price').textContent=price;
  }
  form.addEventListener('change', e => {
    if(e.target.name==='date'||e.target.name==='master') times();
    refresh();
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    refresh();
    ticket.showModal();
  });
  $('.close').addEventListener('click',()=>ticket.close());
  ticket.addEventListener('click',e=>{if(e.target===ticket)ticket.close()});
  window.addEventListener('pageshow',()=>{
    if(start!==localDay()) dates();
    times();
    refresh();
  });
  dates();
  times();
  refresh();
})();
