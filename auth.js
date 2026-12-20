import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const configReady = firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("PASTE_") && firebaseConfig.appId && !firebaseConfig.appId.includes("PASTE_");
let auth = null, currentUser = null, sessionId = sessionStorage.getItem("flipWorldSessionId") || crypto.randomUUID(), profile = null, isAdmin = false, sessionTimer = null, pendingPage = "login";
sessionStorage.setItem("flipWorldSessionId", sessionId);
const message = (text, error=false) => { const el=$("authMessage"); if(el){el.textContent=text;el.style.color=error?"#ff9aa9":"#9fb2dc";} };
async function api(action, extra={}) {
  if (!currentUser) throw new Error("Sign in first.");
  const token = await currentUser.getIdToken();
  const response = await fetch("/api/account", {method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({action,sessionId,...extra})});
  const data = await response.json();
  if (!response.ok) { const e=new Error(data.error||"Request failed.");e.code=data.code;e.status=response.status;throw e; }
  return data;
}
function refreshAuthPage() {
  if (!window.flipWorldOpeningDone) return;
  ["loginScreen","homeScreen","charactersScreen","adventureScreen","rewardsScreen","adminScreen"].forEach(id=>$(id)?.classList.add("hidden"));
  if (pendingPage === "username") {
    $("usernameModal").classList.remove("hidden");
  } else {
    $("usernameModal").classList.add("hidden");
    $(pendingPage === "home" ? "homeScreen" : "loginScreen").classList.remove("hidden");
  }
}
window.FlipAuthUI = { refresh: refreshAuthPage };
function showSignedIn(data) {
  pendingPage = "home";
  refreshAuthPage();
  $("signedInPanel").classList.remove("hidden");
  const displayName=profile?.username||currentUser.displayName||"PLAYER";
  $("signedUsername").textContent=displayName;
  $("homeGreeting").textContent="HELLO, "+displayName.toUpperCase();
  $("signedEmail").textContent=currentUser.email||"";
  $("userAvatar").textContent=(profile?.username||currentUser.displayName||"P").slice(0,1).toUpperCase();
  $("adminOpen").classList.toggle("hidden",!isAdmin);
  $("adminScreen").classList.add("hidden");
  window.dispatchEvent(new CustomEvent("flipworld:profile",{detail:{profile,isAdmin}}));
}
function askUsername() {
  pendingPage = "username";
  refreshAuthPage();
  $("signedInPanel").classList.add("hidden");
  $("signedUsername").textContent="PLAYER";
  $("homeGreeting").textContent="HELLO, PLAYER";
  $("signedEmail").textContent=currentUser?.email||"";
  $("userAvatar").textContent="P";
  $("adminOpen").classList.add("hidden");
  $("usernameModal").classList.remove("hidden");
  $("usernameInput").value="";
  $("usernameModalTitle").textContent="CHOOSE A USERNAME";
  $("saveUsernameBtn").textContent="CONFIRM USERNAME";
  $("usernameInput").focus();
}
async function signIn() {
  if (!configReady || !auth) { message("Google sign-in is not ready. Please check the Firebase web app settings.",true); return; }
  const button=$("googleLoginBtn");
  button.disabled=true;
  message("Opening Google sign-in...");
  try {
    const result = await signInWithPopup(auth, new GoogleAuthProvider());
    if (result?.user) message("Google sign-in successful. Loading your player profile...");
  } catch(e) {
    if (e.code === "auth/popup-blocked") {
      try {
        message("Popup blocked. Switching to Google sign-in in this tab...");
        await signInWithRedirect(auth, new GoogleAuthProvider());
        return;
      } catch (redirectError) {
        message("Google sign-in redirect: " + (redirectError.message || redirectError.code || "Please try again."), true);
        button.disabled=false;
        return;
      }
    }
    const friendly =
      e.code==="auth/unauthorized-domain" ? "This website address is not authorized in Firebase Authentication."
      : e.code==="auth/operation-not-allowed" ? "Google sign-in is not enabled in Firebase Authentication."
      : e.code==="auth/popup-blocked" ? "The browser blocked the Google sign-in window. Allow pop-ups for this website and try again."
      : e.code==="auth/popup-closed-by-user" ? "Google sign-in was closed before it finished. Tap Continue with Google to try again."
      : e.code==="auth/cancelled-popup-request" ? "A Google sign-in window is already opening."
      : (e.message||e.code||"Please try again.");
    message("Google sign-in: "+friendly,true);
    button.disabled=false;
  }
}

