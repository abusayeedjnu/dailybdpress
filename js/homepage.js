(function () {
  const config = window.DAILYBDPRESS_CONFIG || {};
  if (!config.supabaseUrl || config.supabaseUrl.includes("YOUR_PROJECT")) return;
  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);

  async function loadArticles() {
    const { data, error } = await client
      .from("articles")
      .select("title,slug,excerpt,category,image_url,published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(12);
    if (error || !data?.length) return;
    renderLead(data[0]);
    renderCards(data.slice(1, 4));
    renderBreakout(data.slice(0, 5));
  }

  function renderLead(article) {
    const lead = document.querySelector(".lead");
    if (!lead) return;
    lead.querySelector(".tag").firstChild.nodeValue = article.category;
    lead.querySelector("h2 a").textContent = article.title;
    lead.querySelector("h2 a").href = `article.html?slug=${encodeURIComponent(article.slug)}`;
    lead.querySelector("p").textContent = article.excerpt;
    if (article.image_url) lead.querySelector(".s img").src = article.image_url;
  }

  function renderCards(articles) {
    const cards = document.querySelectorAll(".g > .c");
    cards.forEach((card, index) => {
      const article = articles[index];
      if (!article) return;
      const link = card.querySelector("h3 a");
      link.textContent = article.title;
      link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
      if (article.image_url) card.querySelector("img").src = article.image_url;
    });
  }

  function renderBreakout(articles) {
    const items = document.querySelectorAll(".bfb .bf");
    items.forEach((item, index) => {
      const article = articles[index];
      if (!article) return;
      item.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
      item.querySelector(".tg").textContent = article.category;
      item.querySelector("span:last-child").textContent = article.title;
    });
  }

  loadArticles();
})();
