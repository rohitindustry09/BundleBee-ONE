// The "Offer expires in" countdown on a quantity offer. Display only; kept apart from the cart code.
function startTimers() {
  each(document.querySelectorAll("[data-bundlebee-timer]"), function (node) {
    var minutes = Number(node.getAttribute("data-bundlebee-timer")) || 0;
    if (minutes <= 0) return;
    var key = "bundlebee-timer-end";
    var end = 0;
    try {
      end = Number(window.sessionStorage.getItem(key)) || 0;
      if (!end) {
        end = Date.now() + minutes * 60000;
        window.sessionStorage.setItem(key, String(end));
      }
    } catch (error) {
      end = Date.now() + minutes * 60000;
    }
    var label = node.getAttribute("data-label") || "";
    var pad = function (n) {
      return (n < 10 ? "0" : "") + n;
    };
    var timer = 0;
    var tick = function () {
      var left = Math.max(0, Math.round((end - Date.now()) / 1000));
      if (left === 0) {
        node.hidden = true;
        window.clearInterval(timer);
        return;
      }
      var hours = Math.floor(left / 3600);
      var mins = Math.floor((left % 3600) / 60);
      node.textContent = label + " " + (hours ? hours + ":" + pad(mins) : pad(mins)) + ":" + pad(left % 60);
      node.hidden = false;
    };
    timer = window.setInterval(tick, 1000);
    tick();
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startTimers);
else startTimers();
