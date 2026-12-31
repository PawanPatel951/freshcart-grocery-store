const crypto=require("node:crypto");
const allowed=new Set(["catalog","order","recoverOrder","createPayment","verifyPayment","resumePayment","track","adminData","saveProduct","saveCoupon","saveSlot","status"]);
const admin=new Set(["adminData","saveProduct","saveCoupon","saveSlot","status"]);
const same=(a,b)=>{const x=Buffer.from(String(a||"")),y=Buffer.from(String(b||""));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
const sign=(v,key)=>crypto.createHmac("sha256",key).update(v).digest("hex");
const reply=(statusCode,body)=>({statusCode,headers:{"Content-Type":"application/json","Cache-Control":"no-store"},body:JSON.stringify(body)});
const logins=new Map(),checkoutLimits=new Map();
function validToken(token,key){if(typeof token!=="string")return false;const [expiry,signature,extra]=token.split(".");return !extra&&Number(expiry)>Date.now()&&Number(expiry)<Date.now()+12*3600000+1000&&same(signature,sign(expiry,key));}
exports.handler=async event=>{
 if(event.httpMethod!=="POST")return reply(405,{ok:false,error:"POST only."});
 try{
  if(!event.body||event.body.length>65000)return reply(400,{ok:false,error:"Invalid request."});
  const {action,payload={},token}=JSON.parse(event.body);
  const url=process.env.SHEETS_WEB_APP_URL, key=process.env.SHEETS_BRIDGE_SECRET, adminPassword=process.env.ADMIN_PASSWORD, sessionSecret=process.env.ADMIN_SESSION_SECRET;
  if(!url||!key||key.length<24||key.startsWith("replace_"))return reply(503,{ok:false,error:"Google Sheets is not configured. Set SHEETS_WEB_APP_URL and SHEETS_BRIDGE_SECRET in your private .env or Netlify environment."});
  if((action==="login"||admin.has(action))&&(!sessionSecret||!adminPassword||sessionSecret.length<32||adminPassword.length<12||sessionSecret.startsWith("replace_")||adminPassword.startsWith("replace_")))return reply(503,{ok:false,error:"Admin login is not configured. Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET."});
  if(action==="login"){
   const ip=event.headers?.["x-nf-client-connection-ip"]||"unknown";let hit=logins.get(ip);if(!hit||hit.until<Date.now())hit={n:0,until:Date.now()+600000};
   if(logins.size>10000)logins.clear();if(++hit.n>8)return reply(429,{ok:false,error:"Too many login attempts. Try later."});logins.set(ip,hit);
   if(!same(payload.password,adminPassword))return reply(401,{ok:false,error:"Incorrect password."});
   logins.delete(ip);const exp=String(Date.now()+8*3600000);return reply(200,{ok:true,data:{token:exp+"."+sign(exp,sessionSecret)}});
  }
  if(!allowed.has(action))return reply(400,{ok:false,error:"Unknown action."});
  if(["order","createPayment"].includes(action)){const ip=event.headers?.["x-nf-client-connection-ip"]||"unknown";let hit=checkoutLimits.get(ip);if(!hit||hit.until<Date.now())hit={n:0,until:Date.now()+600000};if(checkoutLimits.size>10000)checkoutLimits.clear();if(++hit.n>12)return reply(429,{ok:false,error:"Too many checkout attempts. Wait 10 minutes or use Track order."});checkoutLimits.set(ip,hit);}
  if(admin.has(action)&&!validToken(token,sessionSecret))return reply(401,{ok:false,error:"Please sign in again."});
  const parsed=new URL(url);if(parsed.protocol!=="https:"||parsed.hostname!=="script.google.com"||!parsed.pathname.endsWith("/exec"))throw Error("Invalid Google Apps Script URL");
  const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,payload,secret:key}),signal:AbortSignal.timeout(23000)});
  const data=await response.json().catch(()=>null);
  if(!data||typeof data.ok!=="boolean")return reply(502,{ok:false,error:"Google Sheets bridge did not return JSON. Check deployment access (Anyone), execute as Me, and use the /exec URL."});
  if(data.ok&&(action==="catalog"||action==="adminData")&&data.data?.backendVersion!==3)return reply(409,{ok:false,error:"Apps Script backend is an older version. Paste the new Code.gs, run setupStore, then deploy a new version of your existing web app."});
  if(data.ok&&["order","createPayment","verifyPayment","recoverOrder","resumePayment"].includes(action)&&data.data?.storage!=="google-sheets")return reply(409,{ok:false,error:"Order cannot be confirmed until the Google Sheets v3 backend is deployed."});
  return reply(data.ok?200:400,data);
 }catch(e){console.error("Store bridge:",e.message);return reply(502,{ok:false,error:"Store service unavailable. If payment was attempted, use Track order before retrying."});}
};
