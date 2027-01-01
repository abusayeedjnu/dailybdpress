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
      if (data.session?.user) await showAdmin(data.session.user);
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
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (!error) await client.rpc("log_session", { a: "login" });
      if (error) {
        const messages = {
          invalid_credentials: "ইমেইল বা পাসওয়ার্ড সঠিক নয়।",
          email_not_confirmed: "ইমেইল confirm করা হয়নি। Supabase-এ user-টি confirm করুন।"
        };
        loginError.textContent = messages[error.code] || error.message;
      } else {
        await showAdmin(data.user);
      }
    } catch (error) {
      loginError.textContent = "Supabase server-এর সাথে সংযোগ করা যায়নি।";
    }
    submitButton.disabled = false;
    submitButton.textContent = "লগইন";
  });

  document.querySelector("#logout").addEventListener("click", async () => {
    await client.rpc("log_session", { a: "logout" });
    await client.auth.signOut();
    location.reload();
  });

  async function showAdmin(userOverride) {
    const user = userOverride || null;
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
          .select("full_name, role, active")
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

    if (profileData && !profileData.active) {
      await client.auth.signOut();
      loginError.textContent = "এই অ্যাকাউন্টটি বন্ধ করা আছে।";
      loginForm.querySelector("button").disabled = false;
      loginForm.querySelector("button").textContent = "লগইন";
      return;
    }
    if (profileError || !profileData) {
      await client.auth.signOut();
      loginError.textContent = profileError && profileError.code !== "PGRST116"
        ? `Profile error: ${profileError.message}`
        : "এই user-এর staff profile নেই। `supabase/staff_profiles.sql` চালান।";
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
    loadArticles().catch(() => {});
    window.adminExtra(client, profile);
    if (profile.role !== "reporter") {
      document.querySelector('[data-view="inbox"]').hidden = false;
      loadInbox();
    }
    const submitButton = loginForm.querySelector("button");
    submitButton.disabled = false;
    submitButton.textContent = "লগইন";
  }

  async function loadInbox() {
    const { data, error } = await client.from("submissions").select("*").order("created_at", { ascending: false }).limit(200);
    document.querySelector("#inbox-table").innerHTML = error ? "" : data.map((x) =>
      `<tr><td>${x.kind === "tip" ? "খবর" : "নিউজলেটার"}</td><td>${escapeHtml(x.name)}</td><td>${escapeHtml(x.contact)}</td><td>${escapeHtml(x.message)}<br><small>${new Date(x.created_at).toLocaleString("bn-BD")}</small> <button class="row-action danger" type="button" data-drop="${x.id}">মুছুন</button></td></tr>`).join("");
  }

  document.querySelector("#inbox-table").addEventListener("click", async (event) => {
    const id = event.target.dataset.drop;
    if (!id || !confirm("এই বার্তাটি মুছে ফেলবেন?")) return;
    const { error } = await client.from("submissions").delete().eq("id", id);
    if (error) alert(error.message); else loadInbox();
  });

  async function shrink(file) {
    try {
      const img = await createImageBitmap(file), k = Math.min(1, 1600 / img.width);
      const c = document.createElement("canvas");
      c.width = img.width * k; c.height = img.height * k;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/webp", 0.82));
      return blob && blob.type === "image/webp" && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, ".webp"), { type: blob.type }) : file;
    } catch { return file; }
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
      renderRecent();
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

  // The same buttons are used on the dashboard and in the news list.
  function rowActions(item) {
    const staff = profile.role === "admin" || profile.role === "editor";
    const canEdit = staff || (profile.role === "reporter" && item.status === "draft" && item.author_id === currentUserId);
    return `${staff ? `<button class="row-action" type="button" data-toggle="${item.id}">${item.status === "published" ? "খসড়ায় ফেরান" : "প্রকাশ করুন"}</button>` : ""}
      ${canEdit ? `<button class="row-action" type="button" data-edit="${item.id}">এডিট</button>` : ""}
      ${profile.role === "admin" ? `<button class="row-action danger" type="button" data-delete="${item.id}">মুছুন</button>` : ""}`;
  }

  function renderRecent() {
    document.querySelector("#recent-news").innerHTML = articles.slice(0, 6).map((a) =>
      `<tr><td>${escapeHtml(a.title)}</td><td>${escapeHtml(a.category)}</td><td>${a.status === "published" ? "প্রকাশিত" : "খসড়া"}</td><td>${new Date(a.updated_at).toLocaleString("bn-BD")}</td><td>${rowActions(a)}</td></tr>`).join("");
  }

  function renderTable() {
    const search = document.querySelector("#article-search").value.trim();
    const wanted = document.querySelector("#status-filter").value;
    const filtered = articles.filter((item) => item.title.toLowerCase().includes(search.toLowerCase()) && (!wanted || item.status === wanted));
    tableBody.innerHTML = filtered.map((item) => `
      <tr>
        <td>${escapeHtml(item.title)}</td>
        <td>${escapeHtml(item.category)}</td>
        <td><span class="status ${item.status}">${item.status === "published" ? "প্রকাশিত" : "খসড়া"}</span></td>
        <td>${new Date(item.updated_at).toLocaleDateString("bn-BD")}</td>
        <td>
          ${rowActions(item)}
        </td>
      </tr>
    `).join("");
  }

  document.querySelector("#article-search").addEventListener("input", renderTable);
  document.querySelector("#status-filter").addEventListener("change", renderTable);

  // One-click publish asks where the story should appear.
  function askPublish(question, item) {
    const box = document.createElement("dialog");
    box.innerHTML = `<form method="dialog" class="article-form"><p></p><label>হোমপেজে অবস্থান<select name="placement"><option value="">সাধারণ খবর</option><option value="lead">প্রধান (বড়) খবর</option><option value="top">শীর্ষ ৩ ফিচার</option></select></label><label><span><input name="breaking" type="checkbox" style="width:auto"> ব্রেকিং নিউজে দেখান</span></label><div class="form-actions"><button value="no" class="secondary">বাতিল</button><button value="yes">প্রকাশ করুন</button></div></form>`;
    box.querySelector("p").textContent = question;
    const form = box.querySelector("form");
    form.elements.placement.value = item.placement || "";
    form.elements.breaking.checked = !!item.breaking;
    document.body.append(box);
    box.showModal();
    return new Promise((resolve) => box.addEventListener("close", () => {
      resolve(box.returnValue === "yes" && { placement: form.elements.placement.value || null, breaking: form.elements.breaking.checked });
      box.remove();
    }));
  }

  async function toggleStatus(id, button) {
    const item = articles.find((a) => a.id === id);
    if (!item) return;
    const publish = item.status !== "published";
    const flagged = item.title.startsWith("⚠️");
    const question = !publish ? "সংবাদটি সাইট থেকে সরিয়ে খসড়ায় নেবেন?"
      : flagged ? "এই খসড়ায় সতর্কতা (⚠️) আছে। সূত্রের সাথে যাচাই করেছেন? প্রকাশ করবেন?"
      : "সংবাদটি প্রকাশ করবেন?";
    const choice = publish ? await askPublish(question, item) : confirm(question) && {};
    if (!choice) return;
    button.disabled = true;
    const now = new Date().toISOString();
    const payload = { status: publish ? "published" : "draft", published_at: publish ? now : null, updated_at: now, ...choice };
    if (publish && flagged) payload.title = item.title.replace(/^⚠️\s*/, "");
    const { error } = await client.from("articles").update(payload).eq("id", id).select("id").single();
    if (error) { alert(error.message); button.disabled = false; }
    else await loadArticles();
  }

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
    const mapping = { dashboard: "ড্যাশবোর্ড", articles: "সংবাদ তালিকা", create: "নতুন সংবাদ", inbox: "ইনবক্স", logs: "কার্যকলাপ লগ", users: "ব্যবহারকারী", pages: "পাতা সম্পাদনা" };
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
    form.removeAttribute("data-source-image");
  }

  async function onRowAction(event) {
    const editId = event.target.dataset.edit;
    const deleteId = event.target.dataset.delete;
    const toggleId = event.target.dataset.toggle;
    if (toggleId) await toggleStatus(toggleId, event.target);
    if (editId) await editArticle(editId);
    if (deleteId && confirm("এই সংবাদটি মুছে ফেলবেন?")) {
      const article = articles.find((item) => item.id === deleteId);
      const { error } = await client.from("articles").delete().eq("id", deleteId).select("id").single();
      if (error) alert(error.message);
      else {
        if (article?.image_url) await deleteStoredImage(article.image_url);
        await loadArticles();
      }
    }
  }
  tableBody.addEventListener("click", onRowAction);
  document.querySelector("#recent-news").addEventListener("click", onRowAction);

  async function editArticle(id) {
    const { data, error } = await client.from("articles").select("*").eq("id", id).single();
    if (error) return alert(error.message);
    if (profile.role === "reporter" && data.status !== "draft") {
      alert("রিপোর্টার প্রকাশিত সংবাদ এডিট করতে পারবেন না।");
      return;
    }
    if (profile.role === "reporter" && data.author_id !== currentUserId) {
      alert("এটি আপনার লেখা খসড়া নয়।");
      return;
    }
    resetArticleForm();
    document.querySelector("#article-id").value = data.id;
    document.querySelector("#title").value = data.title;
    document.querySelector("#category").value = data.category;
    document.querySelector("#status").value = data.status;
    document.querySelector("#excerpt").value = data.excerpt;
    document.querySelector("#district").value = data.district || "";
    document.querySelector("#placement").value = data.placement || "";
    document.querySelector("#reporter").value = data.reporter || "";
    document.querySelector("#breaking").checked = !!data.breaking;
    document.querySelector("#video").value = data.video_url || "";
    document.querySelector("#content").value = data.content;
    document.querySelector("#article-form").dataset.imagePath = getStoredImagePath(data.image_url);
    document.querySelector("#image-preview").innerHTML = data.image_url ? `<img src="${escapeAttribute((data.image_url.startsWith("assets/") ? "../" : "") + data.image_url)}" alt="">` : "";
    openView("create");
    showSourceImages(data.id);
  }

  // Photos from the original reports. They belong to the publisher, so one is used only if the editor chooses it.
  async function showSourceImages(articleId) {
    const { data } = await client.from("agent_sources").select("url,image_url,notes").eq("article_id", articleId).not("image_url", "is", null);
    if (document.querySelector("#article-id").value !== articleId) return;
    for (const source of data || []) {
      const isAi = source.url === source.image_url;
      const box = document.createElement("div");
      const img = document.createElement("img");
      img.src = source.image_url; img.alt = isAi ? "AI দিয়ে তৈরি ছবি" : "মূল খবরের ছবি"; img.referrerPolicy = "no-referrer";
      const link = document.createElement("a");
      link.href = source.url; link.target = "_blank"; link.rel = "noopener"; link.textContent = isAi ? "AI ছবি (ডিফল্ট)" : "মূল খবর দেখুন";
      const use = document.createElement("button");
      use.type = "button"; use.className = "row-action"; use.textContent = "এই ছবি ব্যবহার করুন";
      use.onclick = () => {
        if (!isAi && !confirm("ছবিটি মূল প্রকাশকের। ব্যবহারের অনুমতি বা অধিকার আছে?")) return;
        document.querySelector("#article-form").dataset.sourceImage = source.image_url;
        document.querySelector("#image").value = "";
        document.querySelector("#picked-preview")?.remove();
        document.querySelector("#picked-remove")?.remove();
        const content = document.querySelector("#content");
        const credit = isAi ? "প্রতীকী ছবি: AI দিয়ে তৈরি" : `ছবি: সংগৃহীত (${new URL(source.url).hostname})`;
        content.value = /^(প্রতীকী ছবি|ছবি: সংগৃহীত).*$/m.test(content.value) ? content.value.replace(/^(প্রতীকী ছবি|ছবি: সংগৃহীত).*$/m, credit) : `${content.value}\n\n${credit}`;
        document.querySelectorAll("#image-preview button").forEach((b) => { if (b.textContent.startsWith("বাছাই")) b.textContent = "এই ছবি ব্যবহার করুন"; });
        use.textContent = "বাছাই হয়েছে ✓ (সংরক্ষণ করুন)";
      };
      box.append(img, link, " ", use);
      if (isAi && source.notes) {
        const note = document.createElement("p");
        note.textContent = source.notes;
        box.append(note);
      }
      if (!isAi) { // look up where this picture was first published
        const find = document.createElement("button");
        find.type = "button"; find.className = "row-action"; find.textContent = "মূল ছবি খুঁজুন";
        find.onclick = () => window.open(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(source.image_url)}`, "_blank", "noopener,noreferrer");
        box.append(" ", find);
      }
      document.querySelector("#image-preview").append(box);
    }
  }

  // A copied image can be pasted (Ctrl+V) into the news form instead of choosing a file.
  document.addEventListener("paste", (event) => {
    const input = document.querySelector("#image");
    const file = [...(event.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
    if (!file || !input.offsetParent) return;
    event.preventDefault();
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change"));
  });
  document.querySelector("#image").addEventListener("change", (event) => {
    document.querySelector("#picked-preview")?.remove();
    document.querySelector("#picked-remove")?.remove();
    const file = event.target.files[0];
    if (!file) return;
    delete document.querySelector("#article-form").dataset.sourceImage; // the new file replaces any earlier choice
    document.querySelectorAll("#image-preview button").forEach((b) => { if (b.textContent.startsWith("বাছাই")) b.textContent = "এই ছবি ব্যবহার করুন"; });
    const img = document.createElement("img");
    img.id = "picked-preview"; img.alt = "বাছাই করা নতুন ছবি";
    const reader = new FileReader();
    reader.onload = () => { img.src = reader.result; };
    reader.readAsDataURL(file);
    const remove = document.createElement("button");
    remove.id = "picked-remove"; remove.type = "button"; remove.className = "row-action danger"; remove.textContent = "ছবি সরান";
    remove.onclick = () => {
      event.target.value = "";
      img.remove();
      remove.remove();
    };
    document.querySelector("#image-preview").prepend(img, remove);
  });

  document.querySelector("#article-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = "সংরক্ষণ হচ্ছে...";

    const title = document.querySelector("#title").value.trim();
    const id = document.querySelector("#article-id").value;
    let imageUrl = null;
    let uploadedPath = null;
    const picked = document.querySelector("#image").files[0];
    const imageFile = picked && await shrink(picked);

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
      district: document.querySelector("#district").value.trim() || null,
      video_url: document.querySelector("#video").value.trim() || null,
      placement: document.querySelector("#placement").value || null,
      reporter: document.querySelector("#reporter").value.trim() || null,
      breaking: document.querySelector("#breaking").checked,
      updated_at: new Date().toISOString()
    };
    const sourceImage = document.querySelector("#article-form").dataset.sourceImage;
    if (imageUrl) payload.image_url = imageUrl;
    else if (sourceImage) payload.image_url = sourceImage;

    let result;
    if (id) {
      const existing = articles.find((item) => item.id === id);
      if (status === "draft") payload.published_at = null;
      if (status === "published" && existing?.status !== "published") {
        payload.published_at = new Date().toISOString();
      }
      result = await client.from("articles").update(payload).eq("id", id).select("id").single();
      if (!result.error && imageUrl) {
        const oldPath = document.querySelector("#article-form").dataset.imagePath;
        if (oldPath) await client.storage.from("news-images").remove([oldPath]);
      }
    } else {
      payload.slug = makeSlug(title);
      payload.published_at = status === "published" ? new Date().toISOString() : null;
      payload.author_id = currentUserId;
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
    const base = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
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
