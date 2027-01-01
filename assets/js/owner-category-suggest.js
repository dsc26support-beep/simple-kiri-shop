/* The category and subcategory of a new product, worked out from its name (owner, 1 Jan 2027: "like in the POS").
 * First how this shop filed similar names, then the word list below. An unclear name gets nothing, never a guess.
 * suggest() is pure; the second half fills the two boxes of owner/products.html. The seller's own choice always wins.
 * The idea and most words come from the till: js/category-suggest.js in the mwakete-pos repository. */
(function (root) {
  // 'category' or 'category|subcategory' -> words. A phrase beats a word ("phone case" is no phone).
  const WORDS = {
    "food|food-bottled-water":
      "bottled water, drinking water, spring water, mineral water",
    "food|food-soft-drinks":
      "soft drink, soda, cola, coke, coca cola, pepsi, sprite, fanta, lemonade, energy drink",
    "food|food-juice": "juice, cordial, coconut water",
    "food|food-canned-fish":
      "tuna, mackerel, sardine, tinned fish, canned fish, canned tuna, canned salmon",
    "food|food-canned-meat":
      "corned beef, canned meat, tinned meat, luncheon meat, spam, canned chicken",
    "food|food-canned-other":
      "baked beans, canned food, canned fruit, canned vegetable",
    "food|food-rice-grains":
      "rice, flour, oat, noodle, pasta, spaghetti, cereal",
    "food|food-snacks":
      "biscuit, cracker, cookie, cake, chocolate, lolly, candy, chewing gum, chip, snack, popcorn, doughnut",
    "food|food-cooking":
      "sugar, salt, cooking oil, vegetable oil, soy sauce, curry powder, coconut cream, coconut milk, butter, margarine, baking powder, yeast, vinegar",
    food: "bread, milk, cheese, yoghurt, egg, chicken, beef, pork, lamb, mutton, sausage, bacon, soup, sauce, tomato sauce, ketchup, mayonnaise, coffee, tea, milo, ice cream, peanut, honey, jam, spice, baby formula",
    "fashion|fashion-women":
      "blouse, dress, skirt, lavalava, sulu, leggings, bra, maternity dress",
    "fashion|fashion-children": "school uniform, onesie, romper, baby clothes",
    "fashion|fashion-men": "singlet, polo shirt",
    "fashion|fashion-shoes":
      "shoe, sandal, sandle, jandal, slipper, sneaker, boot, heel, flip flop, thong, footwear, foot wear",
    "fashion|fashion-jewellery":
      "handbag, purse, wallet, watch, jewellery, jewelry, necklace, earring, bracelet, pendant, anklet, sunglasses, hair clip",
    fashion:
      "sock, shirt, t shirt, tshirt, tee shirt, trouser, pants, jean, short, jacket, hoodie, hat, cap, belt, backpack, school bag, uniform, sarong, underwear, swimwear, makeup, lipstick, hair dye, nail polish",
    "electronics|electronics-phones":
      "phone, mobile, mobile phone, smartphone, iphone, samsung galaxy, tablet, ipad",
    "electronics|electronics-phone-accessories":
      "phone case, phone cover, screen protector, sim card, charger, phone charger, usb cable, charging cable, power bank, phone holder",
    "electronics|electronics-computers":
      "laptop, computer, keyboard, computer mouse, printer, ink cartridge, hard drive, memory card, flash drive, router, modem, monitor",
    "electronics|electronics-tv-audio":
      "tv, television, speaker, radio, headphone, earphone, earbud, microphone, amplifier",
    electronics: "usb, camera, battery",
    "home|home-cleaning":
      "detergent, washing powder, laundry powder, soap powder, bleach, dishwashing liquid, disinfectant, broom, mop, air freshener",
    "home|home-kitchenware":
      "plate, bowl, cup, mug, spoon, fork, knife, kitchen knife, pot, frying pan, saucepan, pan, kettle, rice cooker, water bottle, lunch box, tea pot, coffee mug, chopping board, cooler box, flask, glass",
    "home|home-personal-care":
      "shampoo, conditioner, toothpaste, toothbrush, body lotion, lotion, deodorant, sanitary pad, nappy, diaper, razor, perfume, bath soap, body wash, toilet paper",
    "home|home-storage":
      "storage box, storage container, plastic container, bucket, laundry basket, shelf, water tank, jerry can, shoe rack",
    home: "soap, tissue, basin, stove, gas stove, fridge, freezer, washing machine, fan, blanket, pillow, bed sheet, mattress, towel, tea towel, curtain, mosquito net, mosquito coil, chair, table, sofa, bed, lamp, candle",
    "building|building-tools":
      "hammer, saw, drill, screwdriver, spanner, pliers, ladder, wheelbarrow, shovel, spade, tape measure, tool box",
    "building|building-timber-roofing":
      "timber, plywood, roofing iron, corrugated iron, roof sheet, gutter",
    "building|building-paint":
      "paint, paint brush, paint roller, house paint, primer",
    "building|building-plumbing":
      "pvc pipe, pipe, tap, plumbing, toilet bowl, sink, water pump",
    "building|building-electrical":
      "electrical cable, light switch, power point, electrical wire, circuit breaker, light bulb, extension cord",
    building:
      "cement, nail, screw, bolt, hinge, tarpaulin, wire, sand, gravel, brick, padlock, door, window, sealant, silicone, glue",
    "vehicles|vehicles-cars": "car, truck, van, pickup, bus",
    "vehicles|vehicles-motorbikes": "motorbike, motorcycle, scooter, moped",
    "vehicles|vehicles-bicycles": "bicycle, bike, bike pump",
    "vehicles|vehicles-parts":
      "tyre, tire, inner tube, engine oil, motor oil, brake fluid, brake pad, spark plug, car battery, car part, car tyre, oil filter",
    vehicles: "helmet",
    "fishing|fishing-lines-hooks":
      "fishing line, fishing rod, fishing reel, fishing hook, fish hook, hook, lure, sinker, bait",
    "fishing|fishing-nets": "fishing net, cast net, fish net",
    "fishing|fishing-boats": "boat, canoe, paddle, kayak, anchor, marine rope",
    "fishing|fishing-engines":
      "outboard, outboard motor, outboard engine, outboard oil, propeller",
    "fishing|fishing-safety": "life jacket, flare, life buoy",
    fishing: "snorkel, diving mask, dive torch, fishing knife, spear gun",
    "agriculture|agriculture-fruit-veg":
      "taro, swamp taro, breadfruit, banana, pumpkin, pawpaw, papaya, cabbage, cucumber, watermelon",
    "agriculture|agriculture-plants":
      "seed, seedling, plant, fertiliser, fertilizer, compost",
    "agriculture|agriculture-copra": "coconut, copra, toddy",
    "agriculture|agriculture-feed":
      "animal feed, chicken feed, pig feed, dog food, cat food",
    agriculture: "pig, piglet, pandanus, garden tool",
    "handicrafts|handicrafts-mats":
      "woven mat, pandanus mat, sleeping mat, woven basket, woven fan, weaving, woven hat",
    "handicrafts|handicrafts-shells":
      "shell necklace, shell earring, shell bracelet, shell",
    "handicrafts|handicrafts-carvings": "carving, wood carving, model canoe",
    "handicrafts|handicrafts-gifts": "souvenir",
    handicrafts: "handicraft, garland, handmade",
    "property|property-houses": "house, apartment, flat",
    "property|property-rooms":
      "room, guesthouse, guest house, motel, hotel, bungalow, accommodation",
    "property|property-land": "land, land lease, plot",
    "property|property-shops": "shop space, office, office space, warehouse",
    "solar|solar-panels": "solar panel",
    "solar|solar-batteries": "solar battery, deep cycle battery",
    "solar|solar-lights": "solar light, solar lamp, solar torch, solar lantern",
    "solar|solar-kits":
      "inverter, solar inverter, solar kit, solar system, charge controller",
    solar: "solar, solar fan, solar charger, solar freezer",
  };
  // Who it is for: decides only between kinds of clothing.
  const WEARER = {
    woman: "fashion-women",
    women: "fashion-women",
    lady: "fashion-women",
    girl: "fashion-children",
    boy: "fashion-children",
    kid: "fashion-children",
    child: "fashion-children",
    children: "fashion-children",
    baby: "fashion-children",
    man: "fashion-men",
    men: "fashion-men",
  };
  const CLOTHING = ["", "fashion-women", "fashion-children", "fashion-men"];
  // Words that say nothing about what the product is.
  const SKIP = new Set(
    (
      "the a an and or of for with in on to by from new old big small large medium mini extra size set pack packet box carton bag bottle tin can piece pair kg gram ml " +
      "litre liter cm mm each copy red blue green black white yellow pink brown grey male female man men woman women boy girl kid child children baby adult local fresh"
    ).split(" "),
  );

  const single = (w) =>
    w.length > 4 && w.endsWith("ies")
      ? w.slice(0, -3) + "y"
      : w.length > 4 && /(ch|sh|ss|x)es$/.test(w)
        ? w.slice(0, -2)
        : w.length > 3 && w.endsWith("s") && !w.endsWith("ss")
          ? w.slice(0, -1)
          : w;
  const tokens = (name) =>
    (
      String(name == null ? "" : name)
        .slice(0, 200)
        .toLowerCase()
        .match(/[a-z0-9]+/g) || []
    ).map(single);
  const PHRASES = new Map();
  Object.keys(WORDS).forEach((place) =>
    WORDS[place]
      .split(",")
      .forEach((w) => PHRASES.set(tokens(w).join(" "), place)),
  );

  const add = (map, k, n) => map.set(k, (map.get(k) || 0) + n);
  /** The one with the highest score, or '' when there is none or a tie. */
  function winner(scores) {
    let best = "",
      top = 0,
      tie = false;
    scores.forEach((v, k) => {
      if (v > top) {
        best = k;
        top = v;
        tie = false;
      } else if (v === top) tie = true;
    });
    return tie ? "" : best;
  }

  /** How this shop filed similar names. A word counts only when most products with it stand in one place. */
  function fromShop(name, products, field) {
    const all = tokens(name),
      whole = all.join(" ");
    const mine = new Set(
      all.filter((t) => t.length > 1 && !SKIP.has(t) && !/^\d/.test(t)),
    );
    if (!mine.size) return "";
    const same = new Map(),
      byWord = new Map();
    (products || []).forEach((p) => {
      const place = p && p[field];
      if (!place || place === "other") return;
      const theirs = tokens(p.name);
      if (theirs.join(" ") === whole) add(same, place, 1);
      new Set(theirs).forEach((w) => {
        if (mine.has(w)) {
          if (!byWord.has(w)) byWord.set(w, new Map());
          add(byWord.get(w), place, 1);
        }
      });
    });
    if (same.size) return winner(same);
    const scores = new Map();
    byWord.forEach((places) => {
      let total = 0;
      places.forEach((x) => {
        total += x;
      });
      places.forEach((x, k) => {
        if (x / total > 0.6) add(scores, k, 1);
      });
    });
    return winner(scores);
  }

  /** The word list: longer phrases first; the last describing word ("solar LIGHT") counts slightly more. */
  function fromWords(name, allowed) {
    const t = tokens(name),
      cats = new Map(),
      subs = new Map();
    for (let i = 0; i < t.length;) {
      let used = 0;
      for (let n = Math.min(3, t.length - i); n > 0 && !used; n--) {
        const place = PHRASES.get(t.slice(i, i + n).join(" "));
        if (!place) continue;
        const [cat, sub] = place.split("|"),
          score = n * n + (i + n) / 100;
        used = n;
        if (allowed && !allowed(cat)) continue;
        add(cats, cat, score);
        add(subs, cat + "|" + (sub || ""), score);
      }
      i += used || 1;
    }
    const category = winner(cats);
    if (!category) return { category: "", subcategory: "" };
    const own = new Map();
    subs.forEach((v, k) => {
      const p = k.split("|");
      if (p[0] === category) own.set(p[1] || "-", v);
    });
    let subcategory = winner(own);
    if (subcategory === "-") subcategory = "";
    if (category === "fashion" && CLOTHING.indexOf(subcategory) !== -1) {
      const who = t.map((w) => WEARER[w]).filter(Boolean)[0];
      // Only real clothing is for someone: "hat" and "makeup" stay without.
      if (
        who &&
        /\b(shirt|tshirt|trouser|pant|pants|jean|short|jacket|hoodie|uniform|underwear|swimwear|dress|singlet|polo|sock|clothe|clothes|clothing)\b/.test(
          t.join(" "),
        )
      )
        subcategory = who;
    }
    return { category, subcategory };
  }

  /**
   * opts: { products: the shop's own [{name, category, subcategoryId}], type: 'product' | 'rental' | 'service' | '',
   *         allowed: (categoryId) => may a listing of this type stand there }.
   * A service is work, not a thing, so its name says too little; of rentals only homes, rooms, land and offices are clear.
   */
  function suggest(name, opts) {
    const o = opts || {},
      none = { category: "", subcategory: "" };
    if (o.type === "service") return none;
    const may = (c) =>
      (o.type === "rental" ? c === "property" : c !== "property") &&
      (!o.allowed || o.allowed(c));
    const words = fromWords(name, may);
    const mine = fromShop(name, o.products, "category");
    const category = mine && may(mine) ? mine : words.category;
    if (!category) return none;
    const shopSub = fromShop(
      name,
      (o.products || []).filter((p) => p && p.category === category),
      "subcategoryId",
    );
    return {
      category,
      subcategory:
        shopSub || (words.category === category ? words.subcategory : ""),
    };
  }

  /* ---------- the form ---------- */

  const $ = (id) => document.getElementById(id);
  let on = false,
    filling = false,
    timer = null,
    products = () => [],
    filled = { category: "", subcategory: "" };

  /** Called when the form opens. Only an empty category is ever filled. */
  function open(active) {
    clearTimeout(timer);
    on = !!active;
    filled = { category: "", subcategory: "" };
    $("category-auto-note").hidden = true;
  }

  function set(select, value) {
    if (select.value === value) return;
    filling = true;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    filling = false;
  }

  function fill() {
    const cat = $("product-category"),
      sub = $("product-subcategory");
    // Something stands there that did not come from here (a draft, a suggestion that was tapped): leave it.
    if (!on || cat.value !== filled.category) return;
    const has = (s, v) =>
      Array.from(s.options).some((x) => x.value === v && !x.disabled);
    const got = suggest($("product-name").value, {
      products: products(),
      type: $("product-listing-type").value,
      allowed: (c) => has(cat, c),
    });
    set(cat, got.category);
    filled.category = cat.value;
    const s =
      got.subcategory && has(sub, got.subcategory) ? got.subcategory : "";
    set(sub, s);
    filled.subcategory = s;
    const note = $("category-auto-note");
    note.textContent = got.category
      ? "Filled in from the name. Is it wrong? Choose another one."
      : "";
    note.hidden = !got.category;
  }

  function init(getProducts) {
    products = getProducts;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(fill, 450);
    };
    $("product-name").addEventListener("input", soon);
    // At once when the name is left, so nobody reaches the category box before it is filled.
    $("product-name").addEventListener("change", () => {
      clearTimeout(timer);
      fill();
    });
    $("product-listing-type").addEventListener("change", () => {
      if (on && !$("product-category").value) filled.category = "";
      fill();
    });
    ["product-category", "product-subcategory"].forEach((id) =>
      $(id).addEventListener("change", () => {
        if (filling) return;
        on = false; // the seller chose: hands off from now on
        $("category-auto-note").hidden = true;
      }),
    );
  }

  const api = { WORDS, tokens, suggest, init, open, fill };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CategoryAuto = api;
})(typeof window !== "undefined" ? window : globalThis);
