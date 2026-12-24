(async function recovery() {
  const base = "https://hhouxwchxzwnlaogjxjl.supabase.co/auth/v1";
  const key = "sb_publishable_ppyaelH_Uh9c6ZZHUZhvmA_SJHqUuR1";
  const get = id => document.getElementById(id);
  const request = get("request"), change = get("change"), info = get("info");
  const url = new URL(location.href);
  const target = new URL("reset.html", url);
  history.replaceState(null,"",target.pathname);
  if (!get("codeRow")) {
    // Cached pre-upgrade markup with a newer script.
    location.replace(target.pathname+"?v=otp1"+(url.searchParams.has("code")?"&code="+encodeURIComponent(url.searchParams.get("code")):""));
    return;
  }
  let ios = url.searchParams.get("from")==="ios";
  let session=null, busy=false, verifying=false, nextSend=0;
  const otp=request.elements.otp;
  function mode(verify,message) {
    verifying=verify;
    get("codeRow").hidden=!verify;
    otp.required=verify;
    otp.value="";
    get("primary").textContent=verify?"Verify code":"Send verification code";
    get("switch").textContent=verify?"Request another code":"I already have a code";
    request.hidden=false;
    info.textContent=message;
  }
  function message(error) {
    if (error.status===429) return "Too many requests. Use the latest code or wait before trying again.";
    if (error.status>=400 && error.status<500) {
      if (error.kind==="password") return "Choose a different password with at least 12 characters.";
      if (error.kind==="verify") return "Check the email address and use the newest unexpired code.";
      return "Could not send the email. Wait before trying again or contact support.";
    }
    return "Could not complete the request. Check your connection and try again.";
  }
  async function api(path,body,token) {
    const headers={"Content-Type":"application/json",apikey:key};
    if (token) headers.Authorization="Bearer "+token;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    try {
      const response=await fetch(base+path,{method:token?"PUT":"POST",headers,body:JSON.stringify(body),
        signal:controller.signal,redirect:"error",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
      if (!response.ok) throw Object.assign(new Error(),{status:response.status,
        kind:token?"password":path==="/verify"?"verify":"send"});
      return response.json();
    } finally { clearTimeout(timer); }
  }
  function accept(data,email) {
    if (!data?.access_token || !data.user?.id || !email || data.user.email?.toLowerCase()!==email)
      throw Object.assign(new Error(),{status:400,kind:"verify"});
    session={token:data.access_token,id:data.user.id};
    request.reset();
    request.hidden=get("hint").hidden=true;
    info.textContent="Choose a new password for "+email+".";
    change.hidden=false;
  }
  function submit(form,callback) {
    form.addEventListener("submit",async e=>{
      e.preventDefault();
      if(busy || form.hidden)return;
      busy=true;
      const fields=[...form.elements];
      fields.forEach(el=>el.disabled=true);
      try {await callback();}
      catch(error) {
        if(form===change && [401,403].includes(error.status)) {
          session=null; change.reset(); change.hidden=true; get("hint").hidden=false;
          mode(false,"Session expired. Request a new code.");
        } else info.textContent=message(error);
      } finally {
        fields.forEach(el=>el.disabled=false);
        busy=false;
        info.focus();
      }
    });
  }
  get("switch").onclick=()=>mode(!verifying,verifying?"Request a new code only if needed.":"Enter your email and the code from your latest recovery email.");
  submit(request,async()=>{
    const email=request.elements.email.value.trim().toLowerCase();
    if (!verifying) {
      if(Date.now()<nextSend) {
        mode(true,"Check your inbox. Wait at least a minute before requesting another code.");
        return;
      }
      await api("/recover?redirect_to="+encodeURIComponent(target.href),{email});
      nextSend=Date.now()+60000;
      mode(true,"If this address has an account, check your inbox for a recovery code.");
      return;
    }
    const token=otp.value.replace(/[\s-]/g,"");
    if(!/^\d{6,10}$/.test(token)) {info.textContent="Enter all the digits from your recovery email.";return;}
    otp.value="";
    accept(await api("/verify",{type:"recovery",email,token}),email);
  });
  submit(change,async()=>{
    const password=change.elements.password.value;
    if(!session || password.length<12 || password!==change.elements.repeat.value){
      info.textContent="Use at least 12 characters and make sure both passwords match.";return;
    }
    const result=await api("/user",{password},session.token);
    if (result?.id!==session.id) throw new Error();
    session=null;
    change.reset(); change.hidden=true;
    info.textContent="Password saved. Return to your game and sign in with your player name.";
    get("return-game").hidden=!ios;
  });
  window.addEventListener("pagehide",()=>{session=null;request.reset();change.reset();});
  window.addEventListener("pageshow",e=>{if(e.persisted) location.reload();});
  // Allow links issued before the code rollout to complete in their original browser.
  if(url.searchParams.has("code")){
    try {
      const key="white-husky-password-recovery-v1";
      const old=JSON.parse(localStorage.getItem(key));
      if(!old?.verifier || !(Date.now()-old.at<3600000)) throw new Error();
      const data=await api("/token?grant_type=pkce",{auth_code:url.searchParams.get("code"),code_verifier:old.verifier});
      localStorage.removeItem(key);
      ios=old.returnToApp===true;
      accept(data,old.email);
    } catch {mode(false,"This old link could not be used. Request a verification code.");}
  } else mode(false,url.hash || url.searchParams.has("error")?"This link is no longer valid. Request a code instead.":"");
})();
