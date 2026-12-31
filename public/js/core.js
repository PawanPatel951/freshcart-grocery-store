(function(root){
function calculate(products,cart,coupon,config){
 let subtotal=0; const items=[];
 for(const [id,qty] of Object.entries(cart||{})){
 const p=products.find(x=>x.id===id&&x.active);
 if(!p||!Number.isInteger(qty)||qty<1||qty>p.stock)throw new Error("One or more products are unavailable in the requested quantity.");
 items.push({id:p.id,name:p.name,unit:p.unit,qty,price:p.price,total:p.price*qty});
 subtotal+=p.price*qty;
 }
 let discount=0;
 if(coupon){if(!coupon.active||subtotal<coupon.min)throw new Error("Coupon requires a minimum order of ₹"+coupon.min+".");discount=Math.min(coupon.max,Math.round(subtotal*coupon.percent)/100);}
 const shipping=subtotal>=config.freeShipping||!subtotal?0:config.shipping;
 return {items,subtotal,discount,shipping,total:Math.round((subtotal-discount+shipping)*100)/100};
}
function dates(){const d=new Date();return [1,2,3].map(i=>{const x=new Date(d);x.setDate(d.getDate()+i);return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(x);});}
function validateCustomer(c){if(!c||!/^[^\s,@;<>]+@[^\s,@;<>]+\.[^\s,@;<>]+$/.test(String(c.email||"").trim())||String(c.email||"").length>254||String(c.name||"").trim().length<2||!/^\d{10}$/.test(String(c.phone||""))||String(c.address||"").trim().length<10||!/^\d{6}$/.test(String(c.pincode||"")))throw new Error("Enter a valid name, email, 10-digit phone, full address and 6-digit PIN code.");}
const api={calculate,dates,validateCustomer};if(typeof module!=="undefined")module.exports=api;else root.StoreCore=api;
})(typeof window!=="undefined"?window:globalThis);
