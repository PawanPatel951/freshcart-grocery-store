const test=require('node:test'),assert=require('node:assert/strict'),{calculate,dates,validateCustomer}=require('../public/js/core.js');
const products=[{id:'a',active:true,price:100,stock:4,name:'A',unit:'1 pc'}];
const cfg={shipping:39,freeShipping:499};
test('server-independent demo cart totals',()=>{assert.equal(calculate(products,{a:3},{active:true,min:299,percent:10,max:20},cfg).total,319);});
test('rejects oversold quantities',()=>assert.throws(()=>calculate(products,{a:5},null,cfg),/unavailable/));
test('validates coupon minimum',()=>assert.throws(()=>calculate(products,{a:1},{active:true,min:299,percent:10,max:100},cfg),/minimum/));
test('delivery dates use ISO format',()=>dates().forEach(d=>assert.match(d,/^\d{4}-\d{2}-\d{2}$/)));
test('validates delivery details',()=>assert.throws(()=>validateCustomer({name:'P',phone:'123',pincode:'123',address:'x'})));
