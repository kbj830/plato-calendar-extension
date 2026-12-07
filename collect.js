(async () => {
  const emerald = location.hostname === 'emerald.pusan.ac.kr';
  if (!emerald && new URL(location.href).searchParams.get('id') !== '6') return;
  const key = emerald ? 'extraEmerald' : 'extraMoodle';
  const status = document.createElement('small');
  status.setAttribute('role','status');
  (document.querySelector('main,#region-main') || document.body).prepend(status);
  try {
    const previous=(await chrome.storage.local.get(key))[key] || [];
    const records=await collectWithSubmission(emerald,document,location.href,previous,readOwnTaskPage);
    await chrome.storage.local.set({[key]:records});
    const uncertain = records.filter(item => !item.dueDate || item.stale).length;
    status.textContent = 'PLATO 달력 · 과제 '+records.length+'건 반영 · 마감 확인 필요 '+uncertain+'건';
  } catch (error) {
    status.textContent = 'PLATO 달력 · '+error.message;
  }
})();
