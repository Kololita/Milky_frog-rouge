const {contextBridge,ipcRenderer}=require('electron');
const allowed=new Set(['naiwa-xbox-v1','milk-heroes-settings','milk-heroes-tuning-v1','milk-heroes-equipment-v1','milk-heroes-assembly-v2','milk-heroes-run-v1','naiwa-first-expedition-v1','milk-heroes-duo-v1','milk-heroes-looks-v1','milk-heroes-outfits-v1']);
contextBridge.exposeInMainWorld('naiwaSettings',{
  getItem:key=>allowed.has(key)?ipcRenderer.sendSync('settings-read',key):null,
  setItem:(key,value)=>allowed.has(key)&&ipcRenderer.sendSync('settings-write',value,key),
});
contextBridge.exposeInMainWorld('naiwaWindow',{
  startLan:()=>ipcRenderer.invoke('desktop-start-lan'),
  stopLan:()=>ipcRenderer.send('desktop-stop-lan'),
  toggleFullscreen:()=>ipcRenderer.invoke('desktop-toggle-fullscreen'),
});
