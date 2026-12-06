
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

// =====================================================
// OJT MINETRACK V2.0
// PERSETUJUAN PENDAFTARAN MENTOR
// ADMIN ONLY — LIGHT / DARK MODE
// =====================================================

function Icon({ name, size = 20 }) {
  const paths = {
    user: <><circle cx="12" cy="8" r="4"/><path d="M4 22v-2a8 8 0 0 1 16 0v2"/></>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>,
    moon: <path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>,
    tools: <path d="m14 6 4-4 4 4-4 4-4-1-9 12-3-3 12-9z"/>,
    home: <path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8" />,
    users: <><circle cx="9" cy="8" r="3" /><path d="M2 20v-2a7 7 0 0 1 14 0v2M17 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 4 6" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
    chart: <path d="M3 21h18M6 17v-5M12 17V7M18 17V3" />,
    file: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
    check: <path d="m4 12 5 5L20 6" />,
    shield: <><path d="m12 2 9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6z" /><path d="m8 12 3 3 5-6" /></>,
    run: <><circle cx="15" cy="4" r="2" /><path d="m7 21 4-6 2-4-4-2-3 3M11 15l6 2 3 4M13 11l4-2 3 1" /></>,
    training: <path d="M3 9v6M21 9v6M6 7v10M18 7v10M6 12h12" />,
    message: <path d="M4 4h16v12H9l-5 4V4Z" />,
    compass: <><circle cx="12" cy="12" r="9" /><path d="m15 9-2 5-4 1 2-5 4-1Z" /></>,
    warning: <><path d="m12 3 10 18H2L12 3Z" /><path d="M12 9v5M12 18h.01" /></>,
    clipboard: <><rect x="5" y="5" width="14" height="16" rx="2" /><path d="M9 3h6v5H9zM9 13h6M9 17h5" /></>,
    book: <><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22.5z" /><path d="M4 4.5v18M8 6h8M8 10h8" /></>,
    refresh: <path d="M20 11a8 8 0 0 0-14-5L3 9M3 3v6h6M4 13a8 8 0 0 0 14 5l3-3" />,
    logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="M5 5l14 14M19 5 5 19" />,
    arrow: <path d="M19 12H5m7-7-7 7 7 7" />,
  };

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name] || paths.check}
    </svg>
  );
}

function dateText(value) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Makassar",
  });
}

