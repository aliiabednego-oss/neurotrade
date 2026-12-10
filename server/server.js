// NeuroTrade is a third-party interface. Users authenticate with their EXISTING Deriv account.
// No NeuroTrade account/password system exists. Tokens remain server-side.
import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E = process.env, PORT = Number(E.PORT || 3000);
const AUTH = 'https://auth.deriv.com/oauth2', API = 'https://api.derivws.com';
const sessions = new Map(); // Prototype only: use a shared encrypted session store in production.
const b64u = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const app = express(); app.disable('x-powered-by'); app.use(express.json({ limit: '10kb' }));
const secure = E.NODE_ENV === 'production' || String(E.BASE_URL || '').startsWith('https://');
const expectedOrigin = E.BASE_URL ? new URL(E.BASE_URL).origin : null;
const cookieName = 'nx_sid';
function getCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('='); if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}
function setSessionCookie(res, sid, maxAge=3600) {
  res.setHeader('Set-Cookie', `${cookieName}=${encodeURIComponent(sid)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}
function clearSessionCookie(res) { res.setHeader('Set-Cookie', `${cookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`); }
function getSession(req, res, create=false) {
  const sid = getCookie(req, cookieName); let s = sid && sessions.get(sid);
  if ((!s || (s.exp && Date.now() > s.exp)) && create) {
    if (sid) sessions.delete(sid);
    const next = crypto.randomUUID(); s = { createdAt: Date.now() }; sessions.set(next, s); setSessionCookie(res, next);
  }
  return s;
}
const authed = (req,res,next) => {
  const s = getSession(req,res,false);
  if (!s?.token || Date.now() > s.exp) return res.status(401).json({ error:'deriv_not_connected', message:'Connect your existing Deriv account first.' });
  req.s = s; next();
};
const hits = new Map();
function rateLimit(req,res,next) {
  const key = getCookie(req,cookieName) || req.ip, now=Date.now();
  const entry = hits.get(key) || { start:now, count:0 };
  if (now-entry.start > 60000) { entry.start=now; entry.count=0; }
  entry.count++; hits.set(key,entry);
  if (entry.count>30) return res.status(429).json({error:'slow_down'});
  next();
}
app.use((req,res,next)=>{ res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff'); res.setHeader('Referrer-Policy','same-origin'); next(); });

app.get('/auth/login',(req,res)=>{
  if (!E.DERIV_CLIENT_ID || !E.DERIV_REDIRECT_URI || !E.DERIV_SCOPES) return res.status(503).send('Deriv OAuth is not configured. Set DERIV_CLIENT_ID and DERIV_REDIRECT_URI on the server.');
  const s=getSession(req,res,true);
  s.verifier=b64u(crypto.randomBytes(32)); s.state=b64u(crypto.randomBytes(32));
  const u=new URL(AUTH+'/auth');
  u.search=new URLSearchParams({response_type:'code',client_id:E.DERIV_CLIENT_ID,redirect_uri:E.DERIV_REDIRECT_URI,
    scope:E.DERIV_SCOPES,state:s.state,
    code_challenge:b64u(crypto.createHash('sha256').update(s.verifier).digest()),code_challenge_method:'S256'});
  res.redirect(u.toString());
});
app.get('/auth/callback',async(req,res)=>{
  const s=getSession(req,res,false);
  if (!s || !s.state || !req.query.state || Buffer.byteLength(String(req.query.state)) !== Buffer.byteLength(String(s.state)) || !crypto.timingSafeEqual(Buffer.from(String(req.query.state)),Buffer.from(String(s.state))) || !req.query.code) return res.status(400).send('Invalid or expired OAuth state. Please reconnect from NeuroTrade.');
  const verifier=s.verifier; s.state=null; s.verifier=null; // one-time state
  try {
    const body=new URLSearchParams({grant_type:'authorization_code',client_id:E.DERIV_CLIENT_ID,code:String(req.query.code),redirect_uri:E.DERIV_REDIRECT_URI,code_verifier:verifier});
    if (E.DERIV_CLIENT_SECRET) body.set('client_secret',E.DERIV_CLIENT_SECRET);
    const r=await fetch(AUTH+'/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
    const t=await r.json().catch(()=>({}));
    if (!r.ok || !t.access_token) return res.status(502).send('Deriv authorisation could not be completed. Please try connecting again.');
    Object.assign(s,{token:t.access_token,exp:Date.now()+Math.max(60,Number(t.expires_in)||600)*1000,connectedAt:Date.now()});
    const oldSid=getCookie(req,cookieName),newSid=crypto.randomUUID();if(oldSid)sessions.delete(oldSid);sessions.set(newSid,s);setSessionCookie(res,newSid,Math.max(60,Number(t.expires_in)||600));
    res.redirect('/terminal.html?deriv=connected#connection');
  } catch { res.status(502).send('Could not reach Deriv authentication. Please try again.'); }
});
app.get('/api/session',(req,res)=>{const s=getSession(req,res,false);res.json({connected:!!(s?.token&&Date.now()<s.exp),expiresAt:s?.exp||null,provider:'Deriv'});});
// Account-mode policy is enforced on the server. This release permits simulation only.
app.post('/api/account-mode',(req,res)=>{const origin=req.headers.origin;if(expectedOrigin&&origin!==expectedOrigin)return res.status(403).json({error:'origin_not_allowed'});const mode=String(req.body?.mode||'');if(mode==='live')return res.status(403).json({error:'live_mode_locked',message:'Live trading is not enabled in this release.'});if(mode!=='simulation')return res.status(400).json({error:'invalid_account_mode'});res.json({ok:true,mode:'simulation',execution:'paper_only'});});
// Fail closed for every attempted live order route, including manually crafted API calls.
app.all(['/api/live-trading','/api/live-trading/*','/api/orders/live','/api/orders/live/*'],(req,res)=>res.status(403).json({error:'live_trading_disabled',message:'NeuroTrade V8 prototype does not accept live-money orders.'}));
app.get('/api/admin/summary',(req,res)=>{const expected=E.NEUROTRADE_ADMIN_KEY||E.EXTRADOLLAR_TRADER_ADMIN_KEY||E.TRADEVANTA_ADMIN_KEY||'';const supplied=String(req.headers['x-admin-key']||'');if(!expected||Buffer.byteLength(expected)!==Buffer.byteLength(supplied)||!crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(supplied)))return res.status(403).json({error:'admin_access_denied'});res.json({ok:true,service:'NeuroTrade',version:'8.0.0',uptimeSeconds:Math.floor(process.uptime()),derivAppConfigured:!!E.DERIV_CLIENT_ID,derivMode:'demo-only',realTradingEnabled:false,markupPercent:3,activeDerivSessions:[...sessions.values()].filter(x=>x.token&&Date.now()<x.exp).length,adminAuth:'environment secret'});});
app.get('/api/config',(req,res)=>res.json({provider:'Deriv',appConfigured:!!E.DERIV_CLIENT_ID,appId:E.DERIV_CLIENT_ID||null,redirectUri:E.DERIV_REDIRECT_URI||null,scopes:(E.DERIV_SCOPES||'').split(/\s+/).filter(Boolean),demoOnly:true,markupPercent:3}));
app.get('/api/accounts',authed,rateLimit,async(req,res)=>{
  try { const r=await fetch(API+'/trading/v1/options/accounts',{headers:{Authorization:'Bearer '+req.s.token}}); const data=await r.json().catch(()=>({})); res.status(r.status).json(data); }
  catch { res.status(502).json({error:'deriv_unavailable'}); }
});
app.post('/api/otp',authed,rateLimit,(req,res,next)=>{
  const origin=req.headers.origin; if (!expectedOrigin || origin !== expectedOrigin) return res.status(403).json({error:'origin_not_allowed'}); next();
},async(req,res)=>{
  const id=String(req.body?.accountId||'');
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(id)) return res.status(400).json({error:'bad_account_id'});
  try {
    const r=await fetch(`${API}/trading/v1/options/accounts/${encodeURIComponent(id)}/otp`,{method:'POST',headers:{Authorization:'Bearer '+req.s.token}});
    const j=await r.json().catch(()=>({})),url=j?.data?.url;
    if (!r.ok || !url) return res.status(r.status||502).json({error:'otp_failed',message:'Deriv could not issue an authenticated WebSocket URL for this account.'});
    // Fail closed: this release accepts only Deriv-issued demo WebSocket URLs.
    let parsed; try { parsed=new URL(url); } catch { return res.status(502).json({error:'invalid_otp_url'}); }
    if (parsed.protocol!=='wss:' || parsed.hostname!=='api.derivws.com' || parsed.pathname!=='/trading/v1/options/ws/demo' || !parsed.searchParams.has('otp'))
      return res.status(403).json({error:'demo_accounts_only',message:'This NeuroTrade build permits Deriv demo accounts only. Real-account execution is disabled.'});
    res.json({url:parsed.toString(),accountMode:'demo'});
  } catch { res.status(502).json({error:'deriv_unavailable'}); }
});
app.post('/auth/logout',(req,res)=>{const origin=req.headers.origin; if (!expectedOrigin || origin !== expectedOrigin) return res.status(403).json({error:'origin_not_allowed'}); const sid=getCookie(req,cookieName);if(sid)sessions.delete(sid);clearSessionCookie(res);res.json({ok:true});});
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
app.use(express.static(root,{index:'index.html',dotfiles:'deny'}));
app.listen(PORT,()=>console.log(`NeuroTrade / NeuroTrade V7 on http://localhost:${PORT}`));
