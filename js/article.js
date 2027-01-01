(function () {
  const config = window.DAILYBDPRESS_CONFIG || {};
  if (!config.supabaseUrl || config.supabaseUrl.includes("YOUR_PROJECT") || !window.supabase) {
    showUnavailable();
    return;
  }
  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
  let slug = window.DBP_ROUTE.get("slug");
  const no = window.DBP_ROUTE.get("no");

  async function loadArticle() {
    if (!slug && !no) {
      showUnavailable();
      return;
    }
    const { data, error } = await client
      .from("articles")
      .select("news_no,slug,title,excerpt,content,category,image_url,video_url,district,reporter,published_at,updated_at")
      .eq(no ? "news_no" : "slug", no || slug)
      .eq("status", "published")
      .single();
    if (error || !data) {
      showUnavailable();
      return;
    }
    slug = data.slug;
    if (!window.DBP_GITHUB) history.replaceState(null, "", `/news/${data.news_no}${location.hash}`);
    document.title = `${data.title} | ডেইলি বিডি প্রেস`;
    document.querySelector("#article-category").textContent = data.category;
    document.querySelector("#article-title").textContent = data.title;
    document.querySelector("#article-excerpt").textContent = data.excerpt;
    const reporter = data.reporter?.trim() || "অনলাইন ডেস্ক";
    document.querySelector("#reporter").textContent = data.district ? `${reporter}, ${data.district}` : reporter;
    document.querySelector("#avatar").textContent = [...reporter][0];
    document.querySelector("#article-content").textContent = data.content;
    if (data.image_url) { const img = document.querySelector("#article-image"); img.src = data.image_url; img.alt = data.title; img.hidden = false; }
    const clock = { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" };
    document.querySelector("#article-date").textContent = new Date(data.published_at).toLocaleString("bn-BD", clock);
    const day = (d) => new Date(d).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" });
    if (day(data.updated_at) !== day(data.published_at)) document.querySelector("#article-date").textContent += ` · হালনাগাদ: ${new Date(data.updated_at).toLocaleString("bn-BD", clock)}`;
    document.querySelector('meta[name="description"]').content = data.excerpt || data.title;
    const url = encodeURIComponent(location.href);
    document.querySelector("#fb").href = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    document.querySelector("#wa").href = `https://wa.me/?text=${encodeURIComponent(data.title + " " + location.href)}`;
    document.querySelector("#tw").href = `https://twitter.com/intent/tweet?url=${url}&text=${encodeURIComponent(data.title)}`;
    document.querySelector("#tools").hidden = false;
    let size = 100;
    const resize = (step) => { size = Math.min(150, Math.max(90, size + step)); document.querySelector("#article-content").style.zoom = size / 100; };
    document.querySelector("#text-down").onclick = () => resize(-10);
    document.querySelector("#text-up").onclick = () => resize(10);
    document.querySelector("#print").onclick = () => window.print();
    const save = document.querySelector("#save");
    const read = () => { try { return JSON.parse(localStorage.getItem("saved")) || []; } catch { return []; } };
    const mark = () => {
      const on = read().some((x) => x.slug === slug);
      save.classList.toggle("on", on);
      save.title = on ? "সংরক্ষিত" : "সংরক্ষণ";
    };
    save.onclick = () => {
      const list = read(), rest = list.filter((x) => x.slug !== slug);
      if (rest.length === list.length) rest.unshift({ slug, title: data.title });
      try { localStorage.setItem("saved", JSON.stringify(rest)); } catch {}
      mark();
    };
    mark();
    document.querySelector("#listen").onclick = () => {
      const synth = window.speechSynthesis, voice = synth?.getVoices().find((v) => v.lang.startsWith("bn"));
      if (!voice) return alert("এই ডিভাইসে বাংলা ভয়েস পাওয়া যায়নি।");
      if (synth.speaking) return synth.cancel();
      const u = new SpeechSynthesisUtterance(`${data.title}। ${data.content}`);
      u.voice = voice; u.lang = voice.lang; synth.speak(u);
    };
    client.from("articles").select("news_no,title,slug").eq("status", "published").eq("category", data.category).neq("slug", slug)
      .order("published_at", { ascending: false }).limit(4).then(({ data: more }) => {
        if (!more?.length) return;
        const box = document.querySelector("#related");
        more.forEach((x) => {
          const l = document.createElement("a");
          l.href = window.DBP_NEWS_URL(x);
          l.textContent = x.title;
          box.append(l);
        });
        box.hidden = false;
      });
    const yt = data.video_url?.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
    if (yt) { const v = document.querySelector("#article-video"); v.src = `https://www.youtube.com/embed/${yt[1]}`; v.hidden = false; }
    document.querySelector("#share").onclick = () => navigator.share
      ? navigator.share({ title: data.title, url: location.href }).catch(() => {})
      : navigator.clipboard.writeText(location.href).then(() => (document.querySelector("#share-note").textContent = "লিঙ্ক কপি হয়েছে"));
  }

  function showUnavailable() {
    const title = document.querySelector("#article-title");
    if (title) title.textContent = "সংবাদটি পাওয়া যায়নি";
  }

  loadArticle();
})();
