/* ===========================================================================
   The arrow beside the Messenger and chat buttons (owner, 1 Jan 2027).

   Tap > and both buttons slide off the nearest edge; a small < stays there and
   brings them back. Remembered on this device, on every store page, until it
   is opened again. While folded, the arrow carries the chat's unread number, so
   an answer from the seller is never missed.

   It stands beside the chat button, wherever that is: fab-drag.js lets a
   shopper move the chat button to the other side or higher up, so the place is
   worked out from the button and not written in the stylesheet. offsetLeft and
   offsetTop are used because they ignore the sliding (a transform).
   =========================================================================== */
(function () {
  var KEY = "mwakete_fabs_folded";
  var GAP = 6;
  var arrow, chat, msgr, badge, count;

  var remembered = function () {
    try {
      var kept = localStorage.getItem(KEY);
      if (kept !== null) return kept === "1";
      // Never chosen: on a phone the buttons would stand on the cart's total
      // and the checkout button, so there they start folded.
      return (
        window.innerWidth <= 700 &&
        /\/(cart|checkout)(\.html)?$/.test(location.pathname)
      );
    } catch (e) {
      return false;
    }
  };
  var folded = function () {
    return document.body.classList.contains("fabs-folded");
  };

  function place() {
    var onLeft = chat.offsetLeft + chat.offsetWidth / 2 < window.innerWidth / 2;
    var top = chat.offsetTop,
      bottom = top + chat.offsetHeight;
    // Messenger stands above the chat button; the arrow is halfway between the
    // two. Once the chat button has been moved away, it stands beside that one.
    if (
      msgr &&
      !msgr.hidden &&
      !onLeft &&
      Math.abs(msgr.offsetTop - chat.offsetTop) < 8
    )
      top -= 64;
    arrow.style.top = Math.round((top + bottom) / 2) + "px";
    var edge = onLeft
      ? chat.offsetLeft + chat.offsetWidth + GAP
      : window.innerWidth - chat.offsetLeft + GAP;
    arrow.style.left = onLeft ? (folded() ? 0 : edge) + "px" : "auto";
    arrow.style.right = onLeft ? "auto" : (folded() ? 0 : edge) + "px";
    document.body.classList.toggle("fabs-left", onLeft);
    arrow.hidden = chat.classList.contains("is-dragging");
  }

  function label() {
    var n =
      badge && !badge.classList.contains("hidden")
        ? badge.textContent.trim()
        : "";
    count.hidden = !folded() || !n || n === "0";
    count.textContent = n;
    arrow.setAttribute("aria-expanded", String(!folded()));
    arrow.setAttribute(
      "aria-label",
      (folded() ? "Show" : "Hide") +
        " the chat buttons" +
        (count.hidden ? "" : ", " + n + " new"),
    );
  }

  function toggle() {
    var on = document.body.classList.toggle("fabs-folded");
    try {
      localStorage.setItem(KEY, on ? "1" : "0");
    } catch (e) {
      /* private window: for this page only */
    }
    place();
    label();
  }

  function init() {
    chat = document.getElementById("chat-fab");
    if (!chat || !window.MutationObserver) return;
    msgr = document.getElementById("store-messenger-fab");
    badge = document.getElementById("chat-unread-badge");

    arrow = document.createElement("button");
    arrow.type = "button";
    arrow.id = "fab-fold";
    arrow.className = "fab-fold";
    arrow.innerHTML =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg>';
    count = document.createElement("span");
    count.className = "fab-fold-count";
    arrow.appendChild(count);
    chat.parentNode.insertBefore(arrow, msgr || chat);

    document.body.classList.toggle("fabs-folded", remembered());
    place();
    label();
    arrow.addEventListener("click", toggle);
    window.addEventListener("resize", place);

    // The chat button is moved, Messenger appears, the bottom bar is added.
    var moved = new MutationObserver(place);
    moved.observe(chat, {
      attributes: true,
      attributeFilter: ["style", "class"],
    });
    if (msgr)
      moved.observe(msgr, { attributes: true, attributeFilter: ["hidden"] });
    var bar = document.body.classList.contains("has-bottom-nav");
    new MutationObserver(function () {
      var now = document.body.classList.contains("has-bottom-nav");
      if (now !== bar) {
        bar = now;
        place();
      }
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    if (badge)
      new MutationObserver(label).observe(badge, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true,
      });
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
