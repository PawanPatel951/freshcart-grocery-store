window.FRESH_SEED = {
 categories: ["Vegetables","Fruits","Dairy & Eggs","Bakery","Pantry"],
 products: [
 ["p01","Vine tomatoes","Vegetables","500 g",45,59,35,0],["p02","Fresh broccoli","Vegetables","1 pc",69,89,24,1],["p03","Crunchy carrots","Vegetables","500 g",39,49,40,2],["p04","Royal Gala apples","Fruits","1 kg",169,199,18,3],
 ["p05","Fresh bananas","Fruits","6 pcs",49,65,42,4],["p06","Juicy oranges","Fruits","1 kg",99,129,30,5],["p07","Creamy avocado","Fruits","2 pcs",149,179,15,6],["p08","Baby spinach","Vegetables","250 g",35,45,30,7],
 ["p09","Fresh cow milk","Dairy & Eggs","1 L",68,75,28,8],["p10","Natural yogurt","Dairy & Eggs","400 g",65,79,20,9],["p11","Farm fresh eggs","Dairy & Eggs","6 pcs",69,89,34,10],["p12","Whole wheat bread","Bakery","400 g",55,65,22,11],
 ["p13","Basmati rice","Pantry","1 kg",139,169,32,12],["p14","Rolled oats","Pantry","500 g",119,149,20,13],["p15","Premium almonds","Pantry","250 g",249,299,16,14],["p16","Sunflower oil","Pantry","1 L",145,169,25,15]
 ].map(([id,name,category,unit,price,mrp,stock,image])=>({id,name,category,unit,price,mrp,stock,image,active:true,description:"Carefully selected for freshness and quality. A wholesome everyday essential, packed with care."})),
 coupons:[{code:"FRESH10",percent:10,min:299,max:100,active:true},{code:"WELCOME15",percent:15,min:499,max:150,active:true}],
 slots:[{id:"morning",label:"09:00 AM – 12:00 PM",capacity:8,active:true},{id:"afternoon",label:"12:00 PM – 03:00 PM",capacity:8,active:true},{id:"evening",label:"04:00 PM – 07:00 PM",capacity:8,active:true}]
};
