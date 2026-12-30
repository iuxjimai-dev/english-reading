#!/bin/bash
# 每次更新遊戲後、上傳前執行：./stamp.sh 5 （數字比上次大就好）
# 會把版本號加到所有程式的網址上，玩家的瀏覽器才不會繼續用暫存的舊版。
set -e; cd "$(dirname "$0")"; [[ "$1" =~ ^[0-9]+$ ]] || { echo '請給版本數字，例如 ./stamp.sh 5'; exit 1; }
sed -i -E "s#(import\('\./main\.js)(\?v=[0-9]+)?'#\1?v=$1'#" js/boot.js
sed -i -E "s#(from '\./[a-z]+\.js)(\?v=[0-9]+)?'#\1?v=$1'#" js/*.js
sed -i -E "s#(js/boot\.js|css/style\.css)(\?v=[0-9]+)?\"#\1?v=$1\"#; s#data-version=\"[0-9]+\"#data-version=\"$1\"#" index.html
echo "{\"version\": $1}" > version.json
