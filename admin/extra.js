window.adminExtra = function (client, profile) {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const names = { login: "লগইন", logout: "লগআউট", create: "খসড়া তৈরি", publish: "প্রকাশ", unpublish: "প্রকাশ বন্ধ", edit: "সম্পাদনা", delete: "সংবাদ মুছেছেন", delete_message: "বার্তা মুছেছেন", user_change: "ব্যবহারকারী পরিবর্তন" };
  const admin = profile.role === "admin";
  const row = (x) => `<tr><td>${new Date(x.at).toLocaleString("bn-BD")}</td><td>${esc(x.user_name)}</td><td>${names[x.action] || esc(x.action)}</td><td>${esc(x.detail)}</td></tr>`;
  const failed = '<tr><td colspan="4">লোড করা যায়নি</td></tr>';

  async function logs() {
    let query = client.from("activity_log").select("*").order("at", { ascending: false }).limit(500);
    const who = $("#log-user").value, day = $("#log-date").value;
    if (who) query = query.eq("user_name", who);
    if (day) query = query.gte("at", new Date(`${day}T00:00`).toISOString()).lte("at", new Date(`${day}T23:59:59`).toISOString());
    const { data, error } = await query;
    $("#log-table").innerHTML = error ? failed : data.map(row).join("");
    const recent = await client.from("activity_log").select("*").order("at", { ascending: false }).limit(6);
    $("#recent-log").innerHTML = recent.error ? failed : recent.data.map(row).join("");
  }

  async function users() {
    const { data, error } = await client.rpc("admin_users");
    if (error) return;
    $("#user-table").innerHTML = data.map((u) => `<tr><td>${esc(u.full_name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${u.active ? "সক্রিয়" : "বন্ধ"}</td><td><button class="row-action" type="button" data-user="${esc(JSON.stringify(u))}">এডিট</button></td></tr>`).join("");
    const select = $("#log-user"), chosen = select.value;
    select.innerHTML = '<option value="">সব ব্যবহারকারী</option>' + data.map((u) => `<option>${esc(u.full_name)}</option>`).join("");
    select.value = chosen;
  }

  // Site pages: admins only (also enforced by the database).
  const save = $("#page-form button");
  async function page() {
    save.disabled = true;
    const { data, error } = await client.from("site_pages").select("title,body").eq("slug", $("#page-slug").value).single();
    $("#page-title").value = data?.title || "";
    $("#page-body").value = data?.body || "";
    save.disabled = !!error;
    if (error) alert(error.message);
  }
  $('[data-view="pages"]').hidden = !admin;
  if (admin) {
    $('[data-view="pages"]').addEventListener("click", page);
    $("#page-slug").addEventListener("change", page);
    $("#page-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      save.disabled = true;
      const { error } = await client.from("site_pages").update({ title: $("#page-title").value.trim(), body: $("#page-body").value.trim(), updated_at: new Date().toISOString() }).eq("slug", $("#page-slug").value).select("slug").single();
      save.disabled = false;
      alert(error ? error.message : "সংরক্ষণ হয়েছে।");
    });
  }

  $("#log-user").hidden = !admin;
  $('[data-view="users"]').hidden = !admin;
  $('[data-view="logs"]').addEventListener("click", logs);
  $('[data-view="dashboard"]').addEventListener("click", logs);
  $("#log-user").onchange = $("#log-date").onchange = logs;
  if (admin) {
    users();
    $("#user-table").addEventListener("click", (e) => {
      if (!e.target.dataset.user) return;
      const u = JSON.parse(e.target.dataset.user);
      $("#u-email").value = u.email; $("#u-name").value = u.full_name; $("#u-role").value = u.role; $("#u-active").value = String(u.active);
    });
    $("#user-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const { error } = await client.rpc("admin_set_user", { p_email: $("#u-email").value.trim(), p_name: $("#u-name").value.trim(), p_role: $("#u-role").value, p_active: $("#u-active").value === "true" });
      const text = { no_such_user: "আগে Supabase-এ এই ইমেইলে ব্যবহারকারী তৈরি করুন।", cannot_change_self: "নিজের অনুমতি নিজে পরিবর্তন করা যাবে না।" };
      alert(error ? text[error.message] || error.message : "সংরক্ষণ হয়েছে।");
      if (!error) { e.target.reset(); users(); }
    });
  }
  logs();

  // Sign out after 30 idle minutes.
  let timer;
  const reset = () => { clearTimeout(timer); timer = setTimeout(() => $("#logout").click(), 30 * 60 * 1000); };
  ["click", "keydown", "mousemove", "touchstart"].forEach((n) => addEventListener(n, reset, { passive: true }));
  reset();
};
