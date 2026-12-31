// Admin: find a shopper and close or reopen their account (backend
// ShopperAdmin.gs). Each action is checked again on the server (admin email)
// and logged there. Nothing here is trusted by it.
const ShoppersAdmin = (() => {
  const $ = (id) => document.getElementById(id);
  let shoppers = [];

  const day = (iso) => escapeHtml(String(iso || "").slice(0, 10) || "-");
  const count = (n, one, many) => n + " " + (n === 1 ? one : many);

  // What an admin should know before closing: who waits for this person.
  function facts(s) {
    const out = [];
    if (s.samePhoneAsClosed)
      out.push(
        `<p class="sh-warn">Same phone number as a closed account: ${escapeHtml(s.samePhoneAsClosed)}</p>`,
      );
    if (s.openOrders || s.openBookings) {
      out.push(
        `<p class="helper-text">Still open: ${count(s.openOrders, "order", "orders")}, ${count(s.openBookings, "booking", "bookings")}. Closing the account does not cancel them.</p>`,
      );
    }
    if (s.openStores.length) {
      out.push(
        `<p class="sh-warn">Also has a store: ${escapeHtml(s.openStores.join(", "))}. Closing this account does not close the store: suspend it under <a href="#sa-heading">New stores</a>.</p>`,
      );
    }
    return out.join("");
  }

  function card(s) {
    const id = escapeHtml(s.customerId);
    const act = s.closed
      ? ["reopen", "Reopen account"]
      : ["close", "Close account"];
    return `<article class="sa-item" data-id="${id}">
      <h3>${escapeHtml(s.name || "(no name)")}${s.closed ? ' <span class="sh-closed">Closed</span>' : ""}</h3>
      <p class="helper-text">${escapeHtml(s.email || "(no email)")} · ${escapeHtml(s.phone || "(no phone)")} · joined ${day(s.joinedAt)}</p>
      ${s.closed ? `<p class="helper-text">Closed ${day(s.closedAt)}. Reason: ${escapeHtml(s.closedNote || "-")}</p>` : ""}
      ${facts(s)}
      ${
        s.isAdmin
          ? '<p class="helper-text">An admin account cannot be closed here.</p>'
          : `
      <div class="field"><label for="sh-note-${id}">${s.closed ? "Note (optional, sent to the shopper)" : "Reason (sent to the shopper)"}</label>
        <input id="sh-note-${id}" class="sh-note" maxlength="500" autocomplete="off"></div>
      <div class="sa-actions"><button type="button" class="btn btn-small${s.closed ? " btn-light-purple" : " btn-outline"}" data-decision="${act[0]}">${act[1]}</button></div>`
      }
      <p class="form-error" role="alert"></p>
    </article>`;
  }

  async function find(q) {
    $("sh-status").innerHTML = loadingMessageHtml();
    $("sh-list").textContent = "";
    const res = await Api.post("adminFindShoppers", {
      token: Auth.getToken(),
      q,
    });
    if (!res.ok) {
      $("sh-status").textContent = res.error || "Could not search.";
      return;
    }
    shoppers = res.shoppers || [];
    $("sh-status").textContent = shoppers.length
      ? count(shoppers.length, "account", "accounts") +
        (q ? "" : " closed") +
        (res.more ? ". There are more: type more letters." : ".")
      : q
        ? "Nobody found."
        : "No closed accounts.";
    $("sh-list").innerHTML = shoppers.map(card).join("");
  }

  async function decide(e) {
    const btn = e.target.closest("button[data-decision]");
    if (!btn) return;
    const item = btn.closest(".sa-item");
    const s = shoppers.find((x) => x.customerId === item.dataset.id);
    const decision = btn.dataset.decision;
    const note = item.querySelector(".sh-note").value.trim();
    const errorEl = item.querySelector(".form-error");
    errorEl.textContent = "";
    if (decision === "close" && !note) {
      errorEl.textContent =
        "Write a short reason - the shopper sees it in the email.";
      item.querySelector(".sh-note").focus();
      return;
    }
    if (
      !window.confirm(
        decision === "close"
          ? `Close the account of ${s.name || s.email}? They are signed out at once and cannot sign in, order, book or write any more.`
          : `Reopen the account of ${s.name || s.email}?`,
      )
    )
      return;
    const busyDone = setButtonBusy(btn, "Saving");
    const res = await Api.post("adminSetShopperClosed", {
      token: Auth.getToken(),
      customerId: s.customerId,
      decision,
      note,
    });
    busyDone();
    if (!res.ok) {
      errorEl.textContent = res.error || "Could not save that.";
      return;
    }
    shoppers = shoppers.map((x) =>
      x.customerId === s.customerId ? res.shopper : x,
    );
    item.outerHTML = card(res.shopper);
    $("sh-status").textContent =
      `The account of ${s.name || s.email} is ${res.shopper.closed ? "closed" : "open again"}. ` +
      (res.emailed
        ? "The shopper has been emailed."
        : "The email could not be sent.");
  }

  function init() {
    if (!$("shoppers")) return;
    $("sh-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const q = $("sh-q").value.trim();
      if (q.length < 3) {
        $("sh-status").textContent = "Type at least 3 letters or numbers.";
        $("sh-q").focus();
        return;
      }
      find(q);
    });
    $("sh-closed-btn").addEventListener("click", () => {
      $("sh-q").value = "";
      find("");
    });
    $("sh-list").addEventListener("click", decide);
  }

  return { init };
})();
