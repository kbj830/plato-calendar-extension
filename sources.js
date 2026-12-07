const externalSources = {
  emerald(doc, base) {
    const table = [...doc.querySelectorAll('table')].find(table =>
      [...table.querySelectorAll('th')].some(th => th.textContent.trim() === 'End Date'));
    if (!table) throw Error('과제 목록을 찾지 못했습니다.');
    const columns = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
    return [...table.querySelectorAll('tbody tr')].flatMap(row => {
      const anchor = row.cells[columns.indexOf('Problem')]?.querySelector('a[href]');
      if (!anchor) return [];
      const end = row.cells[columns.indexOf('End Date')]?.textContent.trim();
      const match = /^(\d{1,2})\/(\d{1,2})\s+(\d\d?):(\d\d)$/.exec(end);
      const dueDate = match ? this.date(2026, ...match.slice(1).map(Number)) : null;
      const link = new URL(anchor.getAttribute('href'), base);
      if (link.origin !== new URL(base).origin) return [];
      const number = row.cells[columns.indexOf('#')]?.textContent.trim();
      const name = anchor.textContent.trim();
      const title = number ? `Nespa-${number}.${name}` : name;
      return [{title,link:link.href,dueDate}];
    });
  },
  moodle(doc, base) {
    const tasks = new Map();
    for (const anchor of doc.querySelectorAll('a[href]')) {
      const url = new URL(anchor.getAttribute('href'), base);
      if (url.origin !== new URL(base).origin || !/^\/mod\/(vpl|assign)\/view\.php$/.test(url.pathname)) continue;
      const id = url.searchParams.get('id');
      const title = anchor.textContent.trim();
      if (!/^\d+$/.test(id) || !title) continue;
      const link = url.origin + url.pathname + '?id=' + id;
      const heading=doc.querySelector('title')?.textContent || '';
      const courseName=heading.replace(/^(?:강좌|Course)\s*:\s*/i,'').split('|')[0].trim();
      tasks.set(link, {title,link,courseName:courseName || 'AI프로그래밍 (061)'});
    }
    return [...tasks.values()];
  },
  date(year, month, day, hour, minute) {
    const pad = n => String(n).padStart(2,'0');
    return year+'-'+pad(month)+'-'+pad(day)+'T'+pad(hour)+':'+pad(minute)+':00+09:00';
  },
  deadline(doc) {
    const label = [...doc.querySelectorAll('strong,b,th')].find(el =>
      /^(Due date|제출 기한|마감일)\s*:?$/i.test(el.textContent.trim()));
    if (!label) return null;
    const value = label.parentElement.textContent;
    const match = /(\d{1,2})\s+(\d{1,2})월\s+(\d{4}),\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(value);
    if (!match) return null;
    const [,day,month,year,hour,minute,period] = match;
    return this.date(year,month,day,Number(hour)%12+(period.toUpperCase()==='PM'?12:0),minute);
  }
};

function assignmentSubmission(doc) {
  const area=doc.querySelector('.submissionstatustable,.submissionstatus') || doc;
  if(area.querySelector('.submissionstatussubmitted'))return true;
  if(area.querySelector('.submissionstatusdraft,.submissionstatusnew,.submissionstatusnosubmission'))return false;
  for(const row of area.querySelectorAll('tr,li.cml-item')){
    const label=row.querySelector('th,td,.cml-label')?.textContent.trim();
    if(!/^(제출\s*상태|제출\s*현황|Submission status)$/i.test(label || ''))continue;
    const value=(row.cells?.[1] || row.querySelector('.cml-text'))?.textContent.trim();
    if(/^(제출\s*완료|제출됨|Submitted(?: for grading)?)$/i.test(value || ''))return true;
    if(/^(미제출|제출하지 않음|초안|Draft.*|No submission.*|Not submitted)$/i.test(value || ''))return false;
  }
  return null;
}

