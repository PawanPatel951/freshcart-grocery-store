// Set Script Properties: BRIDGE_SECRET, ADMIN_EMAIL, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET.
const BACKEND_VERSION=3;
// Run setupStore once from the script editor attached to your Google Sheet.
const HEADERS={
 Products:["id","name","category","unit","price","mrp","stock","image","active","description"],
 Coupons:["code","percent","min","max","active"],
 Slots:["id","label","capacity","active"],
 Orders:["id","created","customerName","phone","date","slot","total","payment","status","razorpayOrderId","razorpayPaymentId","requestId","data","email","address","pincode","subtotal","discount","shipping","customerEmailStatus","adminEmailStatus"]
};
function ensureColumns(sh,headers){
 const need=headers.length-sh.getMaxColumns();if(need>0)sh.insertColumnsAfter(sh.getMaxColumns(),need);
 const existing=sh.getRange(1,1,1,headers.length).getValues()[0];
 for(let i=0;i<headers.length;i++)if(existing[i]!==""&&String(existing[i])!==headers[i])throw Error("Unexpected header in "+sh.getName()+" column "+(i+1)+". Back up your Sheet and restore the original header.");
 sh.getRange(1,1,1,headers.length).setValues([headers]).setBackground("#235b38").setFontColor("#ffffff").setFontWeight("bold");
 sh.setFrozenRows(1);
}
function setupStore(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)throw Error("Open Apps Script from a Google Sheet.");
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error("Store is busy. Try again.");
 try{
 PropertiesService.getScriptProperties().setProperty("SHEET_ID",ss.getId());
 Object.keys(HEADERS).forEach(name=>{
 let sh=ss.getSheetByName(name);if(!sh)sh=ss.insertSheet(name);
 const isNew=sh.getLastRow()===0;
 ensureColumns(sh,HEADERS[name]);
 if(isNew&&name==="Products")writeRecords(sh,HEADERS[name],SEED.products);
 if(isNew&&name==="Coupons")writeRecords(sh,HEADERS[name],SEED.coupons);
 if(isNew&&name==="Slots")writeRecords(sh,HEADERS[name],SEED.slots);
 });
 SpreadsheetApp.flush();PropertiesService.getScriptProperties().setProperty("SCHEMA_VERSION",String(BACKEND_VERSION));Logger.log("FreshCart v3 schema ready. Existing rows preserved.");
 }finally{lock.releaseLock();}
}
function sheet(name){return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("SHEET_ID")).getSheetByName(name);}
function records(name){const sh=sheet(name),h=HEADERS[name],last=sh.getLastRow();if(last<2)return [];return sh.getRange(2,1,last-1,h.length).getValues().filter(r=>String(r[0]).trim()).map(row=>{const o={};h.forEach((k,i)=>o[k]=row[i]);return o});}
function safeCell(v){if(v===undefined||v===null)return "";if(typeof v==="string"&&/^[=+\-@]/.test(v))return "'"+v;return v;}
function writeRecords(sh,h,data){const old=Math.max(0,sh.getLastRow()-1);if(data.length){const need=data.length+1-sh.getMaxRows();if(need>0)sh.insertRowsAfter(sh.getMaxRows(),need);sh.getRange(2,1,data.length,h.length).setValues(data.map(o=>h.map(k=>safeCell(o[k]))));}if(old>data.length)sh.getRange(data.length+2,1,old-data.length,h.length).clearContent();}
function readState(){return {products:records("Products").map(p=>({...p,id:String(p.id),price:Number(p.price),mrp:Number(p.mrp),stock:Number(p.stock),image:Number(p.image),active:p.active===true||String(p.active).toLowerCase()==="true"})),coupons:records("Coupons").map(c=>({...c,code:String(c.code),percent:Number(c.percent),min:Number(c.min),max:Number(c.max),active:c.active===true||String(c.active).toLowerCase()==="true"})),slots:records("Slots").map(s=>({...s,id:String(s.id),capacity:Number(s.capacity),active:s.active===true||String(s.active).toLowerCase()==="true"})),orders:records("Orders").map(o=>JSON.parse(String(o.data))).sort((a,b)=>String(b.created).localeCompare(String(a.created)))};}
function orderRow(o){
 return {id:o.id,created:o.created,customerName:o.customer.name,phone:String(o.customer.phone),date:o.date,slot:o.slot,total:o.total,payment:o.payment,status:o.status,razorpayOrderId:o.razorpayOrderId||"",razorpayPaymentId:o.razorpayPaymentId||"",requestId:o.requestId,data:JSON.stringify(o),email:o.customer.email||"",address:o.customer.address||"",pincode:o.customer.pincode||"",subtotal:o.subtotal,discount:o.discount,shipping:o.shipping,customerEmailStatus:o.notifications?.customer?.status||"",adminEmailStatus:o.notifications?.admin?.status||""};
}
function upsertOrders(orders){
 const sh=sheet("Orders"),h=HEADERS.Orders;if(sh.getMaxColumns()<h.length)throw Error("Run setupStore once to upgrade the Orders sheet.");
 const last=sh.getLastRow(),rows=last>1?sh.getRange(2,1,last-1,h.length).getValues():[],byId={};
 rows.forEach((r,i)=>{if(r[0])byId[String(r[0])]={row:i+2,data:String(r[12]||"")};});
 let next=last+1;
 for(const o of orders){const r=orderRow(o),prior=byId[o.id];if(prior&&prior.data===r.data)continue;
 const n=prior?prior.row:next++;if(n>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),n-sh.getMaxRows());
 sh.getRange(n,1,1,h.length).setValues([h.map(k=>safeCell(r[k]))]);}
}
function saveState(s,parts){parts.forEach(name=>{if(name==="Orders")upsertOrders(s.orders);else writeRecords(sheet(name),HEADERS[name],s[name.toLowerCase()]);});SpreadsheetApp.flush();}
function persistNewOrder(s,o){
 const original=s.products.map(p=>({...p}));
 o.items.forEach(i=>s.products.find(x=>x.id===i.id).stock-=i.qty);
 s.orders.unshift(o);
 try{saveState(s,["Products","Orders"]);const saved=readState().orders.find(x=>x.id===o.id&&x.requestId===o.requestId);if(!saved)throw Error("Order could not be verified in Google Sheets.");}
 catch(err){
  // Never silently report success. If the order did reach Sheets, preserve the
  // stock reservation and let the existing request ID recover it on retry.
  let stored;try{stored=readState().orders.find(x=>x.id===o.id&&x.requestId===o.requestId);}catch(e){throw Error("Order save is uncertain. Do not place a duplicate order; contact the store administrator.");}
  if(stored&&stored.status===o.status)return;
  try{s.products=original;s.orders=s.orders.filter(x=>x.id!==o.id);saveState(s,["Products"]);}catch(e){throw Error("Order save could not be completed. Contact the store administrator before retrying.");}
  throw Error("Order was not saved to Google Sheets. "+String(err.message||"Try again."));
 }
}
function json(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return json({ok:true,message:"FreshCart bridge is online.",version:BACKEND_VERSION});}
function doPost(e){
 let lock;
 try{
 const req=JSON.parse(e.postData.contents),secret=PropertiesService.getScriptProperties().getProperty("BRIDGE_SECRET");
 if(!secret||secret.length<24||req.secret!==secret)throw Error("Unauthorized.");
 lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error("Store is busy; try again.");
 if(PropertiesService.getScriptProperties().getProperty("SCHEMA_VERSION")!==String(BACKEND_VERSION))throw Error("Run setupStore in Apps Script to upgrade the existing Sheet before using FreshCart v3.");
 const data=dispatch(req.action,req.payload||{});
 return json({ok:true,data:data});
 }catch(err){return json({ok:false,error:String(err.message||"Request failed.")});}
 finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
function availability(s){const a={};s.orders.filter(o=>o.status!=="Cancelled").forEach(o=>{const k=o.date+"|"+o.slot;a[k]=(a[k]||0)+1});return a;}
function dates(){const now=new Date();return [1,2,3].map(i=>Utilities.formatDate(new Date(now.getTime()+i*86400000),"Asia/Kolkata","yyyy-MM-dd"));}
function str(x,max){return String(x||"").trim().slice(0,max);}
function customer(c){c=c||{};const n={name:str(c.name,100),phone:str(c.phone,10),address:str(c.address,500),pincode:str(c.pincode,6),email:str(c.email,254).toLowerCase()};if(!validEmail(n.email)||String(c.email||"").length>254||n.name.length<2||!/^\d{10}$/.test(n.phone)||n.address.length<10||!/^\d{6}$/.test(n.pincode)||String(c.phone).length!==10||String(c.pincode).length!==6)throw Error("Invalid delivery details or email address.");return n;}
function quote(s,p){const c=customer(p.customer),cart=p.cart;if(!cart||Array.isArray(cart)||typeof cart!=="object"||!Object.keys(cart).length||Object.keys(cart).length>50)throw Error("Invalid basket.");let subtotal=0;const items=[];Object.keys(cart).forEach(id=>{const qty=cart[id],pr=s.products.find(x=>x.id===id&&x.active);if(!pr||!Number.isInteger(qty)||qty<1||qty>pr.stock||!Number.isFinite(pr.price)||pr.price<=0)throw Error("Stock or price changed. Please review your basket.");items.push({id:pr.id,name:pr.name,unit:pr.unit,qty,price:pr.price,total:Math.round(pr.price*qty*100)/100});subtotal+=pr.price*qty});subtotal=Math.round(subtotal*100)/100;let discount=0;const code=str(p.coupon,24).toUpperCase();if(code){const cp=s.coupons.find(x=>x.code===code&&x.active);if(!cp||subtotal<cp.min||cp.percent<=0||cp.percent>100||cp.max<0)throw Error("Coupon is invalid or minimum order not reached.");discount=Math.min(cp.max,Math.round(subtotal*cp.percent)/100)}const shipping=subtotal>=499?0:39;const slot=s.slots.find(x=>x.id===p.slot&&x.active);if(!slot||!dates().includes(p.date)||(availability(s)[p.date+"|"+slot.id]||0)>=slot.capacity)throw Error("Delivery slot unavailable.");const total=Math.round((subtotal-discount+shipping)*100)/100;if(total<=0)throw Error("Order amount must be positive.");return{items,subtotal,discount,shipping,total,customer:c,date:p.date,slot:slot.id,slotLabel:slot.label,coupon:code};}
function credentials(){const p=PropertiesService.getScriptProperties();const key=p.getProperty("RAZORPAY_KEY_ID"),secret=p.getProperty("RAZORPAY_KEY_SECRET");if(!key||!secret||!key.startsWith("rzp_test_"))throw Error("Razorpay Test Mode is not configured.");return {key,secret};}
function razor(path,method,body){const auth=credentials();const options={method:method||"get",headers:{Authorization:"Basic "+Utilities.base64Encode(auth.key+":"+auth.secret)},muteHttpExceptions:true};if(body){options.contentType="application/json";options.payload=JSON.stringify(body)}const r=UrlFetchApp.fetch("https://api.razorpay.com/v1/"+path,options);if(r.getResponseCode()<200||r.getResponseCode()>=300)throw Error("Razorpay request failed. Check Test Mode credentials and payment status.");return JSON.parse(r.getContentText());}
function publicOrder(o){return {id:o.id,total:o.total,date:o.date,slot:o.slot,status:o.status,payment:o.payment,storage:"google-sheets",emailStatus:o.notifications?.customer?.status||"Not queued"};}
function paymentOrder(o){return {...publicOrder(o),key:credentials().key,orderId:o.razorpayOrderId,amount:Math.round(o.total*100),currency:"INR"};}
function digest(v){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,v,Utilities.Charset.UTF_8).map(b=>("0"+((b+256)%256).toString(16)).slice(-2)).join("");}
function requestHash(p){return digest(JSON.stringify({customer:customer(p.customer),cart:Object.keys(p.cart||{}).sort().map(k=>[k,p.cart[k]]),coupon:p.coupon||"",date:p.date,slot:p.slot}));}
function create(s,p,online){const requestId=str(p.requestId,80);if(!/^[a-zA-Z0-9-]{12,80}$/.test(requestId))throw Error("Invalid checkout request.");
 const hash=requestHash(p);const old=s.orders.find(o=>o.requestId===requestId);if(old){if(old.requestHash!==hash||(online!==(old.payment!=="Cash on delivery")))throw Error("This checkout is linked to other basket details.");if(online){reconcile(s,old);return paymentOrder(old)}return publicOrder(old);}
 const q=quote(s,p),o={...q,id:"FC-"+Utilities.getUuid().slice(0,12).toUpperCase(),requestId,requestHash:hash,created:new Date().toISOString(),status:online?"Payment pending":"Confirmed",payment:online?"Razorpay pending":"Cash on delivery"};
 if(online){const r=razor("orders","post",{amount:Math.round(o.total*100),currency:"INR",receipt:o.id,partial_payment:false});if(!r.id||r.amount!==Math.round(o.total*100)||r.currency!=="INR")throw Error("Payment order amount mismatch.");o.razorpayOrderId=r.id;}
 if(!online)queueEmail(o);persistNewOrder(s,o);return online?paymentOrder(o):publicOrder(o);
}
function markPaid(s,o,pay){if(pay.order_id!==o.razorpayOrderId||pay.amount!==Math.round(o.total*100)||pay.currency!=="INR"||pay.status!=="captured")throw Error("Payment not captured yet. Track this order before retrying.");if(o.status==="Payment pending"){o.payment="Razorpay paid";o.status="Confirmed";o.razorpayPaymentId=pay.id;queueEmail(o);saveState(s,["Orders"])}return publicOrder(o);}
function reconcile(s,o){if(o.status!=="Payment pending")return;const r=razor("orders/"+encodeURIComponent(o.razorpayOrderId)+"/payments","get");const paid=(r.items||[]).find(p=>p.status==="captured"&&p.amount===Math.round(o.total*100)&&p.currency==="INR");if(paid)markPaid(s,o,paid);}
function verify(s,p){const o=s.orders.find(x=>x.id===p.id&&x.customer.phone===p.phone&&x.razorpayOrderId);if(!o)throw Error("Payment order not found.");if(p.razorpay_order_id!==o.razorpayOrderId||!/^pay_[A-Za-z0-9]+$/.test(p.razorpay_payment_id||""))throw Error("Payment details mismatch.");const sig=Utilities.computeHmacSha256Signature(o.razorpayOrderId+"|"+p.razorpay_payment_id,credentials().secret).map(b=>("0"+((b+256)%256).toString(16)).slice(-2)).join("");if(sig!==p.razorpay_signature)throw Error("Payment signature verification failed.");return markPaid(s,o,razor("payments/"+encodeURIComponent(p.razorpay_payment_id),"get"));}
function dispatch(action,p){
 const s=readState();
 if(action==="catalog"){let enabled=false;try{credentials();enabled=true}catch(e){}return {products:s.products.filter(p=>p.active),coupons:s.coupons.filter(c=>c.active),slots:s.slots.filter(x=>x.active),availability:availability(s),deliveryDates:dates(),razorpayEnabled:enabled,backendVersion:BACKEND_VERSION,storage:"google-sheets",emailEnabled:PropertiesService.getScriptProperties().getProperty("EMAIL_QUEUE_READY")==="true"};}
 if(action==="recoverOrder"){const o=s.orders.find(x=>x.requestId===p.requestId&&x.customer.phone===p.phone);if(!o)throw Error("No order with this checkout reference was found in Google Sheets. You can retry the same checkout.");if(o.razorpayOrderId&&o.status==="Payment pending"){reconcile(s,o);return o.status==="Payment pending"?paymentOrder(o):publicOrder(o);}return publicOrder(o);}
 if(action==="order")return create(s,p,false);
 if(action==="createPayment")return create(s,p,true);
 if(action==="verifyPayment")return verify(s,p);
 if(action==="resumePayment"){const o=s.orders.find(x=>x.id===p.id&&x.customer.phone===p.phone&&x.razorpayOrderId);if(!o)throw Error("Payment order not found.");reconcile(s,o);return paymentOrder(o);}
 if(action==="track"){const o=s.orders.find(x=>x.id===p.id&&x.customer.phone===p.phone);if(!o)throw Error("Order not found. Check the order ID and phone.");if(o.status==="Payment pending"){try{reconcile(s,o)}catch(e){}}return {id:o.id,total:o.total,date:o.date,slot:o.slot,slotLabel:o.slotLabel,status:o.status,payment:o.payment,items:o.items,storage:"google-sheets",emailStatus:o.notifications?.customer?.status||"Not queued"};}
 if(action==="adminData")return {...s,backendVersion:BACKEND_VERSION,storage:"google-sheets"};
 if(action==="saveProduct"){const x=p.product||{},pr={id:str(x.id,60)||"p"+Utilities.getUuid().slice(0,12),name:str(x.name,100),category:str(x.category,50),unit:str(x.unit,30),price:Number(x.price),mrp:Number(x.mrp),stock:Number(x.stock),image:Number(x.image),active:x.active===true,description:str(x.description,500)};if(!pr.name||!pr.category||!pr.unit||!Number.isFinite(pr.price)||!Number.isFinite(pr.mrp)||pr.price<=0||pr.mrp<pr.price||!Number.isInteger(pr.stock)||pr.stock<0||!Number.isInteger(pr.image)||pr.image<0||pr.image>15)throw Error("Invalid product.");const idx=s.products.findIndex(x=>x.id===pr.id);if(idx<0)s.products.push(pr);else s.products[idx]=pr;saveState(s,["Products"]);return {saved:true};}
 if(action==="saveCoupon"){const x=p.coupon||{},c={code:str(x.code,24).toUpperCase(),percent:Number(x.percent),min:Number(x.min),max:Number(x.max),active:x.active===true};if(!/^[A-Z0-9_-]{3,24}$/.test(c.code)||![c.percent,c.min,c.max].every(Number.isFinite)||c.percent<=0||c.percent>100||c.min<0||c.max<0)throw Error("Invalid coupon.");const i=s.coupons.findIndex(x=>x.code===c.code);if(i<0)s.coupons.push(c);else s.coupons[i]=c;saveState(s,["Coupons"]);return{saved:true};}
 if(action==="saveSlot"){const x=p.slot||{},slot=s.slots.find(a=>a.id===x.id);if(!slot||!str(x.label,80)||!Number.isInteger(x.capacity)||x.capacity<0)throw Error("Invalid slot.");Object.assign(slot,{label:str(x.label,80),capacity:x.capacity,active:x.active===true});saveState(s,["Slots"]);return{saved:true};}
 if(action==="status"){const o=s.orders.find(x=>x.id===p.id),steps=["Confirmed","Packed","Out for delivery","Delivered"];if(!o||!steps.concat("Cancelled").includes(p.status)||["Cancelled","Delivered","Payment pending"].includes(o.status))throw Error("Invalid status change.");if(p.status==="Cancelled"){if(o.payment!=="Cash on delivery")throw Error("Online payment: use Razorpay reconciliation/refund before cancellation.");o.items.forEach(i=>{const x=s.products.find(pr=>pr.id===i.id);if(x)x.stock+=i.qty;});o.status=p.status;saveState(s,["Products","Orders"]);}else{if(steps.indexOf(p.status)<steps.indexOf(o.status))throw Error("Cannot move order backwards.");o.status=p.status;saveState(s,["Orders"]);}return{saved:true};}
 throw Error("Unknown action.");
}
// Order confirmation e-mails are queued in the saved order before sending.
// Run setupEmailNotifications once as the spreadsheet owner.
function validEmail(value){return /^[^\s,@;<>]+@[^\s,@;<>]+\.[^\s,@;<>]+$/.test(String(value||""))&&String(value).length<=254;}
function adminEmail(){const value=String(PropertiesService.getScriptProperties().getProperty("ADMIN_EMAIL")||"").trim();return validEmail(value)?value:"";}
function setupEmailNotifications(){
 if(!adminEmail())throw Error("Add a valid ADMIN_EMAIL in Script Properties first.");
 const quota=MailApp.getRemainingDailyQuota();
 const triggers=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==="processEmailQueue");
 if(!triggers.length)ScriptApp.newTrigger("processEmailQueue").timeBased().everyMinutes(1).create();
 triggers.slice(1).forEach(t=>ScriptApp.deleteTrigger(t));
 PropertiesService.getScriptProperties().setProperty("EMAIL_QUEUE_READY","true");
 Logger.log("Email queue enabled. Remaining daily recipient quota: "+quota);
}
function checkStoreSetup(){
 const p=PropertiesService.getScriptProperties(),s=readState();
 Logger.log("Backend version: "+BACKEND_VERSION);
 Logger.log("Sheets linked: "+!!p.getProperty("SHEET_ID")+" | Products: "+s.products.length+" | Orders: "+s.orders.length);
 Logger.log("Bridge secret configured: "+(String(p.getProperty("BRIDGE_SECRET")||"").length>=24));
 Logger.log("Admin email configured: "+!!adminEmail()+" | Email queue enabled: "+(p.getProperty("EMAIL_QUEUE_READY")==="true"));
 try{credentials();Logger.log("Razorpay test key pair configured: true");const r=razor("orders?count=1","get");Logger.log("Razorpay API connection: OK ("+Array.isArray(r.items)+")");}catch(e){Logger.log("Razorpay connection: "+(p.getProperty("RAZORPAY_KEY_ID")?"check Test Mode keys and permissions":"test keys missing"));}
}
function queueEmail(o){
 if(!o.notifications)o.notifications={customer:{status:validEmail(o.customer.email)?"Queued":"Not configured",attempts:0},admin:{status:"Queued",attempts:0}};
}
function escapeHtml(x){return String(x==null?"":x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function amountText(n){return "₹"+Number(n||0).toFixed(2);}
function emailMessage(o,kind,to){
 const admin=kind==="admin",title=admin?"New FreshCart order":"Your FreshCart order is confirmed";
 const items=o.items.map(i=>escapeHtml(i.name)+" × "+i.qty+" — "+amountText(i.total));
 const text=title+"\nOrder: "+o.id+"\nCustomer: "+o.customer.name+"\nDelivery: "+o.date+" · "+(o.slotLabel||o.slot)+"\nPayment: "+o.payment+"\n\n"+o.items.map(i=>i.name+" × "+i.qty+" — "+amountText(i.total)).join("\n")+"\nSubtotal: "+amountText(o.subtotal)+"\nDiscount: "+amountText(o.discount)+"\nDelivery: "+amountText(o.shipping)+"\nTotal: "+amountText(o.total)+"\n\nAddress: "+o.customer.address+" — "+o.customer.pincode+(admin?"\nPhone: "+o.customer.phone+"\nEmail: "+(o.customer.email||"—"):"")+"\n\nFreshCart";
 const html='<div style="font:15px Arial,sans-serif;background:#f7f8f1;padding:24px;color:#173d29"><div style="max-width:620px;margin:auto;background:white;border-radius:16px;overflow:hidden"><div style="background:#183d29;color:white;padding:24px"><h2 style="margin:0">FreshCart</h2><p style="color:#d8efaa;margin:6px 0 0">'+escapeHtml(title)+'</p></div><div style="padding:24px"><p>Hello '+escapeHtml(admin?"FreshCart Admin":o.customer.name)+',</p><p>Order <strong>'+escapeHtml(o.id)+'</strong> · '+escapeHtml(o.status)+'</p><p><strong>Delivery:</strong> '+escapeHtml(o.date)+' · '+escapeHtml(o.slotLabel||o.slot)+'<br><strong>Payment:</strong> '+escapeHtml(o.payment)+'</p><div style="border-top:1px solid #ddd;border-bottom:1px solid #ddd;padding:12px 0">'+items.map(i=>'<p style="margin:8px 0">'+i+'</p>').join("")+'</div><p>Subtotal: '+amountText(o.subtotal)+'<br>Discount: '+amountText(o.discount)+'<br>Delivery: '+amountText(o.shipping)+'</p><h2>Total: '+amountText(o.total)+'</h2><p><strong>Delivery address</strong><br>'+escapeHtml(o.customer.address)+' — '+escapeHtml(o.customer.pincode)+'</p>'+(admin?'<p><strong>Customer:</strong> '+escapeHtml(o.customer.name)+'<br>'+escapeHtml(o.customer.phone)+'<br>'+escapeHtml(o.customer.email||"—")+'</p>':'<p>Thank you for shopping with FreshCart. Keep your order ID for tracking.</p>')+'</div></div></div>';
 return {to,subject:title+" · "+o.id,body:text,htmlBody:html,name:"FreshCart"};
}
function processEmailQueue(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(2000))return;
 try{
 const s=readState(),now=Date.now();let processed=0;
 for(const o of s.orders){
  if(processed>=6)break;
  if(!o.notifications||!["Confirmed","Packed","Out for delivery","Delivered"].includes(o.status))continue;
  for(const kind of ["customer","admin"]){
   if(processed>=6)break;
   const n=o.notifications[kind];if(!n)continue;
   if(n.status==="Sending"){if(now-Number(n.attemptedAt||0)>600000){n.status="Needs review";saveState(s,["Orders"]);}continue;}
   if(!["Queued","Failed"].includes(n.status)||Number(n.attempts||0)>=3||(n.nextAttemptAt||0)>now)continue;
   const to=kind==="customer"?o.customer.email:adminEmail();
   // A missing admin recipient leaves the job queued until the owner configures it.
   if(!validEmail(to)||MailApp.getRemainingDailyQuota()<1)continue;
   n.status="Sending";n.attemptedAt=Date.now();n.attempts=Number(n.attempts||0)+1;
   saveState(s,["Orders"]);processed++;
   try{MailApp.sendEmail(emailMessage(o,kind,to));}
   catch(err){n.status="Failed";n.nextAttemptAt=Date.now()+5*60000;saveState(s,["Orders"]);continue;}
   n.status="Sent";n.sentAt=new Date().toISOString();saveState(s,["Orders"]);
  }
 }
 }finally{lock.releaseLock();}
}

const SEED = {
  "categories": [
    "Vegetables",
    "Fruits",
    "Dairy & Eggs",
    "Bakery",
    "Pantry"
  ],
  "products": [
    {
      "id": "p01",
      "name": "Vine tomatoes",
      "category": "Vegetables",
      "unit": "500 g",
      "price": 45,
      "mrp": 59,
      "stock": 35,
      "image": 0,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p02",
      "name": "Fresh broccoli",
      "category": "Vegetables",
      "unit": "1 pc",
      "price": 69,
      "mrp": 89,
      "stock": 24,
      "image": 1,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p03",
      "name": "Crunchy carrots",
      "category": "Vegetables",
      "unit": "500 g",
      "price": 39,
      "mrp": 49,
      "stock": 40,
      "image": 2,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p04",
      "name": "Royal Gala apples",
      "category": "Fruits",
      "unit": "1 kg",
      "price": 169,
      "mrp": 199,
      "stock": 18,
      "image": 3,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p05",
      "name": "Fresh bananas",
      "category": "Fruits",
      "unit": "6 pcs",
      "price": 49,
      "mrp": 65,
      "stock": 42,
      "image": 4,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p06",
      "name": "Juicy oranges",
      "category": "Fruits",
      "unit": "1 kg",
      "price": 99,
      "mrp": 129,
      "stock": 30,
      "image": 5,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p07",
      "name": "Creamy avocado",
      "category": "Fruits",
      "unit": "2 pcs",
      "price": 149,
      "mrp": 179,
      "stock": 15,
      "image": 6,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p08",
      "name": "Baby spinach",
      "category": "Vegetables",
      "unit": "250 g",
      "price": 35,
      "mrp": 45,
      "stock": 30,
      "image": 7,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p09",
      "name": "Fresh cow milk",
      "category": "Dairy & Eggs",
      "unit": "1 L",
      "price": 68,
      "mrp": 75,
      "stock": 28,
      "image": 8,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p10",
      "name": "Natural yogurt",
      "category": "Dairy & Eggs",
      "unit": "400 g",
      "price": 65,
      "mrp": 79,
      "stock": 20,
      "image": 9,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p11",
      "name": "Farm fresh eggs",
      "category": "Dairy & Eggs",
      "unit": "6 pcs",
      "price": 69,
      "mrp": 89,
      "stock": 34,
      "image": 10,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p12",
      "name": "Whole wheat bread",
      "category": "Bakery",
      "unit": "400 g",
      "price": 55,
      "mrp": 65,
      "stock": 22,
      "image": 11,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p13",
      "name": "Basmati rice",
      "category": "Pantry",
      "unit": "1 kg",
      "price": 139,
      "mrp": 169,
      "stock": 32,
      "image": 12,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p14",
      "name": "Rolled oats",
      "category": "Pantry",
      "unit": "500 g",
      "price": 119,
      "mrp": 149,
      "stock": 20,
      "image": 13,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p15",
      "name": "Premium almonds",
      "category": "Pantry",
      "unit": "250 g",
      "price": 249,
      "mrp": 299,
      "stock": 16,
      "image": 14,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    },
    {
      "id": "p16",
      "name": "Sunflower oil",
      "category": "Pantry",
      "unit": "1 L",
      "price": 145,
      "mrp": 169,
      "stock": 25,
      "image": 15,
      "active": true,
      "description": "Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."
    }
  ],
  "coupons": [
    {
      "code": "FRESH10",
      "percent": 10,
      "min": 299,
      "max": 100,
      "active": true
    },
    {
      "code": "WELCOME15",
      "percent": 15,
      "min": 499,
      "max": 150,
      "active": true
    }
  ],
  "slots": [
    {
      "id": "morning",
      "label": "09:00 AM – 12:00 PM",
      "capacity": 8,
      "active": true
    },
    {
      "id": "afternoon",
      "label": "12:00 PM – 03:00 PM",
      "capacity": 8,
      "active": true
    },
    {
      "id": "evening",
      "label": "04:00 PM – 07:00 PM",
      "capacity": 8,
      "active": true
    }
  ]
};
