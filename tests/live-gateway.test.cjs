const test=require("node:test"),assert=require("node:assert/strict");
const {handler}=require("../netlify/functions/store.js");
test("gateway rejects old deployments, missing live storage, and accepts verified v3 responses",async()=>{
 const env={...process.env},fetchOriginal=global.fetch;
 try{
 process.env.SHEETS_WEB_APP_URL="https://script.google.com/macros/s/test/exec";
 process.env.SHEETS_BRIDGE_SECRET="test-mock-bridge-secret-long-enough";
 delete process.env.ADMIN_PASSWORD;delete process.env.ADMIN_SESSION_SECRET;
 const event=action=>({httpMethod:"POST",headers:{"x-nf-client-connection-ip":"test"},body:JSON.stringify({action,payload:{}})});
 global.fetch=async()=>({json:async()=>({ok:true,data:{products:[],coupons:[],slots:[]}})});
 let r=await handler(event("catalog"));assert.equal(r.statusCode,409);
 global.fetch=async()=>({json:async()=>({ok:true,data:{id:"fake",status:"Confirmed"}})});
 r=await handler(event("order"));assert.equal(r.statusCode,409);
 global.fetch=async()=>({json:async()=>({ok:true,data:{storage:"google-sheets",backendVersion:3,products:[]}})});
 r=await handler(event("catalog"));assert.equal(r.statusCode,200);
 global.fetch=async()=>({json:async()=>({ok:true,data:{storage:"google-sheets",id:"FC-MOCK",status:"Confirmed"}})});
 r=await handler(event("order"));assert.equal(r.statusCode,200);
 r=await handler(event("login"));assert.equal(r.statusCode,503);
 }finally{global.fetch=fetchOriginal;for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env);}
});
