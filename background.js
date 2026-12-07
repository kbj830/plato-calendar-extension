importScripts('external-worker.js', 'login/navigation-worker.js');

chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage());
