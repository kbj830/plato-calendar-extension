const services=[
  ['PLATO','userId','userPw','popupToggle','platoPopupClose','platoCalendarToggle'],
  ['NESPA','nespaId','nespaPw','nespaAuto'],
  ['Moodle','moodleId','moodlePw','moodleAuto'],
  ['학생지원시스템','hjsId','hjsPw','hjsToggle','hjsPopupClose'],
  ['부산공유대학','bbitsId','bbitsPw','bbitsToggle','bbitsPopupClose','bbitsCalendarToggle']
];
const el=id=>document.getElementById(id);
async function init(){
  const saved=await chrome.storage.local.get(services.flatMap(s=>s.slice(1)));
  const draft={...saved};
  let active,dirty=false;
  function capture(){
    if(!active)return;
    draft[active[1]]=el('user').value;
    draft[active[2]]=el('password').value;
    for(const input of el('switches').querySelectorAll('input'))draft[input.id]=input.checked;
  }
  function show(service){
    capture();
    active=service;
    [...el('services').children].forEach(button=>button.setAttribute('aria-current',String(button.textContent===service[0])));
    el('serviceName').textContent=service[0];
    el('user').value=draft[service[1]] || '';
    el('password').value=draft[service[2]] || '';
    el('switches').replaceChildren();
    service.slice(3).forEach((key,i)=>{
      const label=document.createElement('label');
      label.className='toggle';
      label.textContent=['자동 로그인','공지 팝업 자동 닫기','캘린더 표시'][i];
      const input=document.createElement('input');
      input.type='checkbox';input.id=key;input.checked=draft[key] ?? (i===2);
      label.append(input);el('switches').append(label);
    });
    el('status').textContent=dirty?'저장하지 않은 변경사항':'';
  }
  for(const service of services){
    const button=document.createElement('button');
    button.textContent=service[0];button.onclick=()=>show(service);el('services').append(button);
  }
  show(services[0]);
  el('settingsForm').oninput=()=>{dirty=true;el('status').textContent='저장하지 않은 변경사항';};
  el('settingsForm').onsubmit=async event=>{
    event.preventDefault();capture();
    const changes=Object.fromEntries(Object.entries(draft).filter(([key,value])=>saved[key]!==value));
    try{await chrome.storage.local.set(changes);Object.assign(saved,changes);dirty=false;el('status').textContent='저장했습니다';}
    catch{el('status').textContent='저장에 실패했습니다. 다시 시도해 주세요.';}
  };
}
init().catch(()=>{el('status').textContent='설정을 불러오지 못했습니다.';});
