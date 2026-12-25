#!/usr/bin/env node
// 下載老師公開試算表的幾個分頁（只讀）到 tests/.realdata/，給需要真實資料的測試用。
// 這些內容不放進儲存庫（.gitignore 已排除）。不會寫入或修改試算表。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const CONFIG = vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8') + ';CONFIG');
const DIR = path.join(__dirname, '.realdata');
const TABS = ['七上', '七上單字', '七上附錄', '八上', '八上單字', '八上附錄', '文法題庫', '文法教學'];
(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  for (const t of TABS) {
    const url = 'https://docs.google.com/spreadsheets/d/' + CONFIG.SHEET_ID + '/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent(t);
    const res = await fetch(url, { redirect: 'manual' });
    if (res.status !== 200) { console.log('✘ ' + t + '：HTTP ' + res.status); process.exitCode = 1; continue; }
    const text = await res.text();
    fs.writeFileSync(path.join(DIR, t + '.csv'), text);
    console.log('✔ ' + t + '：' + text.split('\n').length + ' 列');
  }
})();
