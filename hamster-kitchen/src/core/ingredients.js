// 食材與調味料資料庫。要新增食材：在這裡加一筆，再到 world/foodmodels.js 加造型。
// kind   solid 固體｜egg 蛋｜liquid 液體｜powder 粉｜rice 飯｜noodle 麵｜sheet 片狀（吐司、餅皮、海苔）｜scoop 挖的
// store  fridge 冰箱｜freezer 冷凍｜pantry 儲藏櫃
// wash   需要洗　cut 可以切　raw 一定要煮熟才能吃
// shape  切開時的樣子：lathe 圓的｜block 方的｜leaf 葉菜
// skin/flesh/cooked  外皮、切面、煮熟後的顏色　rate 熟的速度（1＝中火約 14 秒）
// fl     味道：sw 甜 sa 鹹 so 酸 um 鮮 ri 濃郁 fr 清爽 sp 辣 bi 苦
// grp    sweet 甜點類｜savory 鹹食類｜both 都可以（自由料理判斷搭不搭）
const I = (zh, en, kind, store, o) => ({ zh, en, kind, store, unit: '個', rate: 1, fl: {}, grp: 'both', lv: 1, max: 6, ...o });

export const ING = {
  // ── 冰箱 ──
  egg: I('雞蛋', 'Egg', 'egg', 'fridge', { unit: '顆', raw: 1, rate: 1.25, skin: '#f3d9bd', flesh: '#fff6e6', cooked: '#fffaf0', fl: { um: 1, ri: 1 } }),
  milk: I('牛奶', 'Milk', 'liquid', 'fridge', { unit: '杯', col: '#fffdf5', fl: { ri: 1.2, sw: 0.4 } }),
  butter: I('奶油', 'Butter', 'solid', 'fridge', { unit: '塊', shape: 'block', fat: 1, skin: '#ffe08a', flesh: '#ffe9a8', cooked: '#ffd766', fl: { ri: 2 } }),
  cream: I('鮮奶油', 'Cream', 'liquid', 'fridge', { unit: '杯', col: '#fffaf0', lv: 2, fl: { ri: 2, sw: 0.6 } }),
  cheese: I('起司', 'Cheese', 'solid', 'fridge', { unit: '塊', cut: 1, shape: 'block', skin: '#ffc94d', flesh: '#ffd970', cooked: '#ffb52e', melt: 1, rate: 1.4, fl: { ri: 1.5, sa: 0.8, um: 1 } }),
  tofu: I('豆腐', 'Tofu', 'solid', 'fridge', { unit: '塊', cut: 1, shape: 'block', skin: '#fffaf0', flesh: '#fffcf5', cooked: '#f6e2b8', rate: 1, grp: 'savory', fl: { um: 0.6, fr: 0.4 } }),
  chicken: I('雞腿排', 'Chicken', 'solid', 'fridge', { unit: '塊', raw: 1, cut: 1, meat: 1, shape: 'block', skin: '#f6bfa6', flesh: '#f9cdb8', cooked: '#f3dcb8', rate: 0.8, grp: 'savory', lv: 2, fl: { um: 1.5, ri: 0.6 } }),
  beef: I('牛絞肉', 'Ground Beef', 'solid', 'fridge', { unit: '份', raw: 1, meat: 1, ground: 1, skin: '#d9726b', flesh: '#d9726b', cooked: '#8d5b43', rate: 0.95, grp: 'savory', lv: 3, fl: { um: 1.8, ri: 1 } }),
  pork: I('豬絞肉', 'Ground Pork', 'solid', 'fridge', { unit: '份', raw: 1, meat: 1, ground: 1, skin: '#f0a7a0', flesh: '#f0a7a0', cooked: '#d9b18f', rate: 0.95, grp: 'savory', lv: 3, fl: { um: 1.6, ri: 0.9 } }),
  ham: I('火腿', 'Ham', 'solid', 'fridge', { unit: '片', cut: 1, shape: 'block', skin: '#f3a0a3', flesh: '#f8b8b7', cooked: '#e58e85', rate: 1.2, grp: 'savory', fl: { sa: 1, um: 1 } }),
  salmon: I('鮭魚', 'Salmon', 'solid', 'fridge', { unit: '片', raw: 1, cut: 1, meat: 1, shape: 'block', skin: '#ff9468', flesh: '#ffa27a', cooked: '#ffc09a', rate: 0.9, grp: 'savory', lv: 2, fl: { um: 1.8, ri: 0.8 } }),
  shrimp: I('蝦仁', 'Shrimp', 'solid', 'fridge', { unit: '隻', raw: 1, wash: 1, meat: 1, skin: '#c9c6cf', flesh: '#d9d4da', cooked: '#ff9d7a', rate: 1.4, grp: 'savory', lv: 2, fl: { um: 1.6, fr: 0.4 } }),
  tomato: I('番茄', 'Tomato', 'solid', 'fridge', { unit: '顆', wash: 1, cut: 1, shape: 'lathe', skin: '#ee4b3c', flesh: '#ff7a5e', cooked: '#e2512f', rate: 1.3, fl: { so: 0.8, sw: 0.4, fr: 1, um: 0.6 } }),
  lettuce: I('萵苣', 'Lettuce', 'solid', 'fridge', { unit: '葉', wash: 1, cut: 1, shape: 'leaf', skin: '#9ed46a', flesh: '#d5efb0', cooked: '#7fae4c', rate: 2, grp: 'savory', fl: { fr: 1.2 } }),
  cabbage: I('高麗菜', 'Cabbage', 'solid', 'fridge', { unit: '塊', wash: 1, cut: 1, shape: 'lathe', skin: '#b9dc94', flesh: '#eef7d4', cooked: '#dbe8ab', rate: 1.1, grp: 'savory', lv: 2, fl: { fr: 0.8, sw: 0.4 } }),
  bokchoy: I('青江菜', 'Bok Choy', 'solid', 'fridge', { unit: '把', wash: 1, cut: 1, shape: 'leaf', skin: '#4fa04a', flesh: '#dff0c4', cooked: '#3f8f3a', rate: 1.8, grp: 'savory', fl: { fr: 1, bi: 0.2 } }),
  cucumber: I('小黃瓜', 'Cucumber', 'solid', 'fridge', { unit: '條', wash: 1, cut: 1, shape: 'lathe', skin: '#4c9c4b', flesh: '#dcf2bd', cooked: '#a9cf83', rate: 1.2, grp: 'savory', fl: { fr: 1.4 } }),
  scallion: I('青蔥', 'Scallion', 'solid', 'fridge', { unit: '根', wash: 1, cut: 1, shape: 'lathe', skin: '#5fb455', flesh: '#cdeeb0', cooked: '#6aa84f', rate: 2, grp: 'savory', fl: { fr: 0.6, sp: 0.3 } }),
  mushroom: I('香菇', 'Mushroom', 'solid', 'fridge', { unit: '朵', wash: 1, cut: 1, shape: 'lathe', skin: '#9c6b48', flesh: '#f4e4cb', cooked: '#a87a52', rate: 1.3, grp: 'savory', fl: { um: 1.4 } }),
  strawberry: I('草莓', 'Strawberry', 'solid', 'fridge', { unit: '顆', wash: 1, cut: 1, shape: 'lathe', fruit: 1, skin: '#f0425a', flesh: '#ffb3b8', cooked: '#d13a55', rate: 1.6, grp: 'sweet', fl: { sw: 1.4, so: 0.6, fr: 1 } }),
  blueberry: I('藍莓', 'Blueberry', 'solid', 'fridge', { unit: '把', wash: 1, fruit: 1, skin: '#5a63b8', flesh: '#8d7fd0', cooked: '#4d3f8f', rate: 1.6, grp: 'sweet', fl: { sw: 1, so: 0.7, fr: 1 } }),
  lemon: I('檸檬', 'Lemon', 'solid', 'fridge', { unit: '顆', wash: 1, cut: 1, shape: 'lathe', fruit: 1, skin: '#ffdf3f', flesh: '#fff3a0', cooked: '#e8c63a', fl: { so: 2.4, fr: 1.2 } }),
  // ── 冷凍庫 ──
  icecream: I('香草冰淇淋', 'Ice Cream', 'scoop', 'freezer', { unit: '球', col: '#fff3d6', skin: '#fff3d6', flesh: '#fff3d6', cooked: '#ffe9b8', grp: 'sweet', lv: 2, fl: { sw: 2, ri: 1.4 } }),
  ice: I('冰塊', 'Ice', 'solid', 'freezer', { unit: '杯', skin: '#dff3ff', flesh: '#eefaff', cooked: '#dff3ff', fl: { fr: 0.8 } }),
  corn: I('玉米粒', 'Corn', 'solid', 'freezer', { unit: '碗', grain: 1, skin: '#ffd23f', flesh: '#ffe07a', cooked: '#ffc72e', rate: 1.4, fl: { sw: 0.9, fr: 0.4 } }),
  // ── 儲藏櫃 ──
  rice: I('白飯', 'Rice', 'rice', 'pantry', { unit: '碗', skin: '#fffdf6', flesh: '#fffdf6', cooked: '#fff3d2', rate: 0.7, max: 4, fl: { sw: 0.2 } }),
  pasta: I('義大利麵', 'Spaghetti', 'noodle', 'pantry', { unit: '把', raw: 1, skin: '#f3d27a', flesh: '#f3d27a', cooked: '#ffe9a9', rate: 0.75, max: 3, grp: 'savory', lv: 2, fl: {} }),
  macaroni: I('通心麵', 'Macaroni', 'noodle', 'pantry', { unit: '碗', raw: 1, short: 1, skin: '#f5cf74', flesh: '#f5cf74', cooked: '#ffe8a6', rate: 0.75, max: 3, grp: 'savory', lv: 4, fl: {} }),
  bread: I('吐司', 'Bread', 'sheet', 'pantry', { unit: '片', skin: '#d99c57', flesh: '#fff0d2', cooked: '#f7d28f', rate: 1.1, fl: { sw: 0.3 } }),
  bun: I('漢堡包', 'Burger Bun', 'sheet', 'pantry', { unit: '個', skin: '#e2a052', flesh: '#fff0d2', cooked: '#e8b878', max: 2, lv: 3, fl: { sw: 0.3 } }),
  tortilla: I('蛋餅皮', 'Crepe Skin', 'sheet', 'pantry', { unit: '張', raw: 1, skin: '#fdf1d6', flesh: '#fdf1d6', cooked: '#f6dca0', rate: 1.2, max: 2, grp: 'savory', lv: 1, fl: {} }),
  wrapper: I('水餃皮', 'Dumpling Wrapper', 'sheet', 'pantry', { unit: '疊', raw: 1, skin: '#fff9ea', flesh: '#fff9ea', cooked: '#fdf3dc', max: 1, grp: 'savory', lv: 3, fl: {} }),
  nori: I('海苔', 'Nori', 'sheet', 'pantry', { unit: '片', skin: '#23402f', flesh: '#23402f', cooked: '#1d3326', max: 3, grp: 'savory', fl: { um: 1, sa: 0.4 } }),
  wakame: I('海帶芽', 'Wakame', 'solid', 'pantry', { unit: '把', skin: '#2f5a3c', flesh: '#2f5a3c', cooked: '#3f8f55', rate: 2, grp: 'savory', lv: 2, fl: { um: 1.2, sa: 0.3 } }),
  flour: I('麵粉', 'Flour', 'powder', 'pantry', { unit: '杯', raw: 1, col: '#fffaf0', max: 4, fl: {} }),
  yeast: I('酵母粉', 'Yeast', 'powder', 'pantry', { unit: '匙', col: '#e7cfa0', max: 2, lv: 4, fl: {} }),
  cocoa: I('可可粉', 'Cocoa', 'powder', 'pantry', { unit: '匙', col: '#7a4a32', grp: 'sweet', lv: 3, fl: { bi: 0.8, ri: 0.6 } }),
  chocolate: I('巧克力', 'Chocolate', 'solid', 'pantry', { unit: '塊', cut: 1, shape: 'block', skin: '#6b3f2a', flesh: '#7d4b33', cooked: '#5d3422', melt: 1, rate: 2, grp: 'sweet', lv: 2, fl: { sw: 1.6, bi: 0.4, ri: 1 } }),
  marshmallow: I('棉花糖', 'Marshmallow', 'solid', 'pantry', { unit: '顆', skin: '#fff4f6', flesh: '#fffafa', cooked: '#fff0dc', melt: 1, rate: 1.8, grp: 'sweet', lv: 2, fl: { sw: 2 } }),
  potato: I('馬鈴薯', 'Potato', 'solid', 'pantry', { unit: '顆', wash: 1, cut: 1, raw: 1, shape: 'lathe', skin: '#c99a62', flesh: '#ffeeb8', cooked: '#ffe08f', rate: 0.75, grp: 'savory', fl: { ri: 0.3 } }),
  onion: I('洋蔥', 'Onion', 'solid', 'pantry', { unit: '顆', cut: 1, shape: 'lathe', skin: '#d99a5c', flesh: '#fffaf0', cooked: '#f2dc9f', rate: 1.2, grp: 'savory', fl: { sw: 0.6, um: 0.6 } }),
  carrot: I('紅蘿蔔', 'Carrot', 'solid', 'pantry', { unit: '根', wash: 1, cut: 1, shape: 'lathe', skin: '#ff8a34', flesh: '#ffa65a', cooked: '#ff7d26', rate: 0.8, fl: { sw: 0.6, fr: 0.5 } }),
  pumpkin: I('南瓜', 'Pumpkin', 'solid', 'pantry', { unit: '塊', wash: 1, cut: 1, raw: 1, shape: 'lathe', skin: '#f08a2c', flesh: '#ffb347', cooked: '#ff9f2e', rate: 0.8, lv: 4, fl: { sw: 1, ri: 0.4 } }),
  garlic: I('大蒜', 'Garlic', 'solid', 'pantry', { unit: '瓣', cut: 1, shape: 'lathe', skin: '#fff3e2', flesh: '#fffaf0', cooked: '#f3cf86', rate: 2, grp: 'savory', fl: { um: 0.8, sp: 0.4 } }),
  apple: I('蘋果', 'Apple', 'solid', 'pantry', { unit: '顆', wash: 1, cut: 1, shape: 'lathe', fruit: 1, skin: '#e4483e', flesh: '#fff5d6', cooked: '#e9b769', rate: 1, grp: 'sweet', lv: 3, fl: { sw: 1.2, so: 0.4, fr: 0.8 } }),
  banana: I('香蕉', 'Banana', 'solid', 'pantry', { unit: '根', cut: 1, shape: 'lathe', fruit: 1, skin: '#ffdd4a', flesh: '#fff3c4', cooked: '#edc27a', rate: 1.4, grp: 'sweet', fl: { sw: 1.5, ri: 0.4 } }),
  seeds: I('葵花籽', 'Sunflower Seeds', 'solid', 'pantry', { unit: '把', grain: 1, skin: '#8a7a66', flesh: '#e9d7b0', cooked: '#d9a55b', rate: 1.6, fl: { ri: 0.8, um: 0.3 } }),
  tea: I('紅茶葉', 'Tea Leaves', 'solid', 'pantry', { unit: '匙', skin: '#5a3420', flesh: '#5a3420', cooked: '#7a4524', rate: 2, max: 2, lv: 4, fl: { bi: 0.6, fr: 0.5 } }),
  pearls: I('珍珠粉圓', 'Tapioca Pearls', 'solid', 'pantry', { unit: '碗', raw: 1, grain: 1, skin: '#4a2e22', flesh: '#4a2e22', cooked: '#2a1712', rate: 0.8, max: 2, grp: 'sweet', lv: 4, fl: { sw: 0.4 } }),
  curry: I('咖哩塊', 'Curry Roux', 'solid', 'pantry', { unit: '塊', melt: 1, skin: '#a8611f', flesh: '#a8611f', cooked: '#a8611f', rate: 2, max: 3, grp: 'savory', lv: 3, fl: { sp: 0.8, um: 1.2, sa: 1 } }),
  water: I('水', 'Water', 'liquid', 'tap', { unit: '杯', col: '#cfeaf5', fl: {} }),
};

// 調味料：每搖一下（或擠一下）加 1 份
const S = (zh, en, type, col, fl, o = {}) => ({ zh, en, type, col, fl, ...o });
export const SEA = {
  salt: S('鹽', 'Salt', 'shake', '#ffffff', { sa: 1 }),
  sugar: S('糖', 'Sugar', 'shake', '#fff7ea', { sw: 1 }),
  pepper: S('黑胡椒', 'Pepper', 'shake', '#4a4038', { sp: 0.6 }),
  soy: S('醬油', 'Soy Sauce', 'pour', '#4a2415', { sa: 0.9, um: 0.8 }),
  ketchup: S('番茄醬', 'Ketchup', 'squeeze', '#d8301f', { sw: 0.5, so: 0.5, um: 0.4 }),
  mayo: S('美乃滋', 'Mayonnaise', 'squeeze', '#fff4cf', { ri: 0.9, so: 0.2, sw: 0.2 }),
  honey: S('蜂蜜', 'Honey', 'squeeze', '#f2a51e', { sw: 1.2 }),
  oil: S('橄欖油', 'Olive Oil', 'pour', '#e8d36a', { ri: 0.4 }, { fat: 1 }),
  sesame: S('香油', 'Sesame Oil', 'pour', '#c98a35', { um: 0.5, ri: 0.4 }),
  miso: S('味噌', 'Miso', 'squeeze', '#c9924c', { sa: 0.9, um: 1 }),
  lemonj: S('檸檬汁', 'Lemon Juice', 'pour', '#fff29a', { so: 1, fr: 0.4 }),
  herb: S('香草', 'Herbs', 'shake', '#5f9a4a', { fr: 0.5 }),
  cinnamon: S('肉桂粉', 'Cinnamon', 'shake', '#a4602f', { sw: 0.3, sp: 0.2 }),
  caramel: S('焦糖醬', 'Caramel', 'squeeze', '#b0641c', { sw: 1.1, bi: 0.1 }),
  chili: S('辣椒粉', 'Chili', 'shake', '#d8371f', { sp: 1.2 }),
};

export const TASTE_ZH = { sw: '甜', sa: '鹹', so: '酸', um: '鮮', ri: '濃郁', fr: '清爽', sp: '辣', bi: '苦' };
export const nameOf = (id) => (ING[id] || SEA[id])?.zh || id;
export const CUT_ZH = { whole: '', half: '切塊', slice: '切片', dice: '切丁' };
