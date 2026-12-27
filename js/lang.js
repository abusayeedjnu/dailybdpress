(function () {
  const originals = new Map();
  let lang = "bn", observer, native, busy = false, again = false;
  try { lang = localStorage.getItem("lang") || "bn"; } catch {}
  const $ = (s) => document.querySelector(s);
  const bangla = /[\u0980-\u09FF]/;

  function clock() {
    const el = $("#today");
    el.textContent = new Date().toLocaleString(lang === "en" ? "en-GB" : "bn-BD", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
  }

  function targets() {
    const list = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode()))
      if (bangla.test(node.data) && !node.parentElement.closest("script,style,#today,#bn")) list.push({ node, key: "data" });
    document.querySelectorAll("[placeholder]").forEach((node) => bangla.test(node.placeholder) && list.push({ node, key: "placeholder" }));
    return list;
  }

  // Chrome's on-device translator needs no key; other browsers use the Supabase function.
  async function translate(texts) {
    if (native === undefined) {
      try { native = await window.Translator.create({ sourceLanguage: "bn", targetLanguage: "en" }); } catch { native = null; }
    }
    if (native) return Promise.all(texts.map((t) => native.translate(t)));
    const c = window.DAILYBDPRESS_CONFIG;
    const res = await fetch(`${c.supabaseUrl}/functions/v1/translate`, { method: "POST", headers: { apikey: c.supabaseAnonKey, Authorization: `Bearer ${c.supabaseAnonKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ texts }) });
    if (!res.ok) throw new Error("translate");
    return (await res.json()).translations;
  }

  const cache = new Map();
  async function run() {
    if (busy) return void (again = true);
    busy = true;
    try {
      const list = targets();
      const fresh = [...new Set(list.map((x) => x.node[x.key].trim()))].filter((t) => !cache.has(t));
      for (let i = 0; i < fresh.length; i += 50) {
        const part = fresh.slice(i, i + 50), out = await translate(part);
        part.forEach((t, n) => cache.set(t, out[n]));
      }
      if (lang === "en") list.forEach(({ node, key }) => {
        const value = node[key], en = cache.get(value.trim());
        if (!en) return;
        originals.set(node, { key, value });
        node[key] = value.replace(value.trim(), () => en);
      });
    } catch {
      setLang("bn");
      alert("ইংরেজি অনুবাদ এই মুহূর্তে পাওয়া যাচ্ছে না।");
    }
    busy = false;
    if (again) { again = false; if (lang === "en") run(); }
  }

  function setLang(next) {
    lang = next;
    try { localStorage.setItem("lang", next); } catch {}
    document.documentElement.lang = next;
    clock();
    observer?.disconnect();
    if (next === "en") {
      observer = new MutationObserver((changes) => changes.some((c) => c.target.id !== "today") && run());
      observer.observe(document.body, { childList: true, subtree: true });
      run();
    } else {
      originals.forEach(({ key, value }, node) => (node[key] = value));
      originals.clear();
    }
  }

  $("#en").onclick = (e) => { e.preventDefault(); setLang("en"); };
  $("#bn").onclick = (e) => { e.preventDefault(); setLang("bn"); };
  clock();
  setInterval(clock, 1000);
  if (lang === "en") setLang("en");
})();
