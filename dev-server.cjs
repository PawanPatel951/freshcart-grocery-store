"use strict";
// Dependency-free HTTP preview, with the same clean URLs and API as Netlify.
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { handler } = require("./netlify/functions/store.js");
const ROOT = path.join(__dirname, "public");
const ROUTES = new Map([["/", "index.html"], ["/shop","shop.html"], ["/product","product.html"], ["/cart","cart.html"], ["/checkout","checkout.html"], ["/track","track.html"], ["/about","about.html"], ["/contact","contact.html"], ["/admin","admin.html"]]);
const MIME = {".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".ico":"image/x-icon",".woff2":"font/woff2"};
function route(pathname) {
  if(pathname==="/index.html/admin"||pathname==="/index.html/admin/")return {redirect:"/admin"};
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (ROUTES.has(clean)) return pathname !== clean ? {redirect:clean} : {file:ROUTES.get(clean)};
  for (const [url, file] of ROUTES) if (clean === "/" + file) return {redirect:url};
  const parts = clean.split("/").filter(Boolean);
  if (parts.length >= 2 && ["assets","css","js"].includes(parts[0]) && parts.every(x=>/^[a-zA-Z0-9_.-]+$/.test(x)&&x!==".."&&x!==".")) return {file:parts.join("/")};
  return null;
}
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin"};
function createServer(){
 return http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,"http://localhost");
   if(url.pathname==="/api/store"||url.pathname==="/.netlify/functions/store"){
    if(req.method!=="POST"){res.writeHead(405,{"Content-Type":"application/json"});return res.end(JSON.stringify({ok:false,error:"POST only."}));}
    let chunks=[],len=0;for await(const chunk of req){len+=chunk.length;if(len>65536){res.writeHead(413,{"Content-Type":"application/json"});return res.end(JSON.stringify({ok:false,error:"Request too large."}));}chunks.push(chunk);}
    const reply=await handler({httpMethod:"POST",headers:{"x-nf-client-connection-ip":req.socket.remoteAddress},body:Buffer.concat(chunks).toString("utf8")});
    res.writeHead(reply.statusCode,reply.headers);return res.end(reply.body);
   }
   if(!["GET","HEAD"].includes(req.method)){res.writeHead(405,headers);return res.end("Method not allowed.");}
   let target=route(decodeURIComponent(url.pathname));
   if(target?.redirect){res.writeHead(308,{...headers,Location:target.redirect+url.search});return res.end();}
   if(!target){res.writeHead(404,{...headers,"Content-Type":"text/html; charset=utf-8"});return res.end("<!doctype html><html><meta name=viewport content='width=device-width'><title>Page not found | FreshCart</title><body style='font:18px system-ui;padding:3rem;background:#f7f8ef;color:#153a2a'><h1>Page not found</h1><p>This page is not available.</p><a href='/'>Back to FreshCart</a></body></html>");}
   const file=path.join(ROOT,target.file), data=await fs.readFile(file);
   res.writeHead(200,{...headers,"Content-Type":MIME[path.extname(file)]||"application/octet-stream"});
   res.end(req.method==="HEAD"?undefined:data);
  }catch(error){res.writeHead(error.code==="ENOENT"?404:500,{...headers,"Content-Type":"text/plain"});res.end("Unable to serve this page.");}
 });
}
if(require.main===module){
 try{process.loadEnvFile(path.join(__dirname,".env"));}catch(error){if(error.code!=="ENOENT")console.warn("Unable to load .env. Use Node 20.12+ for live local testing.");}
 const port=Number(process.env.PORT||5173);
 createServer().listen(port,"127.0.0.1",()=>console.log("FreshCart ready: http://localhost:"+port+"\nAdmin: http://localhost:"+port+"/admin"));
}
module.exports={createServer,route};