export default function PersetujuanMentorPage() {
  const router = useRouter();

  const [admin, setAdmin] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("pending");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isAdmin=Boolean(admin), accountName=admin?.full_name||"Administrator", accountRole="Administrator";
  const [menuOpen,setMenuOpen]=useState(false),[loggingOut,setLoggingOut]=useState(false);
  const [theme, setTheme] = useState("dark");
  const [profileOpen, setProfileOpen] = useState(false);
  const [maintenanceConfirm, setMaintenanceConfirm] = useState(false);
  const [maintenance, setMaintenance] = useState(null);
  const [maintenanceSaving, setMaintenanceSaving] = useState(false);
  const navigate = path => { setMenuOpen(false); router.push(path); };
  useEffect(() => {
    const sync = () => setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
    sync(); const observer = new MutationObserver(sync);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
    return () => observer.disconnect();
  }, []);
  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme",next);
    document.documentElement.style.colorScheme=next;
    try { localStorage.setItem("ojt-minetrack-theme",next); } catch {}
    setTheme(next);
  }
  useEffect(() => {
    if (!isAdmin) return;
    let active=true;
    async function read() { const {data,error}=await supabase.from("app_settings").select("maintenance_mode").eq("id",1).maybeSingle(); if(active) setMaintenance(!error && typeof data?.maintenance_mode === "boolean" ? data.maintenance_mode : null); }
    read(); const timer=setInterval(read,60000); return ()=>{active=false;clearInterval(timer);};
  },[isAdmin]);
  useEffect(()=>{const close=e=>{if(e.key==="Escape"){setProfileOpen(false);setMaintenanceConfirm(false);}};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);},[]);
  async function toggleMaintenance() {
    if(!isAdmin || maintenanceSaving || typeof maintenance!=="boolean") return;
    const next=!maintenance; setMaintenanceSaving(true);setMaintenanceConfirm(false);setError("");
    try {
      const {data: auth,error: authError}=await supabase.auth.getUser();
      if(authError || !admin?.id || auth?.user?.id!==admin.id) throw new Error("Sesi berubah. Login kembali.");
      const {data: currentProfile,error: roleError}=await supabase.from("profiles").select("role").eq("id",admin.id).maybeSingle();
      if(roleError || currentProfile?.role!=="admin") throw new Error("Akses admin tidak valid.");
      const {data,error}=await supabase.from("app_settings").update({maintenance_mode:next}).eq("id",1).eq("maintenance_mode",maintenance).select("maintenance_mode").maybeSingle();
      if(error) throw error; if(data?.maintenance_mode!==next) throw new Error("Status berubah atau izin ditolak. Refresh halaman."); setMaintenance(next);
    } catch(err){setError(err.message);setMaintenance(null);} finally {setMaintenanceSaving(false);}
  }
  async function logout(){setLoggingOut(true);try{const {error}=await supabase.auth.signOut();if(error)throw error;router.replace("/login");}catch(e){setError(e.message);setLoggingOut(false);}}
  async function verifyAdmin() {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new Error("Silakan login terlebih dahulu.");
    }

    const { data, error: profileError } =
      await supabase
        .from("profiles")
        .select("id,full_name,role")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError) throw profileError;

    if (String(data?.role || "").toLowerCase() !== "admin") {
      throw new Error("Halaman ini khusus Administrator.");
    }

    return {...data,email:user.email};
  }

  async function fetchRequests() {
    const { data, error: fetchError } =
      await supabase
        .from("mentor_registration_requests")
        .select(
          "id,user_id,full_name,email,department," +
          "site,status,created_at,reviewed_at"
        )
        .order("created_at", { ascending: false });

    if (fetchError) throw fetchError;

    return data || [];
  }

  useEffect(() => {
    let active = true;

    async function initialize() {
      setLoading(true);
      setError("");

      try {
        const profile = await verifyAdmin();
        const result = await fetchRequests();

        if (!active) return;

        setAdmin(profile);
        setRows(result);
      } catch (err) {
        if (active) {
          setError(
            err?.message || "Gagal memuat pengajuan Mentor."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, []);

  async function refresh() {
    if (refreshing || busyId) return;

    setRefreshing(true);
    setError("");
    setMessage("");

    try {
      await verifyAdmin();
      const result = await fetchRequests();
      setRows(result);
    } catch (err) {
      setError(err?.message || "Refresh gagal.");
    } finally {
      setRefreshing(false);
    }
  }

  async function review(item, decision) {
    if (busyId || !admin) return;

    const label =
      decision === "approved" ? "setujui" : "tolak";

    if (
      !window.confirm(
        `Yakin ingin ${label} pengajuan Mentor ` +
        `${item.full_name}?`
      )
    ) {
      return;
    }

    setBusyId(item.id);
    setError("");
    setMessage("");

    try {
      await verifyAdmin();

      const { error: reviewError } =
        await supabase.rpc(
          "review_mentor_application",
          {
            p_request_id: item.id,
            p_decision: decision,
          }
        );

      if (reviewError) throw reviewError;

      const result = await fetchRequests();
      setRows(result);

      setMessage(
        decision === "approved"
          ? `Akun ${item.full_name} disetujui sebagai Mentor.`
          : `Pengajuan ${item.full_name} ditolak.`
      );
    } catch (err) {
      setError(
        err?.message || "Gagal memproses pengajuan."
      );
    } finally {
      setBusyId(null);
    }
  }

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return rows.filter(item => {
      const matchesFilter =
        filter === "all" || item.status === filter;

      const matchesSearch = [
        item.full_name,
        item.email,
        item.department,
        item.site,
      ]
        .join(" ")
        .toLowerCase()
        .includes(keyword);

      return matchesFilter && matchesSearch;
    });
  }, [rows, search, filter]);

  const pending = rows.filter(
    item => item.status === "pending"
  ).length;

  const approved = rows.filter(
    item => item.status === "approved"
  ).length;

  const rejected = rows.filter(
    item => item.status === "rejected"
  ).length;

  return (
    <main className={"amr-root"+(isAdmin?" amr-authorized":"")}>
      <style>{css}</style>

{admin && profileOpen && <div className="vk-dialog-backdrop" onClick={()=>setProfileOpen(false)}><section className="vk-dialog" role="dialog" aria-modal="true" aria-label="Profil Akun" onClick={e=>e.stopPropagation()}><h2>Profil Akun</h2><p>{accountName}</p><p>{admin?.email || "—"}</p><p>{accountRole}</p><button autoFocus onClick={()=>setProfileOpen(false)}>Tutup</button></section></div>}
      {isAdmin && maintenanceConfirm && <div className="vk-dialog-backdrop" onClick={()=>setMaintenanceConfirm(false)}><section className="vk-dialog" role="dialog" aria-modal="true" aria-label="Konfirmasi Maintenance" onClick={e=>e.stopPropagation()}><h2>{maintenance ? "Nonaktifkan" : "Aktifkan"} Maintenance?</h2><p>Perubahan berlaku untuk sistem OJT sesuai kebijakan akses.</p><button autoFocus onClick={()=>setMaintenanceConfirm(false)}>Batal</button> <button onClick={toggleMaintenance}>Konfirmasi</button></section></div>}{menuOpen&&<button className="vk-overlay-side" onClick={()=>setMenuOpen(false)} aria-label="Tutup sidebar"/>}
      {isAdmin && (<aside className={`vkerg-sidebar ${menuOpen ? "open" : ""}`}>
          <div>
            <div className="vkerg-brand">
              <div className="vkerg-brand-title">OJT <span>MineTrack</span><small> v2.0</small></div>
              <p>Emergency Response Group<br />PT Berau Coal</p>
            </div>
          <nav className="vkerg-nav" aria-label="Navigasi Mentor dan Admin">
            <div className="vkerg-nav-group">
              <div className="vkerg-nav-label">UTAMA</div>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => {
                  navigate("/");
                }}
              >
                <Icon name="home" size={19} />
                <span>Dashboard {isAdmin ? "Admin" : "Mentor"}</span>
              </button>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => {
                  navigate("/#jadwal-kegiatan");
                }}
              >
                <Icon name="calendar" size={19} />
                <span>Jadwal Kegiatan Mingguan</span>
              </button>
            </div>
            <div className="vkerg-nav-group">
              <div className="vkerg-nav-label">MONITORING OJT</div>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => navigate("/mentor/monitoring-peserta")}
              >
                <Icon name="chart" size={19} />
                <span>Monitoring Kegiatan</span>
              </button>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => navigate("/mentor/monitoring-penilaian")}
              >
                <Icon name="file" size={19} />
                <span>Monitoring Penilaian</span>
              </button>
            </div>
            <div className="vkerg-nav-group">
              <div className="vkerg-nav-label">VERIFIKASI</div>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => navigate("/mentor/verifikasi-kegiatan")}
              >
                <Icon name="shield" size={19} />
                <span>Verifikasi Kegiatan</span>
              </button>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => navigate("/mentor/verifikasi-lisensi-kompetensi")}
              >
                <Icon name="shield" size={19} />
                <span>Verifikasi Lisensi &amp; Kompetensi</span>
              </button>
            </div>
            <div className="vkerg-nav-group">
              <div className="vkerg-nav-label">MANAJEMEN PESERTA</div>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => {
                  navigate("/#daftar-peserta");
                }}
              >
                <Icon name="users" size={19} />
                <span>Peserta OJT</span>
              </button>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => navigate("/mentor/daftar-peserta")}
              >
                <Icon name="file" size={19} />
                <span>Pendaftaran Peserta</span>
              </button>
              <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => navigate("/mentor/persetujuan-peserta")}
              >
                <Icon name="check" size={19} />
                <span>Persetujuan Peserta</span>
              </button>
              {isAdmin && (
<button
                  type="button"
                  className="vkerg-nav-item active" aria-current="page"
                  onClick={() => setMenuOpen(false)}
                >
                  <Icon name="check" size={19} />
                  <span>Persetujuan Mentor</span>
                </button>
              )}
            </div>
          </nav>
        </div>

        <div className="vkerg-sidebar-bottom">
          <div className="vkerg-nav-label">PENGATURAN AKUN</div>
          <button type="button" className="vkerg-user" disabled={!admin} onClick={() => { setMenuOpen(false); setProfileOpen(true); }}>
            <Icon name="user" size={19} />
            <div><strong>Profil Akun</strong><small>{accountName} · {accountRole}</small></div>
          </button>
          <button type="button" className="vkerg-nav-item" onClick={toggleTheme}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={19} />
            <span>{theme === "dark" ? "Mode Terang" : "Mode Gelap"}</span>
          </button>
          {isAdmin && <button type="button" className="vkerg-nav-item" onClick={() => { setMenuOpen(false); setMaintenanceConfirm(true); }}
            disabled={maintenanceSaving || refreshing || typeof maintenance !== "boolean"}
            aria-pressed={maintenance === true}>
            <Icon name="tools" size={19} />
            <span>{maintenanceSaving ? "Menyimpan..." : maintenance === true ? "Maintenance: ON" : maintenance === false ? "Maintenance: OFF" : "Maintenance: —"}</span>
          </button>}
          <button
            type="button"
            className="vkerg-nav-item"
            onClick={() => { setMenuOpen(false); refresh(); }}
            disabled={refreshing || loading || Boolean(busyId)}
          >
            <Icon name="refresh" size={19} />
            <span>
              {refreshing
                ? "Memperbarui..."
                : "Refresh Data"}
            </span>
          </button>

          <button
            type="button"
            className="vkerg-nav-item"
            onClick={logout}
            disabled={loggingOut || Boolean(busyId)}
          >
            <Icon name="logout" size={19} />
            <span>
              {loggingOut
                ? "Sedang Keluar..."
                : "Keluar Akun"}
            </span>
          </button>
        </div>
        <div className="vkerg-erg-footer"><strong>ERG</strong><span>Emergency Response Group<br />PT Berau Coal</span></div>
        </aside>)}
      {isAdmin && <div className="amr-mobile-head"><strong>OJT MineTrack</strong><button onClick={()=>setMenuOpen(true)} aria-label="Buka sidebar"><Icon name="menu"/></button></div>}
      <div className="amr-container">
        <div className="amr-heading">
          <div>
            <small>
              EMERGENCY RESPONSE GROUP · PT BERAU COAL
            </small>
            <h1>Persetujuan Mentor OJT</h1>
            <p>
              Pengelolaan pengajuan akun Mentor baru.
            </p>
          </div>

          {admin && (
            <button type="button" className="amr-admin" onClick={()=>setProfileOpen(true)}>
              {admin.full_name || "Administrator"}
            </button>
          )}
        </div>

        {error && (
          <div className="amr-error" role="alert">
            {error}
          </div>
        )}

        {message && (
          <div className="amr-success" role="status">
            ✓ {message}
          </div>
        )}

        {loading ? (
          <section className="amr-panel">
            Memuat data pengajuan Mentor...
          </section>
        ) : !admin ? (
          <section className="amr-panel">
            Akses Administrator diperlukan.
          </section>
        ) : (
          <>
            <div className="amr-stats">
              <div>
                <span>Menunggu Persetujuan</span>
                <strong>{pending}</strong>
              </div>

              <div>
                <span>Disetujui</span>
                <strong>{approved}</strong>
              </div>

              <div>
                <span>Ditolak</span>
                <strong>{rejected}</strong>
              </div>
            </div>

            <section className="amr-panel">
              <div className="amr-toolbar">
                <h2>Daftar Pengajuan Mentor</h2>

                <button
                  type="button"
                  onClick={refresh}
                  disabled={refreshing || Boolean(busyId)}
                >
                  {refreshing ? "Memuat..." : "↻ Refresh"}
                </button>
              </div>

              <div className="amr-filters">
                <input
                  type="search"
                  placeholder="Cari nama atau email..."
                  value={search}
                  onChange={event =>
                    setSearch(event.target.value)
                  }
                />

                <select
                  value={filter}
                  onChange={event =>
                    setFilter(event.target.value)
                  }
                >
                  <option value="pending">
                    Menunggu Persetujuan
                  </option>
                  <option value="approved">
                    Disetujui
                  </option>
                  <option value="rejected">
                    Ditolak
                  </option>
                  <option value="all">
                    Semua Pengajuan
                  </option>
                </select>
              </div>

              <div className="amr-list">
                {filtered.map(item => (
                  <article
                    className="amr-card"
                    key={item.id}
                  >
                    <div className="amr-card-heading">
                      <div>
                        <strong>{item.full_name}</strong>
                        <small>{item.email}</small>
                      </div>

                      <span
                        className={`amr-status ${item.status}`}
                      >
                        {item.status === "pending"
                          ? "Menunggu"
                          : item.status === "approved"
                          ? "Disetujui"
                          : "Ditolak"}
                      </span>
                    </div>

                    <div className="amr-detail">
                      <div>
                        <small>Departemen</small>
                        <strong>
                          {item.department || "—"}
                        </strong>
                      </div>

                      <div>
                        <small>Site</small>
                        <strong>{item.site || "—"}</strong>
                      </div>

                      <div>
                        <small>Tanggal Pengajuan</small>
                        <strong>
                          {dateText(item.created_at)}
                        </strong>
                      </div>
                    </div>

                    {item.status === "pending" && (
                      <div className="amr-actions">
                        <button
                          type="button"
                          className="approve"
                          disabled={Boolean(busyId)}
                          onClick={() =>
                            review(item, "approved")
                          }
                        >
                          {busyId === item.id
                            ? "Memproses..."
                            : "✓ Setujui"}
                        </button>

                        <button
                          type="button"
                          className="reject"
                          disabled={Boolean(busyId)}
                          onClick={() =>
                            review(item, "rejected")
                          }
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </article>
                ))}

                {!filtered.length && (
                  <div className="amr-empty">
                    Belum ada pengajuan sesuai filter.
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

const css = `
.amr-root {
  --amr-bg: #f1f6f5;
  --amr-card: #ffffff;
  --amr-text: #18362e;
  --amr-muted: #71877e;
  --amr-border: #dde9e3;
  --amr-soft: #f5faf7;
  min-height: 100vh;
  background: var(--amr-bg);
  color: var(--amr-text);
  font-family: Arial, Helvetica, sans-serif;
}

html[data-theme="dark"] .amr-root {
  color-scheme: dark;
  --amr-bg: #0d171b;
  --amr-card: #17272b;
  --amr-text: #e9f5ef;
  --amr-muted: #a5bbb8;
  --amr-border: #30484b;
  --amr-soft: #203438;
}

.amr-root * {
  box-sizing: border-box;
}

.amr-header {
  background: #081f1d;
  color: #ffffff;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 17px 25px;
  gap: 12px;
}

.amr-header strong {
  font-size: 22px;
}

.amr-header strong span {
  color: #51d5a0;
}

.amr-header button {
  background: #ffffff15;
  color: #ffffff;
  border: 1px solid #ffffff30;
  border-radius: 9px;
  padding: 10px;
  cursor: pointer;
}

.amr-container {
  max-width: 1200px;
  padding: 24px;
  margin: auto;
}

.amr-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
}

.amr-heading small {
  color: #1ca578;
  font-size: 10px;
  font-weight: 800;
}

.amr-heading h1 {
  margin: 10px 0;
  font-size: 27px;
}

.amr-heading p {
  color: var(--amr-muted);
  font-size: 13px;
}

.amr-admin {
  font-size: 12px;
  padding: 11px;
  border-radius: 10px;
  background: var(--amr-soft);
}

.amr-stats {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 12px;
  margin-bottom: 18px;
}

.amr-stats > div {
  padding: 19px;
  background: var(--amr-card);
  border: 1px solid var(--amr-border);
  border-radius: 13px;
}

.amr-stats span,
.amr-stats strong {
  display: block;
}

.amr-stats span {
  color: var(--amr-muted);
  font-size: 11px;
}

.amr-stats strong {
  font-size: 29px;
  margin-top: 9px;
  color: #21ad80;
}

.amr-panel {
  padding: 21px;
  border-radius: 15px;
  background: var(--amr-card);
  border: 1px solid var(--amr-border);
}

.amr-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.amr-toolbar h2 {
  margin: 0;
  font-size: 18px;
}

.amr-toolbar button,
.amr-filters input,
.amr-filters select {
  border: 1px solid var(--amr-border);
  border-radius: 9px;
  padding: 11px;
  background: var(--amr-soft);
  color: var(--amr-text);
  font: inherit;
  font-size: 12px;
}

.amr-toolbar button {
  cursor: pointer;
}

.amr-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  margin-bottom: 18px;
}

.amr-filters input {
  flex: 1 1 220px;
  min-width: 0;
}

.amr-filters select {
  flex: 0 1 240px;
  min-width: 0;
}

.amr-list {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 12px;
}

.amr-card {
  min-width: 0;
  padding: 17px;
  border: 1px solid var(--amr-border);
  border-radius: 12px;
  background: var(--amr-soft);
}

.amr-card-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 18px;
}

.amr-card-heading strong,
.amr-card-heading small {
  display: block;
  overflow-wrap: anywhere;
}

.amr-card-heading strong {
  font-size: 14px;
}

.amr-card-heading small {
  font-size: 11px;
  color: var(--amr-muted);
  margin-top: 6px;
}

.amr-status {
  flex-shrink: 0;
  padding: 7px 9px;
  border-radius: 20px;
  font-size: 10px;
  font-weight: 800;
}

.amr-status.pending {
  background: #fff2d8;
  color: #956218;
}

.amr-status.approved {
  background: #dff8e9;
  color: #087d57;
}

.amr-status.rejected {
  background: #ffe4e6;
  color: #b91c1c;
}

.amr-detail {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 10px;
  margin-bottom: 14px;
}

.amr-detail small,
.amr-detail strong {
  display: block;
  overflow-wrap: anywhere;
}

.amr-detail small {
  color: var(--amr-muted);
  font-size: 10px;
  margin-bottom: 6px;
}

.amr-detail strong {
  font-size: 11px;
}

.amr-actions {
  display: flex;
  gap: 9px;
  border-top: 1px solid var(--amr-border);
  padding-top: 14px;
}

.amr-actions button {
  flex: 1;
  border: 0;
  padding: 12px;
  border-radius: 9px;
  font-weight: 800;
  font-size: 12px;
  cursor: pointer;
}

.amr-actions button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.amr-actions .approve {
  background: #078b61;
  color: #ffffff;
}

.amr-actions .reject {
  background: #dd4048;
  color: #ffffff;
}

.amr-empty {
  grid-column: 1 / -1;
  padding: 30px;
  text-align: center;
  color: var(--amr-muted);
  font-size: 12px;
}

.amr-error,
.amr-success {
  margin: 15px 0;
  padding: 13px;
  border-radius: 10px;
  font-size: 12px;
}

.amr-error {
  background: #ffe4e6;
  color: #b91c1c;
}

.amr-success {
  background: #dcfce7;
  color: #087d57;
}

@media(max-width:750px) {
  .amr-list {
    grid-template-columns: 1fr;
  }

  .amr-container {
    padding: 12px;
  }

  .amr-heading h1 {
    font-size: 22px;
  }

  .amr-stats {
    gap: 7px;
  }

  .amr-stats > div {
    padding: 12px;
  }

  .amr-stats strong {
    font-size: 24px;
  }

  .amr-detail {
    grid-template-columns: 1fr 1fr;
  }

  .amr-panel {
    padding: 14px;
  }
}

.vkerg-sidebar{position:fixed;top:0;bottom:0;left:0;z-index:50;width:255px;padding:20px 14px 15px;display:flex;flex-direction:column;justify-content:space-between;overflow-y:auto;color:#fff;background:linear-gradient(170deg,#063c32 0%,#042e29 55%,#03231f 100%);box-shadow:5px 0 22px rgba(0,0,0,.1)}
html[data-theme="dark"] .vkerg-sidebar{background:linear-gradient(170deg,#0b2a26,#071d1b 60%,#061514)}
.vkerg-brand{padding:12px 10px 22px;margin-bottom:9px;border-bottom:1px solid #ffffff25}.vkerg-brand-title{color:#fff;font-size:23px;font-weight:900;letter-spacing:-.7px;white-space:nowrap}.vkerg-brand-title span{color:#48dfa7}.vkerg-brand-title small{color:#b8dbce;font-size:10px;letter-spacing:0}.vkerg-brand p{margin:9px 0 0;color:#c0ddd0;font-size:11px;line-height:1.7}
.vkerg-nav{display:grid;gap:5px}.vkerg-nav-group{padding:8px 0 17px;margin-bottom:12px;border-bottom:1px solid #ffffff25}.vkerg-nav-label{padding:7px 9px 11px;color:#8acbb3;font-size:10px;font-weight:900;letter-spacing:1.2px}.vkerg-nav-item{width:100%;min-height:43px;display:flex;align-items:center;gap:11px;padding:10px;border:0;border-radius:9px;background:transparent;color:#d6e8e0;text-align:left;font-size:12px;font-weight:700}.vkerg-nav-item:hover,.vkerg-nav-item.active{background:#0b9868;color:#fff}.vkerg-nav-item.active{box-shadow:inset 0 0 0 1px #39c891}.vkerg-sidebar-bottom{display:grid;gap:6px}.vkerg-user{display:flex;align-items:center;gap:10px;margin:0 0 7px;padding:12px;border:1px solid #ffffff22;border-radius:11px;background:#ffffff0c}.vkerg-user>span,.vkerg-account>span{width:40px;height:40px;display:grid;place-items:center;flex:none;border-radius:50%;background:#d7f4e5;color:#07583e;font-weight:900}.vkerg-user strong,.vkerg-user small,.vkerg-account strong,.vkerg-account small{display:block}.vkerg-user strong,.vkerg-account strong{font-size:12px;color:#fff}.vkerg-user small,.vkerg-account small{font-size:10px;color:#c0d9ce}

.amr-root .vkerg-sidebar,html[data-theme="dark"] .amr-root .vkerg-sidebar{background-color:#092d28;background-image:linear-gradient(180deg,#092d28 0%,#092d28 48%,rgba(9,45,40,.94) 65%,rgba(4,35,30,.48) 100%),url("/background-erg.png.PNG");background-position:center,bottom center;background-size:cover,auto 46%;background-repeat:no-repeat;justify-content:flex-start;scrollbar-width:thin}
.amr-root .vkerg-nav-group{padding:8px 0 10px;margin-bottom:0}.amr-root .vkerg-nav-label{color:#e5c46c;font-size:10px;letter-spacing:1.2px}.amr-root .vkerg-nav-item{min-height:40px;padding:8px 10px;font-size:12px;line-height:1.4;gap:10px}.amr-root .vkerg-nav-item svg{flex-shrink:0}.amr-root .vkerg-nav-item.active{background:linear-gradient(100deg,#008954,#00a76a)}.amr-root .vkerg-sidebar-bottom{margin-top:8px;padding-top:8px}.amr-root .vkerg-user{width:100%;text-align:left;color:#e5f6ed;background:transparent;border:0;padding:8px 10px;margin-bottom:3px}.vkerg-user:hover{background:#ffffff16}.vkerg-user svg{flex-shrink:0}.vkerg-erg-footer{margin-top:auto;padding:42px 8px 12px;display:flex;align-items:center;gap:10px;color:white}.vkerg-erg-footer strong{font-size:29px;font-style:italic;color:#f4cc57}.vkerg-erg-footer span{font-size:10px;line-height:1.5;border-left:1px solid #ffffff55;padding-left:10px}
.vk-dialog-backdrop{position:fixed;inset:0;z-index:1000;background:#0009;display:grid;place-items:center;padding:20px}.vk-dialog{width:min(420px,100%);padding:20px;border:1px solid var(--amr-border);border-radius:14px;background:var(--amr-card);color:var(--amr-text);display:grid;gap:10px;max-height:90vh;overflow:auto}.vk-dialog h2,.vk-dialog p{margin:0}.vk-dialog button{padding:10px;border:1px solid var(--amr-border);border-radius:8px;background:var(--amr-soft);color:var(--amr-text)}

@media(max-width:760px){.vkerg-sidebar{width:275px;transform:translateX(-105%);transition:transform .2s ease;z-index:55}.vkerg-sidebar.open{transform:translateX(0)}}

.vk-account{border:0;background:transparent;text-align:left;color:inherit;padding:0}

@media (min-width:761px) and (max-width:900px){.vkerg-sidebar{width:235px}}
.amr-authorized{padding-left:255px}.amr-root button{cursor:pointer}.amr-root button:disabled{opacity:.5;cursor:not-allowed}.amr-mobile-head,.vk-overlay-side{display:none}.amr-heading{padding:24px;border-radius:15px;color:#fff;background:linear-gradient(100deg,rgba(4,35,30,.96),rgba(9,45,40,.65)),url("/background-erg.png.PNG") center/cover}.amr-heading small{color:#f4cc57}.amr-heading p{color:#d6e8e0}.amr-admin{border:1px solid #ffffff44;background:#ffffff18;color:#fff}.amr-root .vkerg-user small{overflow-wrap:anywhere}.amr-root .vkerg-user>div{min-width:0}
@media(min-width:761px) and (max-width:900px){.amr-authorized{padding-left:235px}.amr-list{grid-template-columns:1fr}}
@media(max-width:760px){.amr-authorized{padding-left:0}.amr-mobile-head{display:flex;justify-content:space-between;align-items:center;padding:12px;background:#092d28;color:white}.amr-mobile-head button{background:transparent;border:0;color:white}.vk-overlay-side{display:block;position:fixed;inset:0;z-index:54;width:100%;height:100%;border:0;background:#001411aa}.amr-list{grid-template-columns:1fr}}
@media(max-width:420px){.amr-stats{grid-template-columns:1fr}.amr-heading{padding:16px}}
`;
