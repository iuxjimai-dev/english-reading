// 目前的正式版 → 這次的新版 → 退回：既有紀錄的相容性（程式在 compat-learners.js 的 D 段，分成一組可以同時跑）
process.env.COMPAT_PART = 'D';
require('./compat-learners.js');
