// "Install the free Mwakete POS?" pop-up on free-pos.html.
//
// The POS is its own app on its own address (mwakete-pos.web.app), so the
// browser's install prompt can only be raised from there - on this page it
// would offer to install the marketplace instead. So Install opens the POS in
// a new tab, where the POS shows its own install pop-up straight away.
//
// A page cannot tell whether the POS is already installed on this device, so
// the pop-up is shown on every visit; "Not now" closes it for that visit only.
(function () {
  function init() {
    var pop = document.getElementById('pos-install-pop');
    if (!pop) return;
    var later = document.getElementById('pos-install-later');
    var go = document.getElementById('pos-install-go');
    function close() { pop.hidden = true; }
    later.addEventListener('click', close);
    go.addEventListener('click', close); // the link still opens the POS in a new tab
    pop.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    // A beat after load so the page paints first (and the cookie notice is already up).
    setTimeout(function () { pop.hidden = false; go.focus(); }, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
