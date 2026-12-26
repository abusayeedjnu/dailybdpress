(function () {
  const config = window.DAILYBDPRESS_CONFIG || {};
  if (!config.supabaseUrl || config.supabaseUrl.includes("YOUR_PROJECT") || !window.supabase) {
    showUnavailable();
    return;
  }
  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
  const slug = new URLSearchParams(location.search).get("slug");

  async function loadArticle() {
    if (!slug) {
      showUnavailable();
      return;
    }
    const { data, error } = await client
      .from("articles")
      .select("title,excerpt,content,category,image_url,video_url,district,published_at")
      .eq("slug", slug)
      .eq("status", "published")
      .single();
    if (error || !data) {
      showUnavailable();
      return;
    }
    document.title = `${data.title} | ডেইলি বিডি প্রেস`;
    document.querySelector("#article-category").textContent = data.category;
    document.querySelector("#article-title").textContent = data.title;
    document.querySelector("#article-excerpt").textContent = data.excerpt;
    document.querySelector("#article-content").textContent = data.content;
    if (data.image_url) { const img = document.querySelector("#article-image"); img.src = data.image_url; img.alt = data.title; img.hidden = false; }
    document.querySelector("#article-date").textContent = new Date(data.published_at).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" });
    const yt = data.video_url?.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
    if (yt) { const v = document.querySelector("#article-video"); v.src = `https://www.youtube.com/embed/${yt[1]}`; v.hidden = false; }
    const share = document.querySelector("#share");
    share.hidden = false;
    share.onclick = () => navigator.share ? navigator.share({ title: data.title, url: location.href }).catch(() => {}) : navigator.clipboard.writeText(location.href).then(() => (share.textContent = "লিঙ্ক কপি হয়েছে"));
  }

  function showUnavailable() {
    const title = document.querySelector("#article-title");
    if (title) title.textContent = "সংবাদটি পাওয়া যায়নি";
  }

  loadArticle();
})();
