(function () {
  const config = window.DAILYBDPRESS_CONFIG || {};
  const loginScreen = document.querySelector("#login-screen");
  const adminApp = document.querySelector("#admin-app");
  const loginForm = document.querySelector("#login-form");
  const loginError = document.querySelector("#login-error");
  const tableBody = document.querySelector("#article-table");

  if (!config.supabaseUrl || config.supabaseUrl.includes("YOUR_PROJECT")) {
    loginError.textContent = "Supabase config সেট করুন: js/supabase-config.js";
    loginForm.querySelector("button").disabled = true;
    return;
  }

  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
  let articles = [];
  let profile = null;

  async function init() {
    const { data } = await client.auth.getSession();
    if (data.session) await showAdmin();
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.textContent = "";
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      loginError.textContent = error.message;
      return;
    }
    await showAdmin();
  });

  document.querySelector("#logout").addEventListener("click", async () => {
    await client.auth.signOut();
    location.reload();
  });

  async function showAdmin() {
    const { data: userData } = await client.auth.getUser();
    const user = userData.user;
    if (!user) return;

    const { data: profileData, error: profileError } = await client
      .from("profiles")
      .select("full_name, role")
      .eq("id", user.id)
      .single();

    if (profileError || !profileData) {
      await client.auth.signOut();
      loginError.textContent = "আপনার account-এ staff permission নেই।";
      return;
    }

    profile = profileData;
    document.querySelector("#profile-name").textContent = profile.full_name || user.email;
    document.querySelector("#profile-role").textContent =
      profile.role === "admin" ? "Administrator" : profile.role === "editor" ? "Editor" : "Reporter";
    loginScreen.hidden = true;
    adminApp.hidden = false;
    await loadArticles();
  }

  async function loadArticles() {
    const { data, error } = await client
      .from("articles")
      .select("id,title,slug,category,status,updated_at")
      .order("updated_at", { ascending: false });
    if (error) {
      alert(error.message);
      return;
    }
    articles = data || [];
    updateStats();
    renderTable();
  }

  function updateStats() {
    document.querySelector("#stat-total").textContent = articles.length;
    document.querySelector("#stat-published").textContent = articles.filter((item) => item.status === "published").length;
    document.querySelector("#stat-draft").textContent = articles.filter((item) => item.status === "draft").length;
  }

  function renderTable() {
    const search = document.querySelector("#article-search").value.trim();
    const filtered = articles.filter((item) => item.title.includes(search));
    tableBody.innerHTML = filtered.map((item) => `
      <tr>
        <td>${escapeHtml(item.title)}</td>
        <td>${escapeHtml(item.category)}</td>
        <td><span class="status ${item.status}">${item.status === "published" ? "প্রকাশিত" : "খসড়া"}</span></td>
        <td>${new Date(item.updated_at).toLocaleDateString("bn-BD")}</td>
        <td>
          <button class="row-action" type="button" data-edit="${item.id}">এডিট</button>
          ${profile.role === "admin" ? `<button class="row-action danger" type="button" data-delete="${item.id}">মুছুন</button>` : ""}
        </td>
      </tr>
    `).join("");
  }

  document.querySelector("#article-search").addEventListener("input", renderTable);

  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => openView(button.dataset.view));
  });
  document.querySelector("#new-article").addEventListener("click", () => openView("create"));
  document.querySelector("#cancel-edit").addEventListener("click", () => openView("articles"));

  function openView(view) {
    document.querySelectorAll(".view").forEach((element) => { element.hidden = true; });
    document.querySelectorAll(".nav-item").forEach((element) => { element.classList.remove("active"); });
    const mapping = { dashboard: "ড্যাশবোর্ড", articles: "সংবাদ তালিকা", create: "নতুন সংবাদ" };
    document.querySelector("#view-title").textContent = mapping[view];
    document.querySelector(`#${view}-view`).hidden = false;
    const nav = document.querySelector(`.nav-item[data-view="${view}"]`);
    if (nav) nav.classList.add("active");
  }

  tableBody.addEventListener("click", async (event) => {
    const editId = event.target.dataset.edit;
    const deleteId = event.target.dataset.delete;
    if (editId) await editArticle(editId);
    if (deleteId && confirm("এই সংবাদটি মুছে ফেলবেন?")) {
      const { error } = await client.from("articles").delete().eq("id", deleteId);
      if (error) alert(error.message);
      else await loadArticles();
    }
  });

  async function editArticle(id) {
    const { data, error } = await client.from("articles").select("*").eq("id", id).single();
    if (error) return alert(error.message);
    document.querySelector("#article-id").value = data.id;
    document.querySelector("#title").value = data.title;
    document.querySelector("#category").value = data.category;
    document.querySelector("#status").value = data.status;
    document.querySelector("#excerpt").value = data.excerpt;
    document.querySelector("#content").value = data.content;
    document.querySelector("#image-preview").innerHTML = data.image_url ? `<img src="${escapeAttribute(data.image_url)}" alt="">` : "";
    openView("create");
  }

  document.querySelector("#article-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = "সংরক্ষণ হচ্ছে...";

    const title = document.querySelector("#title").value.trim();
    const id = document.querySelector("#article-id").value;
    let imageUrl = null;
    const imageFile = document.querySelector("#image").files[0];

    if (imageFile) {
      const path = `${Date.now()}-${imageFile.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
      const { error: uploadError } = await client.storage.from("news-images").upload(path, imageFile, { upsert: false });
      if (uploadError) {
        alert(uploadError.message);
        submit.disabled = false;
        submit.textContent = "সংরক্ষণ করুন";
        return;
      }
      const { data } = client.storage.from("news-images").getPublicUrl(path);
      imageUrl = data.publicUrl;
    }

    const status = document.querySelector("#status").value;
    const payload = {
      title,
      slug: makeSlug(title),
      excerpt: document.querySelector("#excerpt").value.trim(),
      content: document.querySelector("#content").value.trim(),
      category: document.querySelector("#category").value,
      status,
      published_at: status === "published" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString()
    };
    if (imageUrl) payload.image_url = imageUrl;

    let result;
    if (id) result = await client.from("articles").update(payload).eq("id", id);
    else {
      const { data: userData } = await client.auth.getUser();
      payload.author_id = userData.user.id;
      result = await client.from("articles").insert(payload);
    }

    submit.disabled = false;
    submit.textContent = "সংরক্ষণ করুন";
    if (result.error) alert(result.error.message);
    else {
      event.currentTarget.reset();
      document.querySelector("#article-id").value = "";
      document.querySelector("#image-preview").innerHTML = "";
      await loadArticles();
      openView("articles");
    }
  });

  function makeSlug(title) {
    const random = Date.now().toString(36);
    const base = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    return `${base || "news"}-${random}`;
  }

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = value || "";
    return div.innerHTML;
  }

  function escapeAttribute(value) {
    return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  }

  init();
})();
