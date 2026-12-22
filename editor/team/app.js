(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const node=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  let team,busy=false,reviewing;
  const roleInfo={
    editor:'Editors can review cases and submit text corrections for your approval.',
    publisher:'Publishers can also publish their own corrections directly to GitHub and the public reader.'
  };
  const status=(message,ok=false)=>{
    $('feedback').textContent=message;
    $('feedback').dataset.level=ok?'ok':'';
  };
  async function api(endpoint,input){
    const options={cache:'no-store',credentials:'same-origin',redirect:'error',headers:{}};
    if(input){
      options.method='POST';
      options.body=JSON.stringify(input);
      options.headers={'Content-Type':'application/json','X-Calov-Editor':'1','X-Calov-Account':team.email};
    }
    let reply;
    try{reply=await fetch('/editor/'+endpoint,options)}
    catch{throw Error('Check your sign-in and refresh to see the latest saved state.')}
    const value=await reply.json().catch(()=>null);
    if(!reply.ok||!value)throw Error(value?.error||'Unable to confirm this request. Check administrator access and refresh.');
    return value;
  }
  const row=(title,subtitle)=>{
    const box=node('div',undefined,'person'),copy=node('div');
    copy.append(node('strong',title),node('small',subtitle));
    box.append(copy);
    return box;
  };
  function controls(disabled){
    busy=disabled;
    $('refresh').disabled=disabled;
    $('workspace').inert=disabled;
    $('close').disabled=$('sendBack').disabled=$('approved').disabled=disabled;
    $('publish').disabled=disabled||!$('approved').checked;
  }
  function display(data){
    team=data;
    $('account').textContent='Administrator · '+data.email;
    if(data.policyURL)$('policy').href=data.policyURL;
    $('people').replaceChildren(row(data.email,'Administrator · Manages access and reviews submissions'));
    for(const {email,role} of data.members){
      const member=row(email,role==='editor'?'Submits for review':'Can publish directly');
      const select=$('role').cloneNode(true);
      select.removeAttribute('id');
      select.setAttribute('aria-label','Role for '+email);
      select.value=role;
      select.onchange=()=>{
        const next=select.value;
        select.value=role;
        if(next!==role&&confirm('Change '+email+' to '+next+'?\n\n'+roleInfo[next]))update(email,next);
      };
      const remove=node('button','Remove','remove');
      remove.setAttribute('aria-label','Remove '+email);
      remove.onclick=()=>{
        if(confirm('Remove '+email+' from Calov? Access stops on the next request. Saved work and history are retained.'))update(email);
      };
      member.append(select,remove);
      $('people').append(member);
    }
    $('queueList').replaceChildren();
    $('count').textContent=data.submissions.length;
    if(!data.submissions.length)$('queueList').append(node('p','No corrections are waiting for review.'));
    for(const item of data.submissions){
      const card=row(item.email,item.pending?'Publication interrupted':'Submitted '+new Date(item.submitted).toLocaleString());
      const button=node('button',item.pending?'Check publication':'Review changes');
      button.onclick=()=>inspect(item);
      card.append(button);
      $('queueList').append(card);
    }
    $('workspace').hidden=false;
  }
  async function reload(message=''){
    if(busy)return;
    controls(true);
    try{display(await api('team'));status(message,true)}
    catch(error){status(error.message)}
    finally{controls(false)}
  }
  async function update(email,role){
    if(busy)return;
    controls(true);
    status('Saving access…',true);
    try{
      const result=await api('team',{version:team.version,action:role?'grant':'remove',email,role});
      display(result);
      $('add').reset();
      $('role').onchange();
      status(role?'Saved '+email+' as '+role+'. The same address must be in Calov reviewers.':
        'Removed '+email+'. Remove the address from Calov reviewers in Cloudflare too.',true);
    }catch(error){status(error.message)}
    finally{controls(false)}
  }
  $('role').onchange=()=>$('details').textContent=roleInfo[$('role').value];
  $('add').onsubmit=event=>{
    event.preventDefault();
    const email=$('email').value.trim().toLowerCase(),role=$('role').value;
    if(team.email===email||team.members.some(m=>m.email===email)){
      status('This person is already on the team. Use the role selector next to their name.');
      return;
    }
    if(role==='publisher'&&!confirm('Allow '+email+' to publish directly to GitHub and the public reader?'))return;
    update(email,role);
  };
  // Preserve the complete wording and mark the span between the common
  // prefix and suffix. Work in code points, including for historic type.
  function comparison(language,values){
    const block=node('div',undefined,'comparison');
    const [left,right]=values.map(s=>Array.from(s));
    let a=0,b=0;
    while(a<left.length&&left[a]===right[a])a++;
    while(b<Math.min(left.length,right.length)-a&&left.at(-1-b)===right.at(-1-b))b++;
    [left,right].forEach((text,i)=>{
      const panel=node('div'),wording=node('p');
      wording.lang=language==='Latin'?'la':'en';
      const end=text.length-b;
      wording.append(text.slice(0,a).join(''));
      if(a<end)wording.append(node('mark',text.slice(a,end).join('')));
      wording.append(text.slice(end).join(''));
      panel.append(node('small',language+(i?' · Proposed':' · At draft start')),wording);
      block.append(panel);
    });
    return block;
  }
  async function inspect(item){
    if(busy)return;
    const {email,version,base}=item;
    controls(true);
    reviewing=null;
    $('approve').hidden=true;
    $('changes').replaceChildren();
    $('notice').textContent='Reading the submitted draft…';
    $('approved').checked=false;
    $('submittedBy').textContent=email;
    $('review').showModal();
    $('review').scrollTop=0;
    try{
      const draft=await api('review',{action:'inspect',email,version,base});
      if(!draft.changes.length)throw Error('No changes remain. Refresh the team page.');
      for(const change of draft.changes){
        const section=node('section'),heading=node('h3');
        const link=node('a','Volume '+change.volume+' · Leaf '+change.leaf+' · '+change.passage+' ↗');
        link.href=(change.volume===1?'/':'/v'+String(change.volume).padStart(2,'0')+'/')+'#'+encodeURIComponent(change.passage);
        link.target='_blank';link.rel='noopener noreferrer';
        heading.append(link);
        section.append(heading);
        for(const language of ['Latin','English']){
          const values=change[language.toLowerCase()];
          if(values[0]!==values[1])section.append(comparison(language,values));
        }
        $('changes').append(section);
      }
      const blocked=draft.stale||(!draft.active&&!draft.pending);
      $('notice').textContent=draft.stale&&draft.pending?'This interrupted publication conflicts with a newer reader. Check private history and reconcile the source with the maintainer before resuming.':
        draft.stale?'The reader changed. Return this draft so the editor can reconcile the changes.':
        draft.pending?'Publication is incomplete. The source or reader may already have changed. Check the private history before resuming.':
        !draft.active?'This person no longer has access. Publication is disabled.':'';
      $('sendBack').hidden=draft.pending;
      $('publish').hidden=$('confirm').hidden=blocked;
      $('publish').textContent=draft.pending?'Resume publication':'Publish corrections';
      $('approve').hidden=false;
      reviewing={email,version,base};
    }catch(error){$('notice').textContent=error.message}
    finally{controls(false)}
  }
  async function finish(action){
    if(busy||!reviewing||(action==='publish'&&(!$('approved').checked||$('publish').hidden)))return;
    if(action==='return'&&!confirm('Return the complete draft to '+reviewing.email+' for revision? Their saved text will remain intact.'))return;
    controls(true);
    $('notice').textContent=action==='publish'?'Publishing the reviewed text…':'Returning the draft…';
    $('review').scrollTop=0;
    try{
      await api('review',{...reviewing,action});
      reviewing=null;
      $('review').close();
    }catch(error){
      $('notice').textContent=error.message+' Close and refresh before trying again.';
      $('approve').hidden=true;
      return;
    }finally{controls(false)}
    await reload(action==='publish'?'Published. Open Private history for the correction reference.':'Draft returned. The editor can revise and resubmit it.');
  }
  $('approved').onchange=()=>$('publish').disabled=busy||!$('approved').checked;
  $('review').oncancel=e=>{if(busy)e.preventDefault()};
  $('close').onclick=()=>$('review').close();
  $('sendBack').onclick=()=>finish('return');
  $('publish').onclick=()=>finish('publish');
  $('refresh').onclick=()=>reload();
  reload();
})();
