/**
 * Tells the cart script that a set is still being added (window.__bbPending), so it does not take apart a set that is
 * only waiting for its last line. Returns the function that lets go; calling it again does nothing.
 */
function holdPending() {
  window.__bbPending = (window.__bbPending || 0) + 1;
  var done = false;
  return function () {
    if (done) return;
    done = true;
    window.__bbPending = Math.max(0, (window.__bbPending || 1) - 1);
  };
}
