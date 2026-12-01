(function(){
if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})});
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)return;
var ev=null;
function btn(){if(document.getElementById('cwsInstall'))return;var b=document.createElement('button');b.id='cwsInstall';b.type='button';b.textContent='Install CWS app';
b.style.cssText='position:fixed;left:16px;bottom:16px;z-index:9998;padding:10px 16px;border-radius:999px;border:1px solid #34404f;background:#c3c9d1;color:#0b0e13;font:600 14px Montserrat,system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.35)';
b.onclick=function(){if(ev){ev.prompt();ev.userChoice.then(function(){ev=null;b.remove()})}else alert('On iPhone or iPad: tap the Share button, then "Add to Home Screen".')};document.body.appendChild(b)}
addEventListener('beforeinstallprompt',function(e){e.preventDefault();ev=e;btn()});
addEventListener('appinstalled',function(){var b=document.getElementById('cwsInstall');if(b)b.remove()});
if(/iphone|ipad|ipod/i.test(navigator.userAgent))addEventListener('DOMContentLoaded',btn);
})();
