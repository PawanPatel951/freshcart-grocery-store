const test=require("node:test"),assert=require("node:assert/strict");
const {createServer,route}=require("../dev-server.cjs");
test("clean URLs map to HTML files without exposing source code",()=>{
 for(const name of ["shop","product","cart","checkout","track","about","contact","admin"])assert.deepEqual(route("/"+name),{file:name+".html"});
 assert.deepEqual(route("/index.html/admin"),{redirect:"/admin"});
 assert.deepEqual(route("/about.html"),{redirect:"/about"});
 assert.deepEqual(route("/admin/"),{redirect:"/admin"});
 assert.equal(route("/.env"),null);
 assert.equal(route("/js/../.env"),null);
 assert.equal(route("/netlify/functions/store.js"),null);
});
test("local HTTP server responds to pages, maintains clean URLs and serves assets",async()=>{
 const s=createServer();await new Promise(resolve=>s.listen(0,"127.0.0.1",resolve));const base="http://127.0.0.1:"+s.address().port;
 try{
 for(const name of ["","shop","product","cart","checkout","track","about","contact","admin"]){const r=await fetch(base+"/"+name);assert.equal(r.status,200,name);const html=await r.text();assert.match(html,new RegExp('data-page="'+(name||"index")+'"'));assert.equal(new URL(r.url).pathname,"/"+name);}
 const r=await fetch(base+"/product.html?id=p01",{redirect:"manual"});assert.equal(r.status,308);assert.equal(r.headers.get("location"),"/product?id=p01");
 assert.equal((await fetch(base+"/assets/market-hero.webp")).status,200);
 assert.equal((await fetch(base+"/css/style.css")).status,200);
 assert.equal((await fetch(base+"/js/app.js")).status,200);
 assert.equal((await fetch(base+"/.env")).status,404);
 assert.equal((await fetch(base+"/api/store")).status,405);
 }finally{await new Promise(resolve=>s.close(resolve));}
});
