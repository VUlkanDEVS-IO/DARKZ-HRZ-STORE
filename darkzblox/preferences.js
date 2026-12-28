(() => {
  "use strict";
  const THEME_KEY="darkzblox.theme.v1";
  const theme=localStorage.getItem(THEME_KEY)||"light";
  document.documentElement.dataset.theme=theme==="dark"?"dark":"light";
  const open=()=>{const dlg=document.getElementById("settings-dialog");if(!dlg)return;const lang=document.getElementById("settings-language");const themeSelect=document.getElementById("settings-theme");if(lang)lang.value=window.DARKZ_I18N?.locale||"en-US";if(themeSelect)themeSelect.value=document.documentElement.dataset.theme||"light";if(dlg.showModal)dlg.showModal();else dlg.setAttribute("open","");};
  const close=()=>{const dlg=document.getElementById("settings-dialog");if(dlg?.close)dlg.close();else dlg?.removeAttribute("open");};
  document.addEventListener("DOMContentLoaded",()=>{
    document.getElementById("settings-shortcut")?.addEventListener("click",open);
    document.querySelectorAll(".side-link").forEach(link=>{const label=link.textContent.replace(/\s+/g," ").trim();link.dataset.navLabel=label;link.title=label;link.setAttribute("aria-label",label);});
    document.getElementById("settings-language")?.addEventListener("change",e=>window.DARKZ_I18N?.setLocale(e.target.value));
    document.getElementById("settings-theme")?.addEventListener("change",e=>{const value=e.target.value==="dark"?"dark":"light";document.documentElement.dataset.theme=value;try{localStorage.setItem(THEME_KEY,value)}catch{}});
    document.querySelectorAll("[data-close-settings]").forEach(b=>b.addEventListener("click",close));
  },{once:true});
  window.DARKZ_PREFERENCES={openSettings:open};
})();