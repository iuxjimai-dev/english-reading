// 開瀏覽器（Playwright）。找不到套件時，請先 npm i -D playwright
import { createRequire } from 'module';
const tryReq = () => { for (const b of [import.meta.url, '/opt/node22/lib/node_modules/', '/opt/node-tools/node_modules/']) try { return createRequire(b)('playwright'); } catch { } throw new Error('需要 playwright'); };
export const pw = tryReq(), OUT = new URL('./output/', import.meta.url).pathname;
export async function browser() { return pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }); }
export async function page(b, url, { w = 1280, h = 720, touch = false, init, ...ctx } = {}) { const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, ...ctx }), p = await c.newPage(); p.errors = []; p.setDefaultTimeout(8000); p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/api\/|Failed to load resource|GPU stall/.test(m.text())) p.errors.push(m.text()); }); if (init) await p.addInitScript(init); await p.goto(url); return p; }
export const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
