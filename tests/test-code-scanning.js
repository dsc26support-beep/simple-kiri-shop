/* The points of GitHub's code scanning that were put right on 1 January 2027, and the key of a chat on an old browser. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
let pass = 0,
  fail = 0;
const ok = (name, c, detail) => {
  c ? pass++ : fail++;
  console.log(
    (c ? "PASS  " : "FAIL  ") +
      name +
      (c ? "" : "  [" + JSON.stringify(detail) + "]"),
  );
};
/* One function out of a page script, with what it needs. */
function take(file, name, box) {
  const src = read(file),
    a = src.indexOf("function " + name + "("),
    indent = src.slice(src.lastIndexOf("\n", a) + 1, a);
  const code = src.slice(
    a,
    src.indexOf("\n" + indent + "}", a) + indent.length + 2,
  );
  return vm.runInNewContext("(" + code + ")", box);
}

// ---- the key of a chat without an account
const store = {};
const localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
};
const old = {
  getRandomValues: (a) => require("crypto").webcrypto.getRandomValues(a),
};
const key = take("assets/js/chat-window.js", "getOrCreateCustomerToken", {
  localStorage,
  crypto: old,
  Uint8Array,
  Array,
  Math: {
    random: () => {
      throw new Error("Math.random was used");
    },
  },
  Date,
});
const one = key("a"),
  two = key("b");
ok(
  "old browser: the key is 32 random characters",
  /^[0-9a-f]{32}$/.test(one) && one !== two,
  [one, two],
);
ok("the same store: the same key", key("a") === one);
store.skiri_chat_token_c = "1766000000000abc123";
ok(
  "a key from before is kept, so its chat stays",
  key("c") === "1766000000000abc123",
);

// ---- photo addresses
const img = take("assets/js/helpers.js", "optimizedImageUrl", {});
const cld = "https://res.cloudinary.com/x/image/upload/v1/a.jpg",
  goo = "https://lh3.googleusercontent.com/d/abc";
ok(
  "Cloudinary photos are resized",
  img(cld, 300) ===
    "https://res.cloudinary.com/x/image/upload/f_auto,q_auto,c_limit,w_300/v1/a.jpg",
  img(cld, 300),
);
ok(
  "Google photos are resized",
  img(goo, 300) === goo + "=w300" && img(goo + "=s90", 300) === goo + "=w300",
  img(goo, 300),
);
for (const u of [
  "https://example.com/?res.cloudinary.com/image/upload/a.jpg",
  "https://example.com/lh3.googleusercontent.com/d/abc",
  "https://res.cloudinary.com.example.com/image/upload/a.jpg",
])
  ok("another address is left alone: " + u, img(u, 300) === u, img(u, 300));

// ---- different products in the cart
const count = (lines) =>
  take("assets/js/cart.js", "getDistinctProductCount", {
    getCart: () => lines,
    Set,
    String,
  })("s");
ok(
  "two varieties of one product count once",
  count([{ productId: "a" }, { productId: "a" }, { productId: "b" }]) === 2,
);
ok(
  "an odd product number is just a number",
  count([{ productId: "__proto__" }, { productId: "a" }]) === 2 &&
    count([]) === 0,
);

// ---- the app version is told to this site only
const heard = {};
const self = {
  addEventListener: (t, f) => {
    (heard[t] = heard[t] || []).push(f);
  },
  location: {
    origin: "https://mwakete.com",
    href: "https://mwakete.com/sw.js",
  },
  skipWaiting() {},
  clients: {},
  registration: {},
};
vm.runInNewContext(read("sw.js"), {
  self,
  caches: {},
  fetch() {},
  URL,
  Promise,
  console,
  setTimeout,
  location: self.location,
  importScripts() {},
});
const ask = (origin) => {
  const out = [];
  heard.message.forEach((f) =>
    f({
      origin,
      data: { type: "MWAKETE_GET_VERSION" },
      ports: [{ postMessage: (m) => out.push(m) }],
    }),
  );
  return out;
};
ok(
  "this site gets the version",
  ask("https://mwakete.com").length === 1 &&
    /^mwakete-v\d+$/.test(ask("https://mwakete.com")[0].version),
  ask("https://mwakete.com"),
);
ok("another site gets nothing", ask("https://example.com").length === 0);

// ---- the tool that lists the scripts of a page
const re = vm.runInNewContext(
  read("tools/build-csp.js").match(/const SCRIPT_RE = (.+);/)[1],
);
ok(
  "a script is found however its end is written",
  ["</script>", "</script >", "</SCRIPT\n>"].every((e) =>
    ("<script>a()" + e).match(re),
  ),
);

console.log("\n" + pass + "/" + (pass + fail) + " passed");
process.exit(fail ? 1 : 0);
