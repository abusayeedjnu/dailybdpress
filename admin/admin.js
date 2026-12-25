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
  if (!window.supabase) {
    loginError.textContent = "Supabase library লোড হয়নি। পেজটি আবার খুলুন।";
    loginForm.querySelector("button").disabled = true;
    return;
  }

  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
  let articles = [];
  let profile = null;
  let currentUserId = null;

  async function init() {
    try {
      const { data } = await Promise.race([
        client.auth.getSession(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Session lookup timeout")), 15000))
      ]);
      if (data.session) await showAdmin();
    } catch (error) {
      loginError.textContent = "Supabase server-এর সাথে সংযোগ করা যায়নি।";
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.textContent = "";
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;
    const submitButton = loginForm.querySelector("button");
    submitButton.disabled = true;
    submitButton.textContent = "লগইন হচ্ছে...";
    try {
      const authResult = await Promise.race([
        client.auth.signInWithPassword({ email, password }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Login timeout")), 15000))
      ]);
      const { error } = authResult;
      if (error) {
        if (error.message === "Failed to fetch") {
          loginError.textContent = "Supabase server-এর সাথে সংযোগ করা যায়নি। Project URL এবং network সংযোগ পরীক্ষা করুন।";
        } else {
          loginError.textContent = error.message;
        }
        submitButton.disabled = false;
        submitButton.textContent = "লগইন";
        return;
      }
      await showAdmin();
    } catch (error) {
      loginError.textContent = error?.message === "Login timeout"
        ? "লগইন ১৫ সেকেন্ডে সম্পন্ন হয়নি। ইন্টারনেট সংযোগ বা Supabase server পরীক্ষা করুন।"
        : "Supabase server-এর সাথে সংযোগ করা যায়নি। Project URL এবং network সংযোগ পরীক্ষা করুন।";
      submitButton.disabled = false;
      submitButton.textContent = "লগইন";
    }
  });

  document.querySelector("#logout").addEventListener("click", async () => {
    await client.auth.signOut();
    location.reload();
  });

  async function showAdmin() {
    let userResult;
    try {
      userResult = await Promise.race([
        client.auth.getUser(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("User verification timeout")), 15000))
      ]);
    } catch (error) {
      await client.auth.signOut();
      loginError.textContent = "লগইন যাচাই করতে বেশি সময় লাগছে। পেজটি আবার খুলুন।";
      loginForm.querySelector("button").disabled = false;
      loginForm.querySelector("button").textContent = "লগইন";
      return;
    }
    const user = userResult?.data?.user;
    if (!user) {
      loginError.textContent = "লগইন session পাওয়া যায়নি। আবার চেষ্টা করুন।";
      loginForm.querySelector("button").disabled = false;
      loginForm.querySelector("button").textContent = "লগইন";
      return;
    }
    currentUserId = user.id;

    let profileResult;
    try {
      profileResult = await Promise.race([
        client
          .from("profiles")
          .select("full_name, role")
          .eq("id", user.id)
          .single(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Profile lookup timeout")), 15000))
      ]);
    } catch (error) {
      await client.auth.signOut();
      loginError.textContent = "Staff profile লোড করতে বেশি সময় লাগছে। পেজটি আবার খুলুন।";
      loginForm.querySelector("button").disabled = false;
      loginForm.querySelector("button").textContent = "লগইন";
      return;
    }
    let { data: profileData, error: profileError } = profileResult;

    if (profileError?.code === "PGRST116" || !profileData) {
      const { data: createdProfile, error: createError } = await client
        .from("profiles")
        .insert({
          id: user.id,
          full_name: user.user_metadata?.full_name || user.email,
          role: "reporter"
        })
        .select("full_name, role")
        .single();
      if (!createError) {
        profileData = createdProfile;
        profileError = null;
      }
    }

    if (profileError || !profileData) {
      await client.auth.signOut();
      loginError.textContent =
        "Staff profile পাওয়া যায়নি। Supabase SQL Editor-এ `supabase/staff_profiles.sql` চালান।";
      loginForm.querySelector("button").disabled = false;
      loginForm.querySelector("button").textContent = "লগইন";
      return;
    }

    profile = profileData;
    document.querySelector("#profile-name").textContent = profile.full_name || user.email;
    document.querySelector("#profile-role").textContent =
      profile.role === "admin" ? "Administrator" : profile.role === "editor" ? "Editor" : "Reporter";
    if (profile.role === "reporter") {
      document.querySelector("#status option[value=\"published\"]")?.remove();
      document.querySelector("#status").value = "draft";
    }
    loginScreen.hidden = true;
    adminApp.hidden = false;
    await Promise.race([
      loadArticles(),
      new Promise((resolve) => setTimeout(resolve, 15000))
    ]);
    const submitButton = loginForm.querySelector("button");
    submitButton.disabled = false;
    submitButton.textContent = "লগইন";
  }

  async function loadArticles() {
    try {
      const { data, error } = await client
        .from("articles")
        .select("id,title,slug,category,status,updated_at,author_id,image_url")
        .order("updated_at", { ascending: false });
      if (error) {
        alert(error.message);
        return;
      }
      articles = data || [];
      updateStats();
      renderTable();
    } catch (error) {
      alert("সংবাদ তালিকা লোড করা যায়নি। পরে আবার চেষ্টা করুন।");
    }
  }

  function updateStats() {
    document.querySelector("#stat-total").textContent = articles.length;
    document.querySelector("#stat-published").textContent = articles.filter((item) => item.status === "published").length;
    document.querySelector("#stat-draft").textContent = articles.filter((item) => item.status === "draft").length;
  }

  function renderTable() {
    const search = document.querySelector("#article-search").value.trim();
    const filtered = articles.filter((item) => item.title.toLowerCase().includes(search.toLowerCase()));
    const canEdit = (item) =>
      profile.role === "admin" ||
      profile.role === "editor" ||
      (profile.role === "reporter" && item.status === "draft" && item.author_id === currentUserId);
    tableBody.innerHTML = filtered.map((item) => `
      <tr>
        <td>${escapeHtml(item.title)}</td>
        <td>${escapeHtml(item.category)}</td>
        <td><span class="status ${item.status}">${item.status === "published" ? "প্রকাশিত" : "খসড়া"}</span></td>
        <td>${new Date(item.updated_at).toLocaleDateString("bn-BD")}</td>
        <td>
          ${canEdit(item) ? `<button class="row-action" type="button" data-edit="${item.id}">এডিট</button>` : ""}
          ${profile.role === "admin" ? `<button class="row-action danger" type="button" data-delete="${item.id}">মুছুন</button>` : ""}
        </td>
      </tr>
    `).join("");
  }

  document.querySelector("#article-search").addEventListener("input", renderTable);

  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.view === "create") resetArticleForm();
      openView(button.dataset.view);
    });
  });
  document.querySelector("#new-article").addEventListener("click", () => {
    resetArticleForm();
    openView("create");
  });
  document.querySelector("#cancel-edit").addEventListener("click", () => {
    resetArticleForm();
    openView("articles");
  });

  function openView(view) {
    document.querySelectorAll(".view").forEach((element) => { element.hidden = true; });
    document.querySelectorAll(".nav-item").forEach((element) => { element.classList.remove("active"); });
    const mapping = { dashboard: "ড্যাশবোর্ড", articles: "সংবাদ তালিকা", create: "নতুন সংবাদ" };
    document.querySelector("#view-title").textContent = mapping[view];
    document.querySelector(`#${view}-view`).hidden = false;
    const nav = document.querySelector(`.nav-item[data-view="${view}"]`);
    if (nav) nav.classList.add("active");
  }

  function resetArticleForm() {
    const form = document.querySelector("#article-form");
    form.reset();
    document.querySelector("#article-id").value = "";
    document.querySelector("#image-preview").innerHTML = "";
    form.removeAttribute("data-image-path");
  }

  tableBody.addEventListener("click", async (event) => {
    const editId = event.target.dataset.edit;
    const deleteId = event.target.dataset.delete;
    if (editId) await editArticle(editId);
    if (deleteId && confirm("এই সংবাদটি মুছে ফেলবেন?")) {
      const article = articles.find((item) => item.id === deleteId);
      const { error } = await client.from("articles").delete().eq("id", deleteId);
      if (error) alert(error.message);
      else {
        if (article?.image_url) await deleteStoredImage(article.image_url);
        await loadArticles();
      }
    }
  });

  async function editArticle(id) {
    const { data, error } = await client.from("articles").select("*").eq("id", id).single();
    if (error) return alert(error.message);
    if (profile.role === "reporter" && data.status !== "draft") {
      alert("রিপোর্টার প্রকাশিত সংবাদ এডিট করতে পারবেন না।");
      return;
    }
    const { data: userData } = await client.auth.getUser();
    if (profile.role === "reporter" && data.author_id !== userData.user.id) {
      alert("এটি আপনার লেখা খসড়া নয়।");
      return;
    }
    document.querySelector("#article-id").value = data.id;
    document.querySelector("#title").value = data.title;
    document.querySelector("#category").value = data.category;
    document.querySelector("#status").value = data.status;
    document.querySelector("#excerpt").value = data.excerpt;
    document.querySelector("#content").value = data.content;
    document.querySelector("#article-form").dataset.imagePath = getStoredImagePath(data.image_url);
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
    let uploadedPath = null;
    const imageFile = document.querySelector("#image").files[0];

    if (imageFile) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(imageFile.type)) {
        alert("শুধু JPEG, PNG বা WebP ছবি ব্যবহার করুন।");
        submit.disabled = false;
        submit.textContent = "সংরক্ষণ করুন";
        return;
      }
      if (imageFile.size > 5 * 1024 * 1024) {
        alert("ছবির আকার ৫ MB-এর বেশি হতে পারবে না।");
        submit.disabled = false;
        submit.textContent = "সংরক্ষণ করুন";
        return;
      }
      const path = `${Date.now()}-${imageFile.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
      uploadedPath = path;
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
    if (profile.role === "reporter" && status !== "draft") {
      alert("রিপোর্টার শুধু খসড়া সংবাদ সংরক্ষণ করতে পারবেন।");
      submit.disabled = false;
      submit.textContent = "সংরক্ষণ করুন";
      return;
    }
    const payload = {
      title,
      excerpt: document.querySelector("#excerpt").value.trim(),
      content: document.querySelector("#content").value.trim(),
      category: document.querySelector("#category").value,
      status,
      updated_at: new Date().toISOString()
    };
    if (imageUrl) payload.image_url = imageUrl;

    let result;
    if (id) {
      const existing = articles.find((item) => item.id === id);
      if (status === "draft") payload.published_at = null;
      if (status === "published" && existing?.status !== "published") {
        payload.published_at = new Date().toISOString();
      }
      result = await client.from("articles").update(payload).eq("id", id);
      if (!result.error && imageUrl) {
        const oldPath = document.querySelector("#article-form").dataset.imagePath;
        if (oldPath) await client.storage.from("news-images").remove([oldPath]);
      }
    } else {
      payload.slug = makeSlug(title);
      payload.published_at = status === "published" ? new Date().toISOString() : null;
      const { data: userData } = await client.auth.getUser();
      payload.author_id = userData.user.id;
      result = await client.from("articles").insert(payload);
    }

    submit.disabled = false;
    submit.textContent = "সংরক্ষণ করুন";
    if (result.error) {
      if (uploadedPath) await client.storage.from("news-images").remove([uploadedPath]);
      alert(result.error.message);
    }
    else {
      resetArticleForm();
      await loadArticles();
      openView("articles");
    }
  });

  function getStoredImagePath(imageUrl) {
    if (!imageUrl) return "";
    const marker = "/storage/v1/object/public/news-images/";
    const index = imageUrl.indexOf(marker);
    return index >= 0 ? decodeURIComponent(imageUrl.slice(index + marker.length)) : "";
  }

  async function deleteStoredImage(imageUrl) {
    const path = getStoredImagePath(imageUrl);
    if (path) await client.storage.from("news-images").remove([path]);
  }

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
