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
      .select("title,excerpt,content,category,image_url,published_at")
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
    if (data.image_url) document.querySelector("#article-image").src = data.image_url;
  }

  function showUnavailable() {
    const title = document.querySelector("#article-title");
    if (title) title.textContent = "সংবাদটি পাওয়া যায়নি";
  }

  loadArticle();
})();
