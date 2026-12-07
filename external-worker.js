const assignmentPort = 'external-assignment-page';
const permittedLists = new Set([
  'https://emerald.pusan.ac.kr/ds2026/submission_list/',
  'https://practice.leafmill.com/course/view.php?id=6'
]);

async function fetchAssignmentPage(url) {
  if (!permittedLists.has(url) && !/^https:\/\/emerald\.pusan\.ac\.kr\/ds2026\/submission_detail\?prob_id=\d+$/.test(url) && !/^https:\/\/practice\.leafmill\.com\/mod\/(?:(?:assign|vpl)\/view|vpl\/forms\/submissionview)\.php\?id=\d+$/.test(url)) {
    throw Error('지원하지 않는 과제 주소');
  }
  const origin = new URL(url).origin;
  if (!await chrome.permissions.contains({origins:[origin+'/*']})) throw Error('Chrome 사이트 접근 권한 필요');
  const page = await requestAssignment(url);
  if (!page.loginRequired) return page.html;
  if (!permittedLists.has(url)) throw Error('세션이 만료됐습니다. 달력을 새로고침해 주세요.');
  return restoreSourceSession(url);
}

async function requestAssignment(url) {
  const response = await fetch(url,{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const target = new URL(url);
  const finalURL = new URL(response.url);
  if (finalURL.origin !== target.origin || /\/login(?:\/|\.|$)|\/auth\//i.test(finalURL.pathname) || response.status===401)
    return {loginRequired:true};
  if(response.status===403)throw Error('이 페이지의 수강 또는 열람 권한을 확인해 주세요.');
  if (!response.ok) throw Error('서버 응답 '+response.status);
  const html = await response.text();
  if (!html.trim()) throw Error('서버가 빈 페이지를 반환함 (HTTP '+response.status+')');
  const guest = url===nespaList && /id=["']sidebar_login["']/.test(html) ||
    target.hostname==='practice.leafmill.com' && /<form\b[^>]*id=["']login["']/i.test(html) && /type=["']password["']/i.test(html);
  return {html,loginRequired:guest};
}

const nespaList='https://emerald.pusan.ac.kr/ds2026/submission_list/';
const pendingLogins=new Map();

function restoreSourceSession(url){
  if(!pendingLogins.has(url))
    pendingLogins.set(url,loginAndRead(url).finally(()=>pendingLogins.delete(url)));
  return pendingLogins.get(url);
}

async function loginAndRead(url){
  const prefix=url===nespaList?'nespa':'moodle';
  const enabled=prefix+'Auto';
  const settings=await chrome.storage.local.get([enabled,prefix+'Id',prefix+'Pw']);
  if(!settings[enabled])throw Error('확장 설정에서 이 사이트의 자동 로그인을 켜 주세요.');
  if(!settings[prefix+'Id'] || !settings[prefix+'Pw'])throw Error('확장 설정에서 이 사이트의 계정을 저장해 주세요.');
  const stamp='lastLoginAttempt:'+prefix;
  const state=await chrome.storage.session.get(stamp);
  if(Date.now()-(state[stamp] || 0)<60000)throw Error('최근 자동 로그인 시도가 있었습니다. 잠시 후 다시 시도해 주세요.');
  await chrome.storage.session.set({[stamp]:Date.now()});
  const loginURL=prefix==='nespa'?'https://emerald.pusan.ac.kr/ds2026/login/':'https://practice.leafmill.com/login/index.php';
  const tab=await chrome.tabs.create({url:loginURL,active:false});
  try{
    const until=Date.now()+30000;
    while(Date.now()<until){
      await new Promise(resolve=>setTimeout(resolve,2200));
      const page=await requestAssignment(url);
      if(!page.loginRequired)return page.html;
    }
    throw Error('저장된 계정으로 세션을 확인하지 못했습니다. 사이트에서 로그인 상태를 확인해 주세요.');
  }finally{
    // Only close the background tab we created, unless the user took it over.
    try{const current=await chrome.tabs.get(tab.id);
      if(!current.active && current.url && new URL(current.url).origin===new URL(url).origin)await chrome.tabs.remove(tab.id);
    }catch{}
  }
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== assignmentPort) return;
  if (port.sender?.frameId !== 0 || new URL(port.sender.url).origin !== 'https://plato.pusan.ac.kr') {
    port.disconnect();
    return;
  }
  let connected = true;
  port.onDisconnect.addListener(()=>{connected=false;});
  port.onMessage.addListener(async ({url}) => {
    let result;
    try {
      result = {html:await fetchAssignmentPage(url)};
    } catch(error) {
      result = {error:error.message};
    }
    if (connected) port.postMessage(result);
  });
});
