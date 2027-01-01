// Clean addresses (/about, /category/sports, /news/1001). The rewrites are in vercel.json.
(function () {
  const categories = { bangladesh: "বাংলাদেশ", politics: "রাজনীতি", district: "জেলার খবর", business: "বাণিজ্য", world: "বিশ্ব", sports: "খেলা", technology: "প্রযুক্তি", entertainment: "বিনোদন", expatriate: "প্রবাস", video: "ভিডিও", opinion: "মতামত", "fact-check": "যাচাই" };
  const pages = ["about", "policy", "privacy", "ads", "newsletter", "saved", "tip"];
  const slugOf = (name) => Object.keys(categories).find((k) => categories[k] === name);
  const path = decodeURIComponent(location.pathname).replace(/\.html$/, "").split("/").filter(Boolean);
  const q = new URLSearchParams(location.search);

  // Old links (?page=, ?category=, article.html?slug=) move to the new address.
  const old = q.get("page") ? (pages.includes(q.get("page")) ? q.get("page") : "")
    : q.get("category") ? (slugOf(q.get("category")) ? "category/" + slugOf(q.get("category")) : "")
    : q.get("all") ? "latest"
    : q.get("slug") ? "news/" + encodeURIComponent(q.get("slug")) : "";
  const github = location.hostname.endsWith("github.io");
  if (old && !github) history.replaceState(null, "", "/" + old + location.hash);

  if (pages.includes(path[0])) q.set("page", path[0]);
  if (path[0] === "category" && categories[path[1]]) q.set("category", categories[path[1]]);
  if (path[0] === "latest") q.set("all", "1");
  if (path[0] === "news" && path[1]) q.set(/^\d+$/.test(path[1]) ? "no" : "slug", path[1]);

  window.DBP_ROUTE = q;
  window.DBP_GITHUB = github;
  window.DBP_NEWS_URL = (a) => github ? "article.html?slug=" + encodeURIComponent(a.slug) : "news/" + (a.news_no || encodeURIComponent(a.slug));
  if (!github) return;

  // GitHub Pages cannot rewrite addresses, so links are turned back into the ?page= form there.
  const oldForm = (href) => {
    const [head, name] = href.split("/");
    if (head === "news") return "article.html?slug=" + name;
    if (head === "category" && categories[name]) return "./?category=" + encodeURIComponent(categories[name]);
    if (head === "latest") return "./?all=1";
    return pages.includes(href) ? "./?page=" + href : null;
  };
  const fix = () => document.querySelectorAll("a[href]").forEach((a) => {
    const next = oldForm(a.getAttribute("href"));
    if (next) a.setAttribute("href", next);
  });
  new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", fix);
})();
