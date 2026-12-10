// Language switch (zh / en) for Puff legal pages. Defaults to the app language or the browser language.
(function () {
  var stored = null;
  try { stored = localStorage.getItem("affirm-pingu-locale-v1"); } catch (e) {}
  var param = new URLSearchParams(location.search).get("lang");
  var browserLang = (navigator.language || "zh").toLowerCase().indexOf("zh") === 0 ? "zh" : "en";
  var lang = param || stored || browserLang;
  if (lang !== "en") lang = "zh";
  function apply(l) {
    document.documentElement.lang = l === "en" ? "en" : "zh-CN";
    document.querySelectorAll("section[data-lang]").forEach(function (s) { s.hidden = s.getAttribute("data-lang") !== l; });
    document.querySelectorAll(".lang a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-l") === l); });
    var t = document.querySelector('section[data-lang="' + l + '"] h1');
    if (t) document.title = t.textContent + " · Puff";
  }
  document.querySelectorAll(".lang a").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); apply(a.getAttribute("data-l")); });
  });
  var back = document.querySelector(".back");
  if (back) {
    var embedded = window.self !== window.top;
    if (embedded || history.length <= 1) back.style.visibility = "hidden";
    back.addEventListener("click", function () { history.back(); });
  }
  apply(lang);
})();
