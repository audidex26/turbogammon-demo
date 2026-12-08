// The recovery transaction starts here on every platform, so native apps
// never have to receive or store a browser recovery credential.
(async function recovery() {
  const base = "https://hhouxwchxzwnlaogjxjl.supabase.co/auth/v1";
  const key = "sb_publishable_ppyaelH_Uh9c6ZZHUZhvmA_SJHqUuR1";
  const target = new URL("reset.html", location.href);
  const storageKey = "white-husky-password-recovery-v1";
  const request = document.getElementById("request"), change = document.getElementById("change");
  const info = document.getElementById("info");
  let session;
  let returnToApp = false;
  async function api(path, body, token) {
    const headers = {"Content-Type":"application/json", apikey:key};
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(base + path,{method:token ? "PUT" : "POST",headers,
      body:JSON.stringify(body),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
    if (!response.ok) throw new Error(response.status === 429 ? "Too many requests. Please try again later." :
      "The request could not be completed. Check your connection or request a fresh link.");
    return response.json();
  }
  function encode(bytes) {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  }
  function submit(form, callback) {
    form.addEventListener("submit",async event => {
      event.preventDefault();
      const button = form.querySelector("button");
      if (button.disabled) return;
      button.disabled = true;
      try {await callback();} catch(error) {info.textContent = error.message;}
      finally {button.disabled = false;}
    });
  }
  const url = new URL(location.href);
  history.replaceState(null,"",target.pathname);
  if (url.searchParams.has("code")) {
    try {
      const transaction = JSON.parse(localStorage.getItem(storageKey));
      if (!transaction || Date.now()-transaction.at > 3600000) throw new Error("Open the reset link in the browser where you requested it, or request a fresh link.");
      session = await api("/token?grant_type=pkce",{auth_code:url.searchParams.get("code"),code_verifier:transaction.verifier});
      if (!session.access_token || session.user?.email?.toLowerCase() !== transaction.email) throw new Error("Account mismatch. Request a fresh reset link.");
      localStorage.removeItem(storageKey);
      returnToApp = transaction.returnToApp === true;
      change.hidden = false;
      info.textContent = "Choose a password for " + session.user.email + ".";
    } catch (error) { request.hidden=false; info.textContent=error.message; }
  } else {
    request.hidden=false;
    info.textContent = (url.hash || url.searchParams.has("error")) ? "That reset link is invalid or expired. Request a fresh link." : "Request a link and open it in this browser.";
  }
  submit(request,async () => {
    const email = request.elements.email.value.trim().toLowerCase();
    const verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = encode(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
    // Keep the verifier for an earlier delivered link if this request is throttled.
    const transaction = {email,verifier,at:Date.now(),returnToApp:url.searchParams.get("from")==="ios"};
    await api("/recover?redirect_to="+encodeURIComponent(target.href),{email,code_challenge:challenge,code_challenge_method:"s256"});
    localStorage.setItem(storageKey,JSON.stringify(transaction));
    request.hidden=true; info.textContent="If this address has an account, check your inbox for the reset link.";
  });
  submit(change,async () => {
    const result = await api("/user",{password:change.elements.password.value},session.access_token);
    if (result.id !== session.user.id) throw new Error("Password update could not be verified.");
    if (returnToApp) document.getElementById("return-game").href = "turbogammon://sign-in";
    session=null; change.reset(); change.hidden=true; info.textContent="Password saved. Return to your game and sign in.";
  });
})();
