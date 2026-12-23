// 圖示網址。平常一張一個檔（用到才下載）；試玩版把全部圖放進一個 pics.js（window.HB_PICS），檔案數比較少。
export const picUrl = c => { const P = globalThis.HB_PICS; return P && P[c] ? 'data:image/svg+xml,' + encodeURIComponent(P[c]) : `./pic/${encodeURIComponent(c)}.svg`; };
