#!/usr/bin/env python3
# 產生測試站（Cloudflare Pages）用的 preview 分支。這個檔案只放在 preview 分支，不會進 main。
#
# 用法（在 english-reading 儲存庫裡，工作目錄要是乾淨的）：
#   python3 _preview/build.py <測試分支> "<階段文字>"
#   例：python3 _preview/build.py claude/stage0-1-maintenance "階段 1"
# 第一次（preview 分支還不存在）時，先把 _preview 資料夾放在任何地方，用 --tools 指定：
#   python3 /路徑/_preview/build.py claude/stage0-1-maintenance "階段 1" --tools /路徑/_preview
#
# 做的事：
#   1. preview 分支重設成「測試分支的最新版本」（每次都重新產生，不會累積衝突）
#   2. 加上測試站專用的東西（全部只在 preview 分支）：
#      _headers（X-Robots-Tag: noindex）、404.html、_preview/（本工具、標籤程式、版本資訊）
#      每個網頁（805 虛擬教室除外）加上 <meta name="robots" content="noindex"> 和左下角「測試站 PREVIEW」標籤
#   3. 做成一個 commit「測試站：階段 N（測試分支 commit）」，之後再 git push -f origin preview
import json, os, shutil, subprocess, sys, tempfile, datetime

def git(*a, capture=True):
    r = subprocess.run(['git'] + list(a), capture_output=capture, text=True)
    if r.returncode != 0:
        sys.exit('git ' + ' '.join(a) + ' 失敗：\n' + (r.stderr or ''))
    return (r.stdout or '').strip()

args = sys.argv[1:]
tools = None
if '--tools' in args:
    i = args.index('--tools'); tools = args[i + 1]; del args[i:i + 2]
if len(args) != 2:
    sys.exit(__doc__ if __doc__ else '用法：python3 _preview/build.py <測試分支> "<階段文字>"')
src, stage = args
tools = os.path.abspath(tools or os.path.join(os.path.dirname(os.path.abspath(__file__))))
if git('status', '--porcelain'):
    sys.exit('工作目錄有沒提交的變更，請先處理')

# 先把工具複製出來（等一下切換分支時 _preview 會不見）
tmp = tempfile.mkdtemp()
shutil.copytree(tools, os.path.join(tmp, '_preview'), ignore=shutil.ignore_patterns('badge.js', 'version.json', '__pycache__'))

git('fetch', 'origin', src)
full = git('rev-parse', 'origin/' + src)
sha = full[:7]
git('checkout', '-q', '-B', 'preview', 'origin/' + src)
root = git('rev-parse', '--show-toplevel')
os.chdir(root)

shutil.rmtree('_preview', ignore_errors=True)
shutil.copytree(os.path.join(tmp, '_preview'), '_preview')
shutil.copy('_preview/files/_headers', '_headers')
shutil.copy('_preview/files/404.html', '404.html')

built = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M')
info = {'stage': stage, 'sha': sha, 'commit': full, 'branch': src, 'built': built + '（台灣時間）'}
with open('_preview/version.json', 'w', encoding='utf-8') as f:
    json.dump(info, f, ensure_ascii=False, indent=2)
with open('_preview/badge.template.js', encoding='utf-8') as f:
    badge = f.read().replace('__PREVIEW_INFO__', json.dumps(info, ensure_ascii=False))
with open('_preview/badge.js', 'w', encoding='utf-8') as f:
    f.write(badge)

# 每個網頁加上 noindex 和標籤（805 虛擬教室由 ChatGPT 維護，畫面是全螢幕 3D，不加）
SKIP = {'classroom805.html'}
META = '<meta name="robots" content="noindex, nofollow"><!-- 測試站專用 -->\n'
pages = [p for p in git('ls-files', '*.html').split('\n') if p] + ['404.html']
done = []
for p in pages:
    if p in SKIP or p.startswith('tests/'):
        continue
    s = open(p, encoding='utf-8').read()
    if s.count('</head>') != 1 or s.count('</body>') != 1:
        sys.exit(p + '：找不到唯一的 </head> 或 </body>，請檢查')
    rel = '/' if p == '404.html' else '../' * p.count('/')   # 404 可能出現在任何路徑，用絕對路徑
    s = s.replace('</head>', META + '</head>', 1)
    s = s.replace('</body>', '<script src="' + rel + '_preview/badge.js"></script><!-- 測試站專用 -->\n</body>', 1)
    open(p, 'w', encoding='utf-8').write(s)
    done.append(p)

git('add', '-A')
msg = '測試站：' + stage + '（' + src + ' ' + sha + '）\n\n只給 Cloudflare Pages 測試站用，不可以合併到 main。\n加上 noindex、404.html、左下角測試站標籤：' + '、'.join(done)
git('commit', '-q', '-m', msg)
print('preview 分支已產生：' + git('log', '--oneline', '-1'))
print('版本：' + stage + '｜' + sha + '｜' + info['built'])
print('下一步：git push -f origin preview')