async function signedIn(user) {
  currentUser=user;
  try {
    const data=await api("claimSession");
    profile=data.profile;isAdmin=data.isAdmin;
    if (!profile?.username) {
      askUsername();
    } else {
      showSignedIn(data);
      message("Cloud save connected.");
    }
    if (sessionTimer) clearInterval(sessionTimer);
    sessionTimer=setInterval(async()=>{
      if(!currentUser)return;
      try { const s=await api("checkSession"); if(!s.active){clearInterval(sessionTimer);sessionTimer=null;await signOut(auth);alert("This account was opened on another device. This device has been signed out.");} }
      catch(e){ if(e.code==="SESSION_REPLACED"){clearInterval(sessionTimer);await signOut(auth);} }
    },5000);
  } catch(e) { message(e.message,true); }
  $("googleLoginBtn").disabled=false;
}
async function submitUsername() {
  const username=$("usernameInput").value.trim();
  $("saveUsernameBtn").disabled=true;$("usernameError").textContent="Checking username...";
  try { const data=await api("setUsername",{username});profile=data.profile;isAdmin=data.isAdmin;$("usernameModal").classList.add("hidden");showSignedIn(data);message("Username saved. Cloud save is ready."); }
  catch(e){$("usernameError").textContent=e.message;$("usernameError").style.color="#ff9aa9";}
  $("saveUsernameBtn").disabled=false;
}
async function signOutPlayer() {
  if(sessionTimer)clearInterval(sessionTimer);sessionTimer=null;
  try{await signOut(auth);}finally{currentUser=null;profile=null;isAdmin=false;pendingPage="login";$("signedInPanel").classList.add("hidden");refreshAuthPage();message("Signed out.");}
}
window.FlipCloud={
  async saveGame(extra={}) { if(!currentUser||!profile?.username)return;try{await api("save",{completedLevels:Number(localStorage.getItem("flipWorldCompleted")||0),walletCoins:Number(localStorage.getItem("flipWorldCoins")||0),walletDiamonds:Number(localStorage.getItem("flipWorldDiamonds")||0),claimedMilestones:JSON.parse(localStorage.getItem("flipWorldClaimedRewards")||"[]"),ownedCharacters:JSON.parse(localStorage.getItem("flipWorldOwnedCharacters")||'["Alwin"]'),equippedCharacter:localStorage.getItem("flipWorldEquippedCharacter")||"Alwin",...extra});}catch(e){if(e.code==="SESSION_REPLACED")await signOutPlayer();else message("Cloud save paused: "+e.message,true);} },
  async loadProfile() { if(!currentUser)return null;return api("profile"); }
};
$("googleLoginBtn").addEventListener("click",signIn);
$("saveUsernameBtn").addEventListener("click",submitUsername);
$("editUsernameBtn").addEventListener("click",()=>{if(!currentUser||!profile?.username)return;$("usernameInput").value=profile.username;$("usernameModalTitle").textContent="CHANGE USERNAME";$("saveUsernameBtn").textContent="SAVE NEW USERNAME";$("usernameError").textContent="Your new username must be unique.";$("usernameModal").classList.remove("hidden");$("usernameInput").focus();$("usernameInput").select();});
$("usernameInput").addEventListener("keydown",e=>{if(e.key==="Enter")submitUsername();});
$("signOutBtn").addEventListener("click",signOutPlayer);
$("adminOpen").addEventListener("click",async()=>{if(!isAdmin){message("Admin access is restricted to the owner account.",true);return;}document.querySelectorAll(".front-screen").forEach(x=>x.classList.add("hidden"));$("adminScreen").classList.remove("hidden");$("adminMessage").textContent="Loading players...";try{const data=await api("adminPlayers");$("adminPlayersBody").innerHTML="";for(const p of data.players){const tr=document.createElement("tr");for(const v of [p.username,p.email,p.completedLevels,p.walletCoins,p.walletDiamonds]){const td=document.createElement("td");td.textContent=String(v);tr.appendChild(td);} $("adminPlayersBody").appendChild(tr);} $("adminMessage").textContent=data.players.length+" registered players.";}catch(e){$("adminMessage").textContent=e.message;}});
document.querySelectorAll('[data-back]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.back==="homeScreen")$("adminScreen").classList.add("hidden");}));
const adventureButton=$("adventureOpen");
adventureButton.addEventListener("click",e=>{if(!currentUser||!profile?.username){e.stopImmediatePropagation();pendingPage="login";refreshAuthPage();message("Sign in with Google and create a username before playing.",true);}},true);
if (configReady) {
  const app=initializeApp(firebaseConfig);
  auth=getAuth(app);
  setPersistence(auth,browserLocalPersistence)
    .then(async()=>{
      try { await getRedirectResult(auth); }
      catch(e) { message("Google sign-in: " + (e.message || e.code || "Please try again."), true); }
      onAuthStateChanged(auth,user=>{
        if(user) {
          $("googleLoginBtn").disabled=true;
          signedIn(user);
        } else {
          currentUser=null;profile=null;isAdmin=false;pendingPage="login";
          $("adminScreen").classList.add("hidden");$("adminOpen").classList.add("hidden");
          $("signedInPanel").classList.add("hidden");refreshAuthPage();
          $("googleLoginBtn").disabled=false;
        }
      });
    })
    .catch(e=>{
      message("Authentication setup failed: "+(e.message||e.code||"Please refresh and try again."),true);
      $("googleLoginBtn").disabled=false;
    });
} else message("Firebase web app settings are incomplete. Check firebase-config.js.",true);
