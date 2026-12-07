const externalLists = [
  {name:'NESPA',key:'extraEmerald',url:'https://emerald.pusan.ac.kr/ds2026/submission_list/'},
  {name:'Moodle',key:'extraMoodle',url:'https://practice.leafmill.com/course/view.php?id=6'}
];

async function readAssignmentPage(url) {
  const result = await new Promise((resolve,reject)=>{
    const port = chrome.runtime.connect({name:'external-assignment-page'});
    const timeout = setTimeout(()=>{
      port.disconnect();
      reject(Error('확장 프로그램 응답 시간 초과'));
    },externalLists.some(source=>source.url===url)?65000:20000);
    port.onDisconnect.addListener(()=>{
      clearTimeout(timeout);
      const reason = chrome.runtime.lastError?.message;
      reject(Error('확장 프로그램 연결 종료'+(reason?' · '+reason:'')));
    });
    port.onMessage.addListener(reply=>{
      clearTimeout(timeout);
      resolve(reply);
      port.disconnect();
    });
    port.postMessage({url});
  });
  if (result.error) throw Error(result.error);
  const template = document.createElement('template');
  template.innerHTML = result.html;
  if (template.content.querySelector('form input[type=password]') &&
      !template.content.querySelector('a[href*="/mod/vpl/view.php"],table thead th,strong')) throw Error('원본 사이트 로그인 필요');
  return template.content;
}

async function syncExternalList(source, force) {
  const timeKey = source.key === 'extraEmerald' ? 'extraEmeraldSubmissionListUpdated' : source.key+'Updated';
  const state = await chrome.storage.local.get([source.key,timeKey]);
  if (!force && !state[source.key]?.some(task=>task.accessError) && Date.now()-(state[timeKey] || 0)<300000) return state[source.key] || [];
  const doc = await readAssignmentPage(source.url);
  const records=await collectWithSubmission(source.key==='extraEmerald',doc,source.url,state[source.key] || [],readAssignmentPage);
  await chrome.storage.local.set({[source.key]:records,[timeKey]:Date.now()});
  return records;
}

let externalSyncInFlight;

async function refreshExternalTasks(force = false) {
  if (externalSyncInFlight) {
    await externalSyncInFlight;
    if (!force) return;
  }
  async function check(source) {
    try {
      const records = await syncExternalList(source,force);
      const failures = records.filter(task=>task.accessError);
      if (failures.length) return '상세 페이지 '+failures.length+'건 · '+failures[0].accessError;
    } catch (error) {
      return error.message || '접근 실패';
    }
  }
  externalSyncInFlight = Promise.all(externalLists.map(check));
  const errors = await externalSyncInFlight;
  externalSyncInFlight = null;
  document.getElementById('external-task-errors')?.remove();
  if (!errors.some(Boolean)) return;
  const calendar = document.querySelector('#plato-calendar-widget');
  if (!calendar) return;
  const notice = document.createElement('div');
  notice.id = 'external-task-errors';
  notice.setAttribute('role','status');
  errors.forEach((message,i)=>{
    if (!message) return;
    const link = document.createElement('a');
    link.href = externalLists[i].url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = externalLists[i].name+' · '+message;
    const row = document.createElement('div');
    row.append(link);
    notice.append(row);
  });
  calendar.before(notice);
}

function startCalendarSync() {
  if (!document.querySelector('#plato-calendar-widget')) return;
  watchExternalCalendar.disconnect();
  refreshExternalTasks();
}
const watchExternalCalendar = new MutationObserver(startCalendarSync);
watchExternalCalendar.observe(document.body,{childList:true,subtree:true});
startCalendarSync();
