const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const dir=path.join(__dirname,"../public/js");
async function render(page,protocol="http:"){
 const nodes=new Map(),dialogs=[],storage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
 const element=()=>({innerHTML:"",textContent:"",dataset:{},classList:{toggle:()=>false,add:()=>{},remove:()=>{},contains:()=>false},setAttribute:()=>{},addEventListener:()=>{},contains:()=>false,querySelector:()=>({onclick:null}),showModal(){this.open=true;},close(){this.open=false;},remove(){},});
 const document={body:{dataset:{page},append:el=>dialogs.push(el)},createElement:()=>element(),querySelector:q=>{if(!nodes.has(q))nodes.set(q,element());return nodes.get(q)},querySelectorAll:()=>[],addEventListener:()=>{}};
 const ctx={document,location:{protocol,search:"",pathname:page==="index"?"/":"/"+page},sessionStorage:storage,localStorage:storage,URLSearchParams,Intl,Date,console,matchMedia:()=>({matches:true}),clearInterval:()=>{},setInterval:()=>0,clearTimeout:()=>{},setTimeout:()=>0,StoreAPI:{session:()=>"",request:async()=>ctx.FRESH_SEED},StoreCore:{dates:()=>["2027-01-01"]},innerHeight:900,scrollTo:()=>{},CSS:{escape:v=>v}};
 ctx.window=ctx;vm.createContext(ctx);
 for(const f of ["config.js","data.js","app.js"]){const res=vm.runInContext(fs.readFileSync(path.join(dir,f),"utf8"),ctx);if(res&&typeof res.then==="function")await res;}
 nodes.ctx=ctx;nodes.dialogs=dialogs;return nodes;
}
test("home renders hero, clean nav links, products, and footer contact without admin link",async()=>{
 const n=await render("index"),main=n.get("#main").innerHTML,header=n.get("#header").innerHTML,footer=n.get("#footer").innerHTML,hero=n.get("#heroShowcase").innerHTML;
 assert.match(hero,/Good food/);assert.match(hero,/market-hero\.webp/);assert.match(main,/Fresh favourites/);assert.match(main,/href="\/product\?id=p01"/);assert.match(header,/href="\/about"/);assert.match(header,/href="\/contact"/);assert.match(footer,/hello@freshcart\.example/);assert.doesNotMatch(footer,/href="\/admin"/);assert.doesNotMatch(header+footer+main,/href="[^"]+\.html/);assert.doesNotMatch(main,/Unable to load FreshCart/);
});
test("contact and admin login render at clean routes; file mode shows server instructions",async()=>{
 const c=await render("contact");assert.match(c.get("#main").innerHTML,/How can we help/);const a=await render("admin");assert.match(a.get("#main").innerHTML,/Admin sign in/);const f=await render("index","file:");assert.match(f.get("#main").innerHTML,/npm run dev/);assert.match(f.get("#main").innerHTML,/localhost:5173\/admin/);
});

test("order confirmation is a centered dialog and cart notification includes product and basket link",async()=>{const n=await render("index");vm.runInContext('orderSuccess({id:"FC-TEST",status:"Confirmed",total:100,payment:"Cash on delivery",storage:"google-sheets",emailStatus:"Queued",date:"2027-01-01"});',n.ctx);const el=n.dialogs[0];assert.match(el.className,/order-success-popup/);assert.equal(el.open,true);assert.match(el.innerHTML,/Order placed successfully!/);assert.match(el.innerHTML,/Saved to Google Sheets/);vm.runInContext('toast("Added to your basket","cart","Vine tomatoes · Quantity 2")',n.ctx);assert.match(n.get("#toast").innerHTML,/Vine tomatoes/);assert.match(n.get("#toast").innerHTML,/href="\/cart"/);});
