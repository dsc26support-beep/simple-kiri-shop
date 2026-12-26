/**
 * Keeps Google's sign-in script out of a suite that is not about it. The script
 * runs in Google's own frame and needs a second Google host; where that one is
 * unreachable it throws "gis is not defined", which is not this site's error.
 * verify-csp.js and verify-signin-options.js cover our side of the button.
 */
module.exports = function noGoogle(browser) {
  const make = browser.newContext.bind(browser);
  browser.newContext = async (opts) => {
    const ctx = await make(opts);
    await ctx.route('https://accounts.google.com/**', (route) => route.abort());
    return ctx;
  };
  return browser;
};