async function nespaSubmissionList(doc,base,previous,read){
  const table=[...doc.querySelectorAll('table')].find(t=>
    [...t.querySelectorAll('thead th')].some(h=>h.textContent.trim()==='제출마감'));
  if(!table)throw Error('NESPA 과제 제출 현황 표를 찾지 못했습니다.');
  const cols=[...table.querySelectorAll('thead th')].map(h=>h.textContent.trim());
  const loggedIn=!!doc.querySelector('a[href*="/ds2026/logout"],form[action*="/ds2026/logout"]');
  const records=[];
  for(const row of table.querySelectorAll('tbody tr')){
    const cell=key=>row.cells[cols.indexOf(key)]?.textContent.trim() || '';
    const anchor=row.querySelector('a[href*="/ds2026/submission_detail"]');
    if(!anchor || !cell('과제명'))continue;
    const url=new URL(anchor.getAttribute('href'),base);
    if(url.origin!==new URL(base).origin || url.pathname!=='/ds2026/submission_detail' || !/^\d+$/.test(url.searchParams.get('prob_id')))continue;
    const title='Nespa-'+cell('#')+'.'+cell('과제명');
    const old=previous.find(t=>t.link===url.href || t.title===title);
    const end=/^(?:(\d{4})[-./])?(\d{1,2})[-./](\d{1,2})\s+(\d{1,2}):(\d{2})$/.exec(cell('제출마감'));
    const dueDate=end?externalSources.date(end[1] || 2026,...end.slice(2).map(Number)):null;
    const task={title,courseName:'자료구조',link:url.href,calendarKey:old?.calendarKey || old?.link || url.href,dueDate};
    let done=null;
    if(!loggedIn)task.accessError='제출 여부 확인을 위해 NESPA 로그인 필요';
    else if(/^\d+(?:\.\d+)?(?:\s*(?:점|%|\/\s*\d+(?:\.\d+)?))?$/.test(cell('채점점수')))done=true;
    else if(/^미제출$/.test(cell('채점점수')))done=false;
    else {
      try{
        const detail=await read(url.href);
        for(const history of detail.querySelectorAll('table')){
          const headings=[...history.querySelectorAll('thead th')].map(h=>h.textContent.trim());
          const when=headings.findIndex(h=>/^(제출\s*(시간|일시|일자|일|시각)|submission (date|time)|submitted at)$/i.test(h));
          if(when<0)continue;
          const rows=[...history.querySelectorAll('tbody tr')];
          if(rows.some(r=>/\d{1,4}[-./]\d{1,2}/.test(r.cells[when]?.textContent || '')))done=true;
          else if(!rows.length || rows.every(r=>/제출\s*(내역|기록)이?\s*없/.test(r.textContent)))done=false;
          if(done!==null)break;
        }
        if(done===null && /제출\s*(내역|기록)이?\s*없습니다/.test(detail.textContent || detail.body?.textContent || ''))done=false;
      }catch(error){task.accessError=error.message;}
    }
    task.stale=!!task.accessError;
    task.submissionState=done===null?'unknown':done?'submitted':'pending';
    task.isCompleted=task.siteCompleted=done ?? (old?.siteCompleted===true);
    records.push(task);
  }
  if(!records.length && table.querySelector('tbody tr a'))throw Error('NESPA 제출 현황 행을 읽지 못했습니다.');
  return records;
}

async function readOwnTaskPage(url){
  if(new URL(url).origin!==location.origin)throw Error('과제 사이트 확인 필요');
  const response=await fetch(url,{credentials:'same-origin',signal:AbortSignal.timeout(15000)});
  if(!response.ok || new URL(response.url).origin!==location.origin)throw Error('과제 페이지 접근 실패');
  const doc=new DOMParser().parseFromString(await response.text(),'text/html');
  if(doc.querySelector('form input[type=password]'))throw Error('원본 사이트 로그인 필요');
  return doc;
}

async function collectWithSubmission(emerald,doc,base,previous,read){
  if(emerald)return nespaSubmissionList(doc,base,previous,read);
  const records=externalSources.moodle(doc,base);
  if(!records.length)throw Error('강좌 과제 목록 확인 필요');
  const old=new Map(previous.map(t=>[t.link,t]));
  for(const task of records){
    const prior=old.get(task.link);
    let result=null;
    try{
        const detail=await read(task.link);
        task.dueDate=externalSources.deadline(detail);
        if(new URL(task.link).pathname==='/mod/assign/view.php')result=assignmentSubmission(detail);
        else if(detail.querySelector('a[href*="/mod/vpl/forms/submissionview.php"]')){
          const id=new URL(task.link).searchParams.get('id');
          const url=new URL('/mod/vpl/forms/submissionview.php?id='+id,base);
          const submission=await read(url.href);
          for(const a of submission.querySelectorAll('a[href*="downloadsubmission.php"]')){
            const file=new URL(a.getAttribute('href'),url);
            if(file.origin===url.origin && file.pathname==='/mod/vpl/views/downloadsubmission.php' &&
               file.searchParams.get('id')===id && /^[1-9]\d*$/.test(file.searchParams.get('submissionid')))result=true;
          }
          if(result===null && [...submission.querySelectorAll('.alert,.notifyproblem,#notice')].some(n=>/no submission|아직 제출하지|제출물이 없습니다/i.test(n.textContent)))result=false;
        }
    }catch(error){task.accessError=error.message;task.stale=true;}
    if(task.dueDate==null && task.accessError)task.dueDate=prior?.dueDate || null;
    task.submissionState=result===null?'unknown':result?'submitted':'pending';
    task.siteCompleted=result ?? (prior?.siteCompleted===true);
    task.isCompleted=task.siteCompleted;
  }
  return records;
}
