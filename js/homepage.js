(function () {
  const config = window.DAILYBDPRESS_CONFIG || {};
  if (!config.supabaseUrl || config.supabaseUrl.includes("YOUR_PROJECT") || !window.supabase) {
    showLoadError();
    return;
  }
  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);

  async function loadArticles() {
    const { data, error } = await client
      .from("articles")
      .select("title,slug,excerpt,category,image_url,published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(12);
    if (error) {
      showLoadError();
      return;
    }
    if (!data?.length) return;
    renderLead(data[0]);
    renderCards(data.slice(1, 4));
    renderBreakout(data.slice(0, 5));
  }

  function renderLead(article) {
    const lead = document.querySelector(".lead");
    if (!lead) return;
    const category = lead.querySelector(".tag");
    if (category) {
      const verification = category.querySelector(".vf");
      Array.from(category.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) node.remove();
      });
      category.insertBefore(document.createTextNode(article.category), verification || null);
    }
    const title = lead.querySelector("h2 a");
    if (title) {
      title.textContent = article.title;
      title.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
    }
    const excerpt = lead.querySelector("p");
    if (excerpt) excerpt.textContent = article.excerpt;
    if (article.image_url) {
      const image = lead.querySelector(".s img");
      if (image) image.src = article.image_url;
    }
  }

  function renderCards(articles) {
    const cards = document.querySelectorAll(".g > .c");
    cards.forEach((card, index) => {
      const article = articles[index];
      if (!article) return;
      const link = card.querySelector("h3 a");
      if (link) {
        link.textContent = article.title;
        link.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
      }
      if (article.image_url) {
        const image = card.querySelector("img");
        if (image) image.src = article.image_url;
      }
    });
  }

  function renderBreakout(articles) {
    const items = document.querySelectorAll(".bfb .bf");
    items.forEach((item, index) => {
      const article = articles[index];
      if (!article) return;
      item.href = `article.html?slug=${encodeURIComponent(article.slug)}`;
      const category = item.querySelector(".tg");
      if (category) category.textContent = article.category;
      const title = item.querySelector("span:last-child");
      if (title) title.textContent = article.title;
    });
  }

  function showLoadError() {
    const title = document.querySelector(".lead h2 a");
    if (title) title.textContent = "সংবাদ লোড করা যায়নি";
  }

  async function searchArticles(event) {
    event.preventDefault();
    const input = document.querySelector(".sr input");
    if (!input) return;
    const query = input.value.trim();
    if (!query) return;
    const { data, error } = await client
      .from("articles")
      .select("slug")
      .eq("status", "published")
      .ilike("title", `%${query}%`)
      .order("published_at", { ascending: false })
      .limit(1);
    if (error) {
      alert("খবর খোঁজা বর্তমানে সম্ভব হয়নি।");
      return;
    }
    if (data?.[0]) {
      location.href = `article.html?slug=${encodeURIComponent(data[0].slug)}`;
      return;
    }
    alert(`"${query}"-এর জন্য কোনো সংবাদ পাওয়া যায়নি`);
  }

  document.querySelector(".sr")?.addEventListener("submit", searchArticles);

  loadArticles();
})();
