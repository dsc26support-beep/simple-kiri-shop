// Regenerate the Play feature graphic:
//   cd pos-twa/play-assets && node feature-graphic.js feature-graphic.png
// Needs Playwright + Chromium (already in the dev image). Output: 1024x500 PNG.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const iconB64 = fs.readFileSync(path.join(__dirname, '../../assets/img/app-icon-android-512.png')).toString('base64');
const icon = 'data:image/png;base64,' + iconB64;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin:0; padding:0; box-sizing:border-box; }
  html,body { width:1024px; height:500px; }
  body { font-family:'Segoe UI', Roboto, 'DejaVu Sans', Arial, sans-serif; overflow:hidden; }
  .fg {
    position:relative; width:1024px; height:500px; display:flex; align-items:center;
    gap:60px; padding:0 88px; color:#fff;
    background:
      radial-gradient(880px 520px at 80% 28%, #463e84 0%, rgba(70,62,132,0) 62%),
      linear-gradient(135deg, #3a3474 0%, #332d63 46%, #262150 100%);
  }
  .fg::after {
    content:''; position:absolute; left:-130px; bottom:-170px; width:380px; height:380px;
    border-radius:50%; background:radial-gradient(circle, rgba(252,209,22,0.18), rgba(252,209,22,0) 70%);
  }
  .iconwrap {
    position:relative; z-index:1; flex:0 0 auto; width:232px; height:232px; border-radius:52px;
    overflow:hidden; background:#fff;
    box-shadow:0 20px 54px rgba(0,0,0,0.40), inset 0 0 0 1px rgba(255,255,255,0.06);
  }
  .iconwrap img { width:100%; height:100%; display:block; }
  .copy { position:relative; z-index:1; }
  .brand { font-size:88px; line-height:1.0; font-weight:800; letter-spacing:-1.5px; }
  .brand .pos { color:#fcd116; }
  .tag { margin-top:20px; font-size:30px; font-weight:500; color:#e9e5ff; letter-spacing:.2px; }
  .pill { display:inline-block; margin-top:28px; padding:11px 24px; border-radius:999px;
    background:#fcd116; color:#241f44; font-weight:800; font-size:22px; letter-spacing:.3px; }
</style></head><body>
  <div class="fg">
    <div class="iconwrap"><img src="${icon}"></div>
    <div class="copy">
      <div class="brand">Mwakete&nbsp;<span class="pos">POS</span></div>
      <div class="tag">Sell in store &middot; Scan barcodes<br>Syncs with your Mwakete.com store</div>
      <div class="pill">Free for sellers &middot; works offline</div>
    </div>
  </div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  const out = process.argv[2];
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1024, height: 500 } });
  await browser.close();
  console.log('wrote', out);
})();
