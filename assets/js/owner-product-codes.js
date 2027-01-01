/**
 * The barcode of a product on the seller's form (owner, 1 January 2027): the
 * internal SKU for goods without one, and scanning with the camera of a phone
 * or tablet. The till has the same (mwakete-pos js/scan.js), so both sides
 * know a product by the same code. The server makes the SKU for every new
 * product that arrives without a code (Inventory.gs prepareCodes).
 */
const ProductCodes = (() => {
  // No 0/O, 1/I/L and no vowels: read aloud without mistakes, and never a word.
  const CHARS = "23456789BCDFGHJKMNPQRSTVWXYZ";
  const isOwn = (code) =>
    /^MW-[2-9B-DF-HJKMNP-TV-Z]{5}$/.test(String(code || ""));
  function make() {
    const a = new Uint32Array(5);
    crypto.getRandomValues(a);
    return "MW-" + Array.from(a, (n) => CHARS[n % CHARS.length]).join("");
  }
  const clean = (raw) =>
    String(raw == null ? "" : raw)
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 60);
  /** A 12-digit barcode that some scanners read with a 0 in front is the same one. */
  const key = (code) => {
    const c = clean(code).toLowerCase();
    return /^0\d{12}$/.test(c) ? c.slice(1) : c;
  };

  /* ---------- the camera ---------- */

  const FORMATS = [
    "ean_13",
    "ean_8",
    "upc_a",
    "upc_e",
    "code_128",
    "code_39",
    "itf",
    "qr_code",
  ];
  const canScan = () =>
    window.isSecureContext &&
    !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
    (typeof window.BarcodeDetector === "function" ||
      typeof WebAssembly === "object");

  let bundled = null;
  /** For browsers without a reader of their own (iPhone, Firefox): loaded at the first scan only, 300 KB. */
  function loadBundled() {
    bundled =
      bundled ||
      new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "../assets/barcode/barcode-detector.iife.js";
        s.onload = () => {
          const api = window.BarcodeDetectionAPI;
          api.setZXingModuleOverrides({
            locateFile: (path, prefix) =>
              path.endsWith(".wasm")
                ? "../assets/barcode/zxing_reader.wasm"
                : prefix + path,
          });
          resolve(api.BarcodeDetector);
        };
        s.onerror = () => {
          bundled = null;
          reject(
            new Error(
              "The barcode reader could not be loaded. Check your internet, or type the number.",
            ),
          );
        };
        document.head.appendChild(s);
      });
    return bundled;
  }
  async function reader() {
    let Reader = window.BarcodeDetector;
    // Some browsers have the reader, but it reads nothing.
    if (
      Reader &&
      Reader.getSupportedFormats &&
      !(await Reader.getSupportedFormats().catch(() => [])).includes("ean_13")
    )
      Reader = null;
    return new (Reader || (await loadBundled()))({ formats: FORMATS });
  }

  let dialog = null;
  function view() {
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.className = "sx-dialog code-dialog";
    dialog.setAttribute("aria-labelledby", "code-dialog-title");
    dialog.innerHTML = `<div class="sx-dialog-body"><h2 id="code-dialog-title"></h2><video playsinline muted aria-label="Camera view"></video>
      <p class="helper-text" role="status"></p><p class="helper-text">No luck? Close this and type the number.</p>
      <p><button type="button" class="btn" data-light hidden aria-pressed="false">Light</button> <button type="button" class="btn btn-primary" data-close>Close</button></p></div>`;
    document.body.appendChild(dialog);
    return dialog;
  }

  /** One barcode: resolves to the code, or '' when the seller closes the camera. */
  async function scan(title) {
    const d = view(),
      video = d.querySelector("video"),
      say = d.querySelector('[role="status"]'),
      light = d.querySelector("[data-light]");
    d.querySelector("h2").textContent = title || "Scan the barcode";
    say.textContent = "Starting the camera…";
    light.hidden = true;
    d.showModal();
    let stream = null,
      timer = null,
      seen = "",
      open = true;
    return new Promise((resolve) => {
      const end = (code) => {
        if (!open) return;
        open = false;
        clearInterval(timer);
        if (stream) stream.getTracks().forEach((t) => t.stop());
        video.srcObject = null;
        d.onclose = null;
        if (d.open) d.close();
        resolve(code);
      };
      d.onclose = () => end("");
      d.querySelector("[data-close]").onclick = () => end("");
      (async () => {
        const detector = await reader();
        if (!open) return;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
            audio: false,
          });
        } catch (e) {
          throw new Error(
            "The camera is not available. Allow it in the browser, or type the number.",
          );
        }
        if (!open) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play().catch(() => {});
        say.textContent = "Point the camera at a barcode.";
        const track = stream.getVideoTracks()[0];
        light.hidden = !(
          track &&
          track.getCapabilities &&
          track.getCapabilities().torch
        );
        light.onclick = () => {
          const on = light.getAttribute("aria-pressed") !== "true";
          track
            .applyConstraints({ advanced: [{ torch: on }] })
            .then(() => light.setAttribute("aria-pressed", String(on)))
            .catch(() => {
              light.hidden = true;
            });
        };
        timer = setInterval(async () => {
          if (video.readyState < 2) return;
          const found = await detector.detect(video).catch(() => []); // a frame that cannot be read is skipped
          const code = found.length ? clean(found[0].rawValue) : "";
          if (!code) return;
          if (code !== seen) {
            seen = code;
            return;
          } // it counts when it is read twice alike
          if (navigator.vibrate) navigator.vibrate(60);
          end(code);
        }, 250);
      })().catch((e) => {
        if (open) say.textContent = e.message;
      });
    });
  }

  return { isOwn, make, clean, key, canScan, scan };
})();
