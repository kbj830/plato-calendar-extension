(async()=>{
  const nespa=location.origin==='https://emerald.pusan.ac.kr';
  if(!nespa && location.origin!=='https://practice.leafmill.com')return;
  const prefix=nespa?'nespa':'moodle';
  const id=prefix+'Id',pw=prefix+'Pw',enabled=prefix+'Auto';
  // Read only this site's settings, after identifying its own sign-in form.
  function loginForm(){
    for(const form of document.forms){
      const action=new URL(form.action || location.href);
      if(action.origin!==location.origin || form.method.toLowerCase()!=='post')continue;
      if(nespa ? !/^\/ds2026\/(?:login\/?|signin\/?|)$/.test(action.pathname) :
          !/^\/login\/index\.php$/.test(action.pathname))continue;
      const passwords=form.querySelectorAll('input[type=password]');
      const user=form.querySelector('input[name=username],input[name=user_id],input[name=userid],input[name=id],input[autocomplete=username],input[type=email],input[type=text]');
      if(passwords.length===1 && user && passwords[0].autocomplete!=='new-password' &&
         !form.querySelector('input[autocomplete=new-password]') && user.getClientRects().length && passwords[0].getClientRects().length)
        return {form,user,password:passwords[0]};
    }
  }
  const attemptKey='plato-plus-login-at';
  let checking=false,attempted=false;
  async function attempt(){
    const fields=loginForm();
    if(!fields || attempted || checking)return;
    checking=true;
    try{
      const data=await chrome.storage.local.get([enabled,id,pw]);
      if(!data[enabled] || !data[id] || !data[pw] || !fields.form.isConnected)return;
      if(Date.now()-Number(sessionStorage.getItem(attemptKey))<60000 || fields.user.value && fields.user.value!==data[id])return;
      attempted=true;
      for(const [input,value] of [[fields.user,data[id]],[fields.password,data[pw]]]){
        input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
      }
      sessionStorage.setItem(attemptKey,String(Date.now()));
      fields.form.requestSubmit();
    }finally{checking=false;}
  }
  const observer=new MutationObserver(attempt);
  observer.observe(document.body,{childList:true,subtree:true});
  setTimeout(()=>observer.disconnect(),15000);
  await attempt();
})();
