/* Supabase client-side integration for Ruma.
   The publishable key is intended for browser use; database access is protected by RLS. */
(() => {
  const SUPABASE_URL = "https://pgrwmnvbhznvohwcpcrx.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ASRuCCRKYQXzh00fgSnekw_fmcd2sMb";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const formatDate = (value) => value ? new Date(value + "T00:00:00").toLocaleDateString("id-ID", {
    day: "2-digit", month: "short", year: "numeric"
  }) : "—";
  const formatPrice = (value) => value ? "Rp " + Number(value).toLocaleString("id-ID") : "—";
  const normalizeDate = (value) => {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const match = String(value).match(/^(\d{1,2})\s+(\S+)\s+(\d{4})$/);
    const monthMap = { Jan:"01", Feb:"02", Mar:"03", Apr:"04", Mei:"05", Jun:"06", Jul:"07", Agu:"08", Sep:"09", Okt:"10", Nov:"11", Des:"12" };
    return match && monthMap[match[2]] ? `${match[3]}-${monthMap[match[2]]}-${match[1].padStart(2,"0")}` : null;
  };
  let user = null;
  let cloudAssets = [];
  let initializedFor = null;

  const css = document.createElement("style");
  css.textContent = `
    #rumaAuthGate{position:fixed;inset:0;z-index:20;background:#f6f7f4;display:grid;place-items:center;padding:20px}
    #rumaAuthGate[hidden]{display:none}
    .ruma-auth-card{width:min(420px,100%);background:#fff;border:1px solid #e8ece8;border-radius:18px;padding:28px;box-shadow:0 18px 55px #243d2d12}
    .ruma-auth-card h1{font:700 23px Manrope,sans-serif;margin:0 0 8px;color:#1c2924}
    .ruma-auth-card p{color:#7d8983;line-height:1.55;margin:0 0 20px}
    .ruma-auth-card label{display:block;font-weight:700;font-size:12px;margin-bottom:7px}
    .ruma-auth-card input{width:100%;height:44px;border:1px solid #e8ece8;border-radius:10px;padding:0 12px;margin-bottom:12px}
    #rumaAuthMessage{min-height:20px;font-size:12px;color:#a34e3d;margin:8px 0}
    #rumaAccountBar{display:flex;align-items:center;gap:9px;color:#68746e;font-size:11px}
    #rumaAccountBar button{border:1px solid #e8ece8;background:#fff;border-radius:9px;padding:8px 10px;color:#286b50;font-weight:700}
    .ruma-import-card{position:fixed;inset:0;z-index:15;background:#17251f70;display:grid;place-items:center;padding:20px}
    .ruma-import-card section{width:min(430px,100%);background:#fff;border-radius:17px;padding:24px;box-shadow:0 24px 80px #14251d35}
    .ruma-import-card h2{font:700 19px Manrope,sans-serif;margin:0 0 8px}
    .ruma-import-card p{font-size:13px;color:#68746e;line-height:1.5}
    .ruma-import-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:18px}
    .ruma-import-actions button{border-radius:10px;padding:10px 13px;font-weight:700}
  `;
  document.head.appendChild(css);

  const gate = document.createElement("div");
  gate.id = "rumaAuthGate";
  gate.innerHTML = `<form class="ruma-auth-card" id="rumaAuthForm">
    <h1>Masuk ke Ruma</h1>
    <p>Masuk dengan email dan password untuk melihat serta menyimpan aset rumah dengan aman.</p>
    <label for="rumaAuthEmail">Email</label>
    <input id="rumaAuthEmail" name="email" type="email" autocomplete="email" required placeholder="nama@email.com">
    <label for="rumaAuthPassword">Password</label>
    <input id="rumaAuthPassword" name="password" type="password" autocomplete="current-password" required minlength="8" placeholder="Minimal 8 karakter">
    <div id="rumaAuthMessage" role="status" aria-live="polite"></div>
    <button class="btn-primary" type="submit" style="width:100%">Masuk</button>
    <button id="rumaForgotPassword" type="button" style="width:100%;margin-top:10px;border:0;background:none;color:#286b50;font-weight:700;cursor:pointer">Lupa password?</button>
    <button id="rumaMagicLink" type="button" style="width:100%;margin-top:10px;border:0;background:none;color:#286b50;font-weight:700;cursor:pointer">Kirim tautan login sebagai gantinya</button>
  </form>`;
  document.body.appendChild(gate);

  const showMessage = (message, isError = true) => {
    const node = document.getElementById("rumaAuthMessage");
    if (node) {
      node.textContent = message;
      node.style.color = isError ? "#a34e3d" : "#286b50";
    }
  };
  const showGate = (show) => { gate.hidden = !show; };
  let recoveryUser = null;
  const showPasswordRecovery = () => {
    gate.innerHTML = `<form class="ruma-auth-card" id="rumaRecoveryForm">
      <h1>Buat password baru</h1>
      <p>Masukkan password baru untuk akun Ruma Anda.</p>
      <label for="rumaNewPassword">Password baru</label>
      <input id="rumaNewPassword" name="password" type="password" autocomplete="new-password" required minlength="8" placeholder="Minimal 8 karakter">
      <label for="rumaConfirmPassword">Ulangi password</label>
      <input id="rumaConfirmPassword" name="confirmPassword" type="password" autocomplete="new-password" required minlength="8" placeholder="Ulangi password baru">
      <div id="rumaAuthMessage" role="status" aria-live="polite"></div>
      <button class="btn-primary" type="submit" style="width:100%">Simpan password baru</button>
    </form>`;
    gate.hidden = false;
    document.getElementById("rumaRecoveryForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const password = String(values.get("password") || "");
      const confirmPassword = String(values.get("confirmPassword") || "");
      if (password.length < 8) { showMessage("Password minimal 8 karakter."); return; }
      if (password !== confirmPassword) { showMessage("Kedua password belum sama."); return; }
      showMessage("Menyimpan password baru…", false);
      const { error } = await client.auth.updateUser({ password });
      if (error) { showMessage("Password tidak dapat diperbarui: " + error.message); return; }
      showMessage("Password berhasil diperbarui.", false);
      if (recoveryUser) await startApp(recoveryUser);
    });
  };
  const getLegacyAssets = () => {
    try {
      const raw = localStorage.getItem("ruma-assets");
      if (raw) {
        const stored = JSON.parse(raw);
        return Array.isArray(stored) ? stored.map((asset) => ({
          ...asset,
          purchase_date: normalizeDate(asset.purchase_date || asset.date),
          purchase_price: asset.purchase_price ?? asset.price ?? null,
          status: asset.status || "Terawat",
          icon: asset.icon || "🏠"
        })) : [];
      }
    } catch (error) { console.warn("Could not read local Ruma assets", error); }
    return Array.from(document.querySelectorAll("#assetList .asset")).map((row) => {
      const columns = row.querySelectorAll(".date-col .col-value, .cost-col .col-value");
      const price = columns[1]?.textContent.replace(/\D/g, "");
      const dateText = columns[0]?.textContent.trim() || "";
      const name = row.querySelector(".asset-name")?.textContent.trim() || "";
      const brand = row.querySelector(".asset-meta")?.textContent.trim() || "";
      const status = row.querySelector(".status")?.textContent.trim() || "Terawat";
      const icon = row.querySelector(".asset-pic")?.textContent.trim() || "🏠";
      const monthMap = { Jan:"01", Feb:"02", Mar:"03", Apr:"04", Mei:"05", Jun:"06", Jul:"07", Agu:"08", Sep:"09", Okt:"10", Nov:"11", Des:"12" };
      const match = dateText.match(/^(\d{1,2})\s+(\S+)\s+(\d{4})$/);
      const purchase_date = match && monthMap[match[2]] ? `${match[3]}-${monthMap[match[2]]}-${match[1].padStart(2,"0")}` : null;
      return { name, brand, category: row.dataset.category || "Peralatan", purchase_date, purchase_price: Number(price) || null, status, icon };
    }).filter((asset) => asset.name);
  };

  const updateStats = () => {
    const values = document.querySelectorAll(".stat-val");
    if (values[0]) values[0].textContent = String(cloudAssets.length);
    if (values[1]) values[1].textContent = String(cloudAssets.filter((asset) => /servis|maintenance/i.test(asset.status || "")).length);
    if (values[2]) values[2].textContent = String(cloudAssets.filter((asset) => /garansi/i.test(asset.status || "")).length);
    if (values[3]) values[3].textContent = formatPrice(cloudAssets.reduce((sum, asset) => sum + Number(asset.purchase_price || 0), 0));
    const ring = document.querySelector(".ring-label");
    if (ring) ring.innerHTML = `${cloudAssets.length}<small>aset</small>`;
    const usageLegend = document.querySelectorAll(".legend b");
    if (usageLegend.length) {
      const now = new Date();
      const buckets = [0, 0, 0, 0];
      cloudAssets.forEach((asset) => {
        const start = asset.used_date || asset.purchase_date;
        if (!start) return;
        const years = (now - new Date(start + "T00:00:00")) / 31557600000;
        buckets[years < 1 ? 0 : years < 3 ? 1 : years < 5 ? 2 : 3]++;
      });
      usageLegend.forEach((node, i) => { node.textContent = String(buckets[i]); });
    }
  };

  const renderAssets = () => {
    const root = document.getElementById("assetList");
    if (!root) return;
    const query = (document.getElementById("search")?.value || "").toLowerCase();
    const category = document.getElementById("categoryFilter")?.value || "all";
    const visible = cloudAssets.filter((asset) => ((asset.name || "") + " " + (asset.brand || "") + " " + (asset.location || "")).toLowerCase().includes(query) &&
      (category === "all" || asset.category === category));
    root.innerHTML = visible.length ? visible.map((asset) => `<div class="asset">
      <div class="asset-pic">${escapeHtml(asset.icon || "🏠")}</div>
      <div><div class="asset-name">${escapeHtml(asset.name)}</div><div class="asset-meta">${escapeHtml([asset.brand, asset.location].filter(Boolean).join(" · ") || asset.category)}</div></div>
      <div class="date-col"><div class="col-label">TANGGAL BELI</div><div class="col-value">${formatDate(asset.purchase_date)}</div></div>
      <div class="cost-col"><div class="col-label">HARGA BELI</div><div class="col-value">${formatPrice(asset.purchase_price)}</div></div>
      <span class="status ${/servis|maintenance/i.test(asset.status || "") ? "due" : ""}"><i class="sdot"></i>${escapeHtml(asset.status || "Terawat")}</span>
      <button class="delete-asset" data-cloud-id="${escapeHtml(asset.id)}" aria-label="Hapus ${escapeHtml(asset.name)}">Hapus</button>
    </div>`).join("") : '<div class="empty">Belum ada aset tersimpan di Supabase.</div>';
    updateStats();
  };

  const loadAssets = async () => {
    const { data, error } = await client.from("assets").select("*").order("created_at", { ascending: false });
    if (error) {
      showGate(true);
      showMessage("Belum dapat membaca tabel assets. Jalankan supabase/schema.sql di SQL Editor lalu muat ulang. (" + error.message + ")");
      return;
    }
    cloudAssets = data || [];
    if (!cloudAssets.length) {
      const legacyAssets = getLegacyAssets();
      if (legacyAssets.length) {
        const shouldImport = window.confirm(`Belum ada data di Supabase. Impor ${legacyAssets.length} aset yang saat ini tampil di perangkat ini ke project Supabase?`);
        if (shouldImport) {
          const payload = legacyAssets.map((asset) => ({
            name: asset.name,
            brand: asset.brand || null,
            category: asset.category || "Peralatan",
            purchase_date: asset.purchase_date || null,
            purchase_price: asset.purchase_price || null,
            used_date: asset.used_date || null,
            location: asset.location || null,
            status: asset.status || "Terawat",
            icon: asset.icon || "🏠"
          }));
          const { error: insertError } = await client.from("assets").insert(payload);
          if (insertError) {
            showGate(true);
            showMessage("Impor gagal: " + insertError.message);
            return;
          }
          const result = await client.from("assets").select("*").order("created_at", { ascending: false });
          if (result.error) {
            showGate(true);
            showMessage("Data tersimpan, tetapi belum dapat dimuat: " + result.error.message);
            return;
          }
          cloudAssets = result.data || [];
        }
      }
    }
    renderAssets();
  };

  const updateAccountBar = () => {
    let bar = document.getElementById("rumaAccountBar");
    const target = document.querySelector(".top-right");
    if (!target || !user) return;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "rumaAccountBar";
      target.prepend(bar);
    }
    bar.innerHTML = `<span>${escapeHtml(user.email || "Akun tersambung")}</span><button type="button" id="rumaSetPassword">Atur password</button><button type="button" id="rumaSignOut">Keluar</button>`;
    document.getElementById("rumaSetPassword").onclick = async () => {
      const password = window.prompt("Buat password baru (minimal 8 karakter):");
      if (password === null) return;
      if (password.length < 8) { window.alert("Password minimal 8 karakter."); return; }
      const { error } = await client.auth.updateUser({ password });
      window.alert(error ? "Password tidak dapat diperbarui: " + error.message : "Password berhasil diatur. Berikutnya Anda dapat masuk dengan email dan password.");
    };
    document.getElementById("rumaSignOut").onclick = async () => {
      const { error } = await client.auth.signOut();
      if (error) window.alert("Gagal keluar: " + error.message);
    };
  };

  const startApp = async (nextUser) => {
    if (!nextUser || initializedFor === nextUser.id) return;
    initializedFor = nextUser.id;
    user = nextUser;
    showGate(false);
    updateAccountBar();
    await loadAssets();
  };

  document.getElementById("rumaAuthForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") || "").trim();
    const password = String(values.get("password") || "");
    showMessage("Memeriksa akun…", false);
    const { error } = await client.auth.signInWithPassword({ email, password });
    showMessage(error ? "Tidak dapat masuk: " + error.message : "Berhasil masuk.", !!error);
  });

  document.getElementById("rumaForgotPassword").addEventListener("click", async () => {
    const email = String(document.getElementById("rumaAuthEmail").value || "").trim();
    if (!email) { showMessage("Masukkan email terlebih dahulu."); return; }
    showMessage("Mengirim tautan reset password…", false);
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });
    showMessage(error ? "Tidak dapat mengirim tautan reset: " + error.message : "Tautan reset password sudah dikirim. Buka email di perangkat ini.", !!error);
  });

  document.getElementById("rumaMagicLink").addEventListener("click", async () => {
    const email = String(document.getElementById("rumaAuthEmail").value || "").trim();
    if (!email) { showMessage("Masukkan email terlebih dahulu."); return; }
    showMessage("Mengirim tautan login…", false);
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin }
    });
    showMessage(error ? "Tidak dapat mengirim tautan: " + error.message : "Tautan login sudah dikirim. Buka email Anda di perangkat ini.", !!error);
  });

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("#assetList [data-cloud-id]");
    if (!button || !user) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const asset = cloudAssets.find((entry) => entry.id === button.dataset.cloudId);
    if (!asset || !window.confirm("Hapus aset " + asset.name + "?")) return;
    const { error } = await client.from("assets").delete().eq("id", asset.id);
    if (error) window.alert("Aset tidak terhapus: " + error.message);
    else {
      cloudAssets = cloudAssets.filter((entry) => entry.id !== asset.id);
      renderAssets();
    }
  }, true);

  const assetForm = document.getElementById("assetForm");
  assetForm?.addEventListener("submit", async (event) => {
    if (!user) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const values = new FormData(assetForm);
    const category = values.get("category");
    const { data, error } = await client.from("assets").insert({
      name: values.get("name"),
      category,
      brand: values.get("brand") || null,
      purchase_date: values.get("date") || null,
      purchase_price: Number(values.get("price")) || null,
      used_date: values.get("used") || null,
      location: values.get("location") || null,
      status: "Terawat",
      icon: category === "Elektronik" ? "🔌" : category === "Furnitur" ? "🪑" : "🧰"
    }).select().single();
    if (error) {
      window.alert("Aset tidak tersimpan: " + error.message);
      return;
    }
    cloudAssets.unshift(data);
    assetForm.reset();
    document.getElementById("modal").classList.remove("open");
    renderAssets();
    const toast = document.getElementById("toast");
    toast.textContent = "Aset tersimpan di Supabase";
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2200);
  }, true);

  document.getElementById("search")?.addEventListener("input", renderAssets);
  document.getElementById("categoryFilter")?.addEventListener("change", renderAssets);

  const forceLogin = new URLSearchParams(window.location.search).has("login");

  client.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveryUser = session?.user || null;
      showPasswordRecovery();
      return;
    }
    if (forceLogin) {
      if (event === "SIGNED_OUT") showGate(true);
      return;
    }
    if (session?.user) void startApp(session.user);
    else if (event === "SIGNED_OUT") {
      user = null;
      initializedFor = null;
      cloudAssets = [];
      showGate(true);
    }
  });

  if (forceLogin) {
    showGate(true);
    client.auth.signOut().then(({ error }) => {
      if (error) showMessage("Tidak dapat mengakhiri sesi lama: " + error.message);
      else window.history.replaceState({}, "", window.location.pathname);
    });
  } else client.auth.getSession().then(({ data, error }) => {
    if (error) {
      showGate(true);
      showMessage("Sesi belum dapat dimuat: " + error.message);
    } else if (data.session?.user) {
      void startApp(data.session.user);
    } else {
      showGate(true);
    }
  });
})();
