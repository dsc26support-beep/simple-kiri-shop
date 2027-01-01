/* Fills the category and subcategory of a NEW product on owner/products.html while its name is typed (owner, 1 Jan 2027).
 * What fits comes from category-suggest.js (CategorySuggest). The seller's own choice always wins. */
const CategoryAuto = (function () {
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
    const got = CategorySuggest.suggest($("product-name").value, {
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

  return { init, open, fill };
})();
