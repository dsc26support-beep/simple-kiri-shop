// Admin: POS & Integrations on or off for one store (backend IntegrationHub.gs, actionAdminSetPosStore).
// Checked again on the server (admin email) and logged there with the reason. Nothing here is trusted by it.
const PosStoresAdmin = (() => {
  const $ = (id) => document.getElementById(id);
  let stores = [];

  const day = (iso) => {
    const d = new Date(iso || "");
    return isNaN(d) ? "" : d.toLocaleDateString();
  };
  const count = (n, one, many) => n + " " + (n === 1 ? one : many);
  function facts(s) {
    const list = [];
    if (s.tills) list.push(count(s.tills, "till", "tills"));
    if (s.systems) list.push(count(s.systems, "other system", "other systems"));
    if (s.lastSeenAt) list.push('last seen ' + day(s.lastSeenAt));
    return list.length ? list.join(" · ") : "No till linked with a code";
  }

  function draw() {
    const q = $("ps-search").value.trim().toLowerCase();
    // Without a search: the stores that matter here. A store that never used it can still be found by name.
    const shown = stores.filter((s) =>
      q
        ? (s.storeName + " " + s.storeSlug).toLowerCase().includes(q)
        : !s.on || s.tills || s.systems,
    );
    const off = stores.filter((s) => !s.on).length;
    $("ps-status").textContent = shown.length
      ? q
        ? count(shown.length, "store", "stores") + " found."
        : off
          ? count(off, "store is", "stores are") + " switched off."
          : "Switched on for every store."
      : q
        ? "No store with that name."
        : "No store has linked a till yet. Search for a store to switch it off anyway.";
    $("ps-list").innerHTML = shown
      .map(
        (s) => `<article class="sa-item" data-id="${escapeAttr(s.ownerId)}">
      <h3>${escapeHtml(s.storeName)} <span class="status-badge ${s.on ? "status-active" : "status-hidden"}">${s.on ? "On" : "Off"}</span></h3>
      <p class="helper-text">${escapeHtml(facts(s))}</p>
      ${
        s.on
          ? `<div class="field"><label for="ps-reason-${escapeAttr(s.ownerId)}">Reason for switching off (only Mwakete sees it)</label>
        <input id="ps-reason-${escapeAttr(s.ownerId)}" class="ps-reason" maxlength="300" autocomplete="off"></div>`
          : `<p>Switched off${s.changedAt ? " on " + escapeHtml(day(s.changedAt)) : ""}. Reason: ${escapeHtml(s.reason || "-")}</p>`
      }
      <div class="sa-actions"><button type="button" class="btn btn-small${s.on ? "" : " btn-light-purple"}" data-on="${s.on ? "false" : "true"}" aria-label="${s.on ? "Switch off" : "Switch on"} ${escapeAttr(s.storeName)}">${s.on ? "Switch off" : "Switch on"}</button></div>
      <p class="form-error" role="alert"></p>
    </article>`,
      )
      .join("");
  }

  async function load() {
    $("ps-status").innerHTML = loadingMessageHtml();
    const res = await Api.post("adminListPosStores", {
      token: Auth.getToken(),
    });
    if (!res.ok) {
      $("ps-list").textContent = "";
      $("ps-status").textContent = res.error || "Could not load the stores.";
      return;
    }
    stores = res.stores || [];
    $("ps-main-off").classList.toggle("hidden", res.enabled !== false);
    draw();
  }

  async function change(e) {
    const btn = e.target.closest("button[data-on]");
    if (!btn) return;
    const item = btn.closest(".sa-item");
    const store = stores.find((s) => s.ownerId === item.dataset.id);
    const on = btn.dataset.on === "true";
    const errorEl = item.querySelector(".form-error");
    errorEl.textContent = "";
    const box = item.querySelector(".ps-reason");
    const reason = box ? box.value.trim() : "";
    if (!on && reason.length < 3) {
      errorEl.textContent = "Write a short reason first.";
      box.focus();
      return;
    }
    if (
      !on &&
      !window.confirm(
        'Switch off POS & Integrations for "' +
          store.storeName +
          '"? Its tills stop sharing stock at once, so its online stock can be too high until you switch it on again. The store itself stays open.',
      )
    )
      return;
    const done = setButtonBusy(btn, "Saving");
    const res = await Api.post("adminSetPosStore", {
      token: Auth.getToken(),
      ownerId: store.ownerId,
      on,
      reason,
    });
    done();
    if (!res.ok) {
      errorEl.textContent = res.error || "Could not save that.";
      return;
    }
    await load();
    const again = [...$("ps-list").querySelectorAll(".sa-item")].find(
      (x) => x.dataset.id === store.ownerId,
    );
    if (again) again.querySelector("button").focus();
  }

  function init() {
    if (!$("pos-stores")) return;
    $("ps-search").addEventListener("input", draw);
    $("ps-list").addEventListener("click", change);
    load();
  }
  return { init };
})();
