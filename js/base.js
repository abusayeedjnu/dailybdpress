// Sets the site root before anything else loads: "/" on Vercel, "/dailybdpress/" on GitHub Pages.
(function () {
  const root = location.hostname.endsWith("github.io") ? "/dailybdpress/" : "/";
  const admin = /\/admin(\/|$)/.test(location.pathname);
  document.write('<base href="' + root + (admin ? "admin/" : "") + '">');
})();
