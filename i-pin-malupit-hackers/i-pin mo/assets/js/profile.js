(function () {
  'use strict';
  function currentUser(){ try{return JSON.parse(sessionStorage.getItem('ipinCurrentUser')||'null')}catch(e){return null;} }

  /* ---- Username + bio editing (saved on the account in localStorage) ---- */
  function readAccounts(){ try{const a=JSON.parse(localStorage.getItem('ipinAccounts')||'[]');return Array.isArray(a)?a:[];}catch(e){return [];} }
  function updateAccount(email, patch){
    const list=readAccounts(); const i=list.findIndex(a=>a.email===email.toLowerCase());
    if(i<0) return false;
    Object.assign(list[i], patch);
    try{ localStorage.setItem('ipinAccounts', JSON.stringify(list)); return true; }catch(e){ return false; }
  }
  // Rewrite the saved name on every comment / reply this account has written,
  // so the stored data itself carries the new name (no reposting needed).
  function syncNameEverywhere(email, newName){
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key||key.indexOf('ipinSocial_')!==0) continue;
        const data=JSON.parse(localStorage.getItem(key)||'null'); if(!data||!Array.isArray(data.comments)) continue;
        // keys look like ipinSocial_<owner email>_<pin id>; older entries without an author belong to that owner
        const ownerOfKey=key.slice('ipinSocial_'.length, key.lastIndexOf('_')).toLowerCase();
        let changed=false;
        const fix=entry=>{
          if(!entry.authorEmail && ownerOfKey===email){ entry.authorEmail=email; changed=true; }
          if((entry.authorEmail||'').toLowerCase()===email && entry.author!==newName){ entry.author=newName; changed=true; }
          if((entry.replyToEmail||'').toLowerCase()===email && entry.replyToName!==newName){ entry.replyToName=newName; changed=true; }
        };
        data.comments.forEach(c=>{ fix(c); (Array.isArray(c.replies)?c.replies:[]).forEach(fix); });
        if(changed) localStorage.setItem(key, JSON.stringify(data));
      }
    }catch(e){ console.error('Name sync failed', e); }
  }
  function initProfileEditing(user, avatar){
    const $=id=>document.getElementById(id);
    const email=user.email.toLowerCase();
    const account=()=>readAccounts().find(a=>a.email===email)||{};
    const nameEl=$('profileName'), nameBtn=$('editNameBtn'), nameForm=$('nameForm'), nameInput=$('nameInput'), nameError=$('nameError');
    const bioRow=$('bioRow'), bioAdd=$('bioAdd'), bioText=$('bioText'), bioBtn=$('bioEditBtn'), bioForm=$('bioForm'), bioInput=$('bioInput'), bioCounter=$('bioCounter');
    if(!nameEl||!nameForm||!bioForm) return;

    function currentName(){ return account().name || user.name || 'My Profile'; }
    function showName(){
      user.name=currentName(); nameEl.textContent=user.name;
      if(!avatar.querySelector('img')) avatar.textContent=user.name.trim().charAt(0).toUpperCase()||'?';
      nameBtn.hidden=false;
    }
    function showBio(){
      const bio=(account().bio||'').trim();
      bioRow.hidden=false;
      bioAdd.hidden=!!bio; bioText.hidden=!bio; bioBtn.hidden=!bio;
      bioText.textContent=bio;
    }
    showName(); showBio();

    nameBtn.addEventListener('click',()=>{
      nameForm.hidden=false; $('profileNameRow').hidden=true; nameError.textContent='';
      nameInput.value=currentName(); nameInput.focus(); nameInput.select();
    });
    function closeName(){ nameForm.hidden=true; $('profileNameRow').hidden=false; }
    $('nameCancel').addEventListener('click',closeName);
    nameInput.addEventListener('keydown',e=>{ if(e.key==='Escape') closeName(); });
    nameForm.addEventListener('submit',e=>{
      e.preventDefault();
      const value=nameInput.value.trim().replace(/\s+/g,' ');
      if(!value){ nameError.textContent='Username cannot be empty.'; return; }
      if(!updateAccount(email,{name:value})){ nameError.textContent='Could not save. Please check your browser storage.'; return; }
      // keep the current login session in step so every page shows the new name
      try{ sessionStorage.setItem('ipinCurrentUser', JSON.stringify(Object.assign({},JSON.parse(sessionStorage.getItem('ipinCurrentUser')||'{}'),{name:value}))); }catch(err){}
      syncNameEverywhere(email, value);
      closeName(); showName();
      if(typeof Toast!=='undefined') Toast.show('Username updated!');
    });

    function openBio(){ bioRow.hidden=true; bioForm.hidden=false; bioInput.value=(account().bio||''); updateCount(); bioInput.focus(); }
    function closeBio(){ bioForm.hidden=true; showBio(); }
    function updateCount(){ bioCounter.textContent=bioInput.value.length+'/'+bioInput.maxLength; }
    bioAdd.addEventListener('click',openBio); bioBtn.addEventListener('click',openBio);
    bioInput.addEventListener('input',updateCount);
    bioInput.addEventListener('keydown',e=>{ if(e.key==='Escape') closeBio(); });
    $('bioCancel').addEventListener('click',closeBio);
    bioForm.addEventListener('submit',e=>{
      e.preventDefault();
      if(!updateAccount(email,{bio:bioInput.value.trim()})){ alert('Could not save your bio. Please check your browser storage.'); return; }
      closeBio();
      if(typeof Toast!=='undefined') Toast.show('Bio saved!');
    });
  }
  function init(){
    const user=currentUser(); const avatar=document.getElementById('profileAvatar');
    const input=document.getElementById('profilePhotoInput'); const remove=document.getElementById('removeProfilePhoto');
    if(!avatar||!input||!user||!user.email)return;
    initProfileEditing(user, avatar);
    const key='ipinProfilePhoto_'+user.email.toLowerCase();
    function render(){ let src=null; try{src=localStorage.getItem(key)}catch(e){} avatar.innerHTML=''; if(src){const img=document.createElement('img');img.src=src;img.alt='Profile picture';avatar.appendChild(img);}else avatar.textContent=(user.name||'?').trim().charAt(0).toUpperCase(); }
    input.addEventListener('change',()=>{const file=input.files&&input.files[0];if(!file)return;if(!file.type.startsWith('image/')){alert('Please choose an image file.');input.value='';return;}const reader=new FileReader();reader.onload=()=>{const image=new Image();image.onload=()=>{const canvas=document.createElement('canvas');const side=500;canvas.width=side;canvas.height=side;const ctx=canvas.getContext('2d');const scale=Math.max(side/image.width,side/image.height);const w=image.width*scale,h=image.height*scale;ctx.drawImage(image,(side-w)/2,(side-h)/2,w,h);const data=canvas.toDataURL('image/jpeg',0.82);try{localStorage.setItem(key,data);render();}catch(e){alert('Unable to save the profile picture. Please use a smaller image.');}};image.src=reader.result;};reader.readAsDataURL(file);});
    remove.addEventListener('click',()=>{try{localStorage.removeItem(key)}catch(e){}input.value='';render();});
    render();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();