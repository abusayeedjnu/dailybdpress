(function () {
  const $ = (s) => document.querySelector(s);
  const main = $("#main");
  const q = window.DBP_ROUTE;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const link = window.DBP_NEWS_URL;
  const when = (a) => new Date(a.published_at).toLocaleString("bn-BD", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });
  const card = (a) => `<article class="bx c">${a.image_url ? `<img src="${esc(a.image_url)}" alt="" loading="lazy">` : ""}
    <span class="tag">${esc(a.category)}${a.district ? " · " + esc(a.district) : ""}</span>
    <h3><a href="${link(a)}">${esc(a.title)}</a></h3><span class="m">${when(a)}</span></article>`;
  const message = (text) => `<p class="bx pg">${esc(text)}</p>`;

  // Text size and dark mode are remembered on this device.
  const root = $(".p");
  const load = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let size = Number(load("size")) || 100;
  const apply = () => { root.style.zoom = size / 100; };
  apply();
  root.classList.toggle("dark", load("dark") === "1");
  $("#small").onclick = () => { size = Math.max(90, size - 10); save("size", size); apply(); };
  $("#big").onclick = () => { size = Math.min(130, size + 10); save("size", size); apply(); };
  $("#dark").onclick = () => save("dark", root.classList.toggle("dark") ? "1" : "0");
  if ($("#year")) $("#year").textContent = new Date().toLocaleDateString("bn-BD", { year: "numeric" });
  document.querySelectorAll(".nv a").forEach((a) => {
    if (!q.get("page") && !q.get("q") && !q.get("all") && a.pathname + a.search === (q.get("category") ? location.pathname + location.search : new URL(document.baseURI).pathname)) a.classList.add("on");
  });
  if ($(".ls")) $(".ls").onclick = () => {
    const synth = window.speechSynthesis;
    const voice = synth?.getVoices().find((v) => v.lang.startsWith("bn"));
    if (!voice) return alert("এই ডিভাইসে বাংলা ভয়েস পাওয়া যায়নি।");
    if (synth.speaking) return synth.cancel();
    const u = new SpeechSynthesisUtterance([...document.querySelectorAll(".bf span:last-child")].map((e) => e.textContent).join("। "));
    u.voice = voice; u.lang = voice.lang; synth.speak(u);
  };
  window.speechSynthesis?.getVoices();

  const config = window.DAILYBDPRESS_CONFIG;
  const client = window.supabase?.createClient(config.supabaseUrl, config.supabaseAnonKey);

  const pages = {
    about: ["আমাদের সম্পর্কে", "ডেইলি বিডি প্রেস একটি বাংলা অনলাইন সংবাদমাধ্যম।"],
    policy: ["সম্পাদকীয় নীতি", "প্রতিটি সংবাদ প্রকাশের আগে যাচাই করা হয়। ভুল জানালে আমরা তা সংশোধন করি।"],
    privacy: ["গোপনীয়তা নীতি", "ফর্মে দেওয়া নাম ও যোগাযোগের তথ্য শুধু আমাদের সম্পাদকীয় দল দেখতে পারে। লেখার আকার ও ডার্ক মোডের পছন্দ আপনার ব্রাউজারে থাকে।"],
    tip: ["খবর পাঠান / যোগাযোগ"],
    newsletter: ["নিউজলেটার"],
    ads: ["বিজ্ঞাপন", "বিজ্ঞাপন দিতে <a href=\"tip\">যোগাযোগ ফর্মে</a> আপনার তথ্য পাঠান।"]
  };

  // about, policy and privacy text is edited from the admin panel (table site_pages).
  const format = (body) => esc(body).replace(/\r/g, "").split(/\n{2,}/).map((block) => block.split("\n").map((line) =>
    line.startsWith("## ") ? `<h2>${line.slice(3)}</h2>` : line.startsWith("- ") ? `<li>${line.slice(2)}</li>` : `<p>${line}</p>`
  ).join("").replace(/(?:<li>.*?<\/li>)+/g, "<ul>$&</ul>")).join("");

  async function loadPage(key) {
    const { data } = await client.from("site_pages").select("title,body").eq("slug", key).maybeSingle();
    if (data) main.innerHTML = `<section class="bx pg"><h1>${esc(data.title)}</h1>${format(data.body)}</section>`;
  }

  function showPage(key) {
    const [title, text] = pages[key] || ["পৃষ্ঠা পাওয়া যায়নি", ""];
    const tip = key === "tip", form = tip || key === "newsletter";
    main.innerHTML = `<section class="bx pg"><h1>${title}</h1><p>${text || ""}</p>${form ? `<form class="fm">
      ${tip ? '<input name="name" placeholder="আপনার নাম" maxlength="100">' : ""}
      <input name="contact" ${tip ? 'placeholder="ফোন বা ইমেইল"' : 'type="email" placeholder="আপনার ইমেইল"'} required minlength="3" maxlength="200">
      ${tip ? '<textarea name="message" rows="6" placeholder="খবরের বিস্তারিত" required maxlength="3000"></textarea>' : ""}
      <button class="bt">পাঠান</button><p role="status"></p></form>` : ""}</section>`;
    main.querySelector("form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target, button = f.querySelector("button");
      button.disabled = true;
      const { error } = await client.from("submissions").insert({ kind: key, ...Object.fromEntries(new FormData(f)) });
      button.disabled = false;
      f.querySelector("[role=status]").textContent = error?.message.includes("rate_limit") ? "অনেকবার পাঠানো হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।" : error ? "পাঠানো যায়নি। আবার চেষ্টা করুন।" : "ধন্যবাদ! আমরা পেয়েছি।";
      if (!error) f.reset();
    });
  }

  function showSaved() {
    let list = [];
    try { list = JSON.parse(load("saved")) || []; } catch {}
    main.innerHTML = '<h1 class="pg">সংরক্ষিত খবর</h1>' + (list.length ? list.map((a) => `<article class="bx c"><h3><a href="${link(a)}">${esc(a.title)}</a></h3></article>`).join("") : message("এখনো কোনো খবর সংরক্ষণ করা হয়নি।"));
  }

  async function showNews(limit = 12) {
    const category = q.get("category"), term = q.get("q")?.trim();
    let query = client.from("articles").select("news_no,title,slug,excerpt,category,district,image_url,published_at")
      .eq("status", "published").order("published_at", { ascending: false }).limit(limit + 1);
    if (category) query = query.eq("category", category);
    if (term) query = query.ilike("title", `%${term.replace(/[\\%_]/g, "\\$&")}%`);
    const { data, error } = await query;
    if (error) { main.innerHTML = message("সংবাদ লোড করা যায়নি। পেজটি আবার খুলুন।"); return; }
    const heading = term ? `“${term}” খোঁজার ফলাফল` : category;
    const head = heading ? `<h1 class="pg">${esc(heading)}</h1>` : "";
    if (!data.length) { main.innerHTML = head + message("এখনো কোনো সংবাদ প্রকাশিত হয়নি।"); return; }
    main.innerHTML = (head || '<h1 class="pg">সব আপডেট</h1>') + data.slice(0, limit).map(card).join("");
    if (data.length > limit) {
      main.insertAdjacentHTML("beforeend", '<div class="pg more"><button class="bt" type="button">আরও দেখুন</button></div>');
      main.querySelector(".more button").onclick = () => showNews(limit + 12);
    }
  }

  function ticker(items) {
    let bar = $(".brk");
    if (!bar) {
      $(".p > .nv").insertAdjacentHTML("afterend", '<div class="w"><div class="brk"><b>ব্রেকিং নিউজ</b><div><p></p></div></div></div>');
      bar = $(".brk");
    }
    const track = bar.querySelector("p");
    track.innerHTML = items.map(([href, title]) => `<a href="${esc(href)}">${esc(title)}</a>`).join("");
    track.style.animationDuration = `${Math.max(20, items.reduce((n, x) => n + x[1].length, 0) / 6)}s`;
  }

  // The home page keeps its designed layout; newly published news replaces demo items from the top.
  async function fillHome() {
    const fields = "news_no,title,slug,excerpt,category,district,image_url,published_at,placement,breaking";
    const published = () => client.from("articles").select(fields).eq("status", "published").order("published_at", { ascending: false });
    // Editor-selected items are fetched separately so they are found however old they are.
    const [{ data }, { data: chosen }] = await Promise.all([published().limit(200), published().or("placement.not.is.null,breaking.eq.true").limit(100)]);
    if (!data) return;
    const real = data.filter((a) => !a.slug.startsWith("demo-"));
    const picked = chosen || [];
    const of = (c) => real.filter((a) => a.category === c);
    const put = (el, a) => {
      if (!el || !a) return;
      const links = el.matches("a") ? [el] : [...el.querySelectorAll('a[href^="news/"], a[href^="article"]')];
      links.forEach((l) => (l.href = link(a)));
      const title = el.matches(".bf") ? el.querySelector("span:last-child") : el.matches(".dv") ? el.querySelector("span")
        : el.querySelector("h2 a, h3 a, .tl a, div > a:not(:has(img)), p a");
      if (title) title.textContent = a.title;
      const img = el.querySelector("img");
      if (img && a.image_url) img.src = a.image_url;
      const tag = el.querySelector(".tg");
      if (tag) tag.textContent = a.category;
      const clock = el.querySelector(":scope > i");
      if (clock) clock.textContent = new Date(a.published_at).toLocaleTimeString("bn-BD", { hour: "numeric", minute: "2-digit" });
      const time = el.querySelector("span.m");
      if (time) time.textContent = when(a);
    };
    const fill = (selector, list) => document.querySelectorAll(selector).forEach((el, i) => put(el, list[i]));
    fill(".bf", real);
    // The big story and the three below it are the editor's choice; empty places take the newest news.
    const lead = picked.find((a) => a.placement === "lead") || real.find((a) => !a.placement);
    const top = picked.filter((a) => a.placement === "top").slice(0, 3);
    const used = new Set([lead, ...top].filter(Boolean).map((a) => a.slug));
    const rest = real.filter((a) => !used.has(a.slug));
    while (top.length < 3 && rest.length) top.push(rest.shift());
    if (lead) {
      put($(".lead"), lead);
      $(".lead .tag").textContent = lead.category;
      $(".lead p").textContent = lead.excerpt || "";
    }
    fill("article.c", top);
    fill(".tl", rest.length ? rest : real);
    const check = of("যাচাই")[0], claim = $(".sd .vd")?.previousElementSibling?.querySelector("a");
    if (check && claim) { claim.href = link(check); claim.textContent = check.title; $(".sd .vd").style.display = "none"; }
    const urgent = picked.filter((a) => a.breaking).slice(0, 8);
    if (urgent.length) ticker(urgent.map((a) => [link(a), a.title]));
    fill(".vg article", of("ভিডিও"));
    fill(".op .mi", of("মতামত"));
    document.querySelectorAll(".t3").forEach((box) => {
      const list = of(box.querySelector("h4").textContent);
      box.querySelectorAll(".mi").forEach((el, i) => put(el, list[i]));
    });
    document.querySelectorAll(".dv").forEach((el) => put(el, real.find((a) => a.district === el.querySelector("b").textContent)));
  }

  if ($("#article-title")) return; // article page: only the shared header is needed

  const inner = q.get("page") || q.get("category") || q.get("q") || q.get("all");
  if (inner) {
    document.querySelectorAll(".p > .w:not(.hd):not(.nv):not(#main)").forEach((el) => { if (!el.querySelector(".cta")) el.hidden = true; });
    document.querySelectorAll(".p > .g:not(#main)").forEach((el) => (el.style.display = "none"));
    main.hidden = false;
    main.innerHTML = message("লোড হচ্ছে...");
  }
  if (q.get("page") === "saved") showSaved();
  else if (q.get("page")) { showPage(q.get("page")); if (client && ["about", "policy", "privacy"].includes(q.get("page"))) loadPage(q.get("page")); }
  else if (!client) { if (inner) main.innerHTML = message("সংযোগ করা যায়নি। পেজটি আবার খুলুন।"); }
  else if (inner) showNews();
  else fillHome();
})();
