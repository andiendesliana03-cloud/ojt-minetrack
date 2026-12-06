"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
const SIM = "a3d5a0aa-a3a6-4900-bddd-4591fd5e8b2f";
const credentialAliases = {"KMKOP Ketinggian": "KMKOP Izin Bekerja di Ketinggian", "KMKOP Dekat Air": "KMKOP Izin Bekerja di Dekat Air", "KPP (Peledakan)": "KMKOP KPP Pertama", "KMKOP Dasar Listrik": "KMKOP Dasar K3 Listrik", "Land Clearing": "KMKOP Land Clearing", "Tunnel": "KMKOP Tenaga Teknis CPP / Tunnel", "KMKOP Ruang Terbatas": "KMKOP Izin Bekerja Pada Ruang Terbatas", "IKPM": "KMKOP Izin Pengangkatan dan Pengangkutan Material", "KMKOP Panas": "KMKOP Izin Bekerja di Dekat Panas", "KMKOP Izin Pengangkatan & Pengangkutan Material": "KMKOP Izin Pengangkatan dan Pengangkutan Material"};
const credentialDisplay = value => Object.prototype.hasOwnProperty.call(credentialAliases,value) ? credentialAliases[value] : value;
const TABLES = { Lisensi: "participant_licenses", Kompetensi: "participant_competencies" };
const SITES = ["BMO 1","BMO 2","BMO 3","GMO NORTH","HO","LMO","PMO","SMO","SRN","TSP"];
const initials = v => String(v || "Pengguna").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
const label = s => ({pending:"Pending",approved:"Disetujui",rejected:"Ditolak"}[s] || s);
function validity(row) {
 const today = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Makassar",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const part = k => today.find(p=>p.type===k).value;
 const days = (Date.parse(row.expired_date)-Date.parse(`${part("year")}-${part("month")}-${part("day")}`))/86400000;
 return !Number.isFinite(days)?"Tidak diketahui":days<0?"Expired":days<=30?"Segera expired":"Berlaku";
}
async function fetchRows(kind, simulation=false){
 const rows=[]; let last=null;
 while(true){
  let q=supabase.from(TABLES[kind]).select("*").order("id").limit(500);
  q=simulation?q.eq("participant_id",SIM):q.neq("participant_id",SIM);
  if(last) q=q.gt("id",last);
  const {data,error}=await q; if(error) throw error;
  if(!data?.length) return rows;
  rows.push(...data.map(r=>({...r,kind,title:credentialDisplay(r.license_type||r.competency_type)})));
  const next=data[data.length-1].id; if(!next||next===last) throw new Error("Pagination gagal"); last=next;
 }
}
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

export default function VerifikasiCredentials(){
 const router=useRouter(); const busy=useRef(false); const previewSeq=useRef(0);
 const [account,setAccount]=useState(null),[items,setItems]=useState([]),[loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[loggingOut,setLoggingOut]=useState(false),[menuOpen,setMenuOpen]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[kind,setKind]=useState("Lisensi"),[status,setStatus]=useState("pending"),[site,setSite]=useState("all"),[expiry,setExpiry]=useState("all"),[search,setSearch]=useState(""),[active,setActive]=useState(null),[checked,setChecked]=useState(false),[reason,setReason]=useState(""),[processing,setProcessing]=useState(false),[preview,setPreview]=useState(null),[previewLoading,setPreviewLoading]=useState(false),[previewError,setPreviewError]=useState("");
 const [simulation,setSimulation]=useState(false);
 const isAdmin=account?.role==="admin",accountName=account?.full_name||"Pengguna",accountRole=isAdmin?"Administrator":"Mentor OJT";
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
      if(authError || !account?.id || auth?.user?.id!==account.id) throw new Error("Sesi berubah. Login kembali.");
      const {data: currentProfile,error: roleError}=await supabase.from("profiles").select("role").eq("id",account.id).maybeSingle();
      if(roleError || currentProfile?.role!=="admin") throw new Error("Akses admin tidak valid.");
      const {data,error}=await supabase.from("app_settings").update({maintenance_mode:next}).eq("id",1).eq("maintenance_mode",maintenance).select("maintenance_mode").maybeSingle();
      if(error) throw error; if(data?.maintenance_mode!==next) throw new Error("Status berubah atau izin ditolak. Refresh halaman."); setMaintenance(next);
    } catch(err){setError(err.message);setMaintenance(null);} finally {setMaintenanceSaving(false);}
  }

 const load=useCallback(async(silent=false)=>{setError("");setItems([]);if(silent)setRefreshing(true);else setLoading(true);try{
 const {data:a,error:e}=await supabase.auth.getUser();if(e||!a?.user){setAccount(null);router.replace("/login");return;}
 const {data:p,error:pe}=await supabase.from("profiles").select("id,full_name,role").eq("id",a.user.id).single();if(pe)throw pe;
 if(!["admin","mentor"].includes(p.role)){setAccount(null);throw new Error("Akses khusus Admin dan Mentor.");}setAccount({...p,email:a.user.email});if(p.role!=="admin"&&simulation){setSimulation(false);return;}
 const lists=await Promise.all(Object.keys(TABLES).map(k=>fetchRows(k,simulation&&p.role==="admin")));setItems(lists.flat().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))));
 }catch(e){setError(e.message||"Gagal memuat data");}finally{setLoading(false);setRefreshing(false);}},[router,simulation]);
 useEffect(()=>{load();},[load]);
 function changeMode(next){if(!isAdmin||busy.current||loading||refreshing)return;close();setItems([]);setMessage("");setError("");setStatus("pending");setSite("all");setExpiry("all");setSearch("");setLoading(true);setSimulation(next);}
 async function logout(){setLoggingOut(true);const {error:e}=await supabase.auth.signOut();if(e){setError(e.message);setLoggingOut(false);}else router.replace("/login");}
 const filtered=useMemo(()=>items.filter(r=>r.kind===kind&&(status==="all"||r.verification_status===status)&&(site==="all"||r.site===site)&&(expiry==="all"||validity(r)===expiry)&&[r.full_name,r.sid,r.title].join(" ").toLowerCase().includes(search.trim().toLowerCase())),[items,kind,status,site,expiry,search]);
 async function openReview(r){const seq=++previewSeq.current;setActive(r);setChecked(false);setReason("");setPreview(null);setPreviewError("");setPreviewLoading(!!r.document_path);if(!r.document_path)return;try{const {data,error:e}=await supabase.storage.from("participant-credentials").createSignedUrl(r.document_path,300);if(e)throw e;if(seq===previewSeq.current)setPreview(data.signedUrl);}catch(e){if(seq===previewSeq.current)setPreviewError(e.message);}finally{if(seq===previewSeq.current)setPreviewLoading(false);}}
 function close(){if(busy.current)return;++previewSeq.current;setActive(null);setPreview(null);setPreviewLoading(false);}
 async function review(next){if(busy.current||!active||(active.participant_id===SIM&&(!isAdmin||!simulation))||!checked||active.verification_status!=="pending"||!account)return;if(next==="rejected"&&!reason.trim()){setError("Alasan penolakan wajib diisi.");return;}if(next==="approved"&&active.document_path&&!preview){setError("Dokumentasi belum dapat diperiksa.");return;}busy.current=true;setProcessing(true);setError("");setMessage("");try{const {data:a,error:e}=await supabase.auth.getUser();if(e||a?.user?.id!==account.id)throw new Error("Sesi berubah. Login kembali.");const {data,error:ue}=await supabase.from(TABLES[active.kind]).update({verification_status:next,rejection_reason:next==="rejected"?reason.trim():null}).eq("id",active.id).eq("program_id",active.program_id).eq("verification_status","pending").select("*");if(ue)throw ue;if(data?.length!==1)throw new Error("Data tidak berubah. Refresh dan periksa hak akses.");setItems(old=>old.map(r=>r.id===active.id&&r.kind===active.kind?{...r,...data[0]}:r));setMessage("Pengajuan berhasil "+label(next).toLowerCase());setActive(null);setPreview(null);}catch(e){setError(e.message);}finally{busy.current=false;setProcessing(false);}}
 return <main className="vk-root"><style>{css}</style>      {profileOpen && <div className="vk-dialog-backdrop" onClick={()=>setProfileOpen(false)}><section className="vk-dialog" role="dialog" aria-modal="true" aria-label="Profil Akun" onClick={e=>e.stopPropagation()}><h2>Profil Akun</h2><p>{accountName}</p><p>{account?.email || "—"}</p><p>{accountRole}</p><button autoFocus onClick={()=>setProfileOpen(false)}>Tutup</button></section></div>}
      {isAdmin && maintenanceConfirm && <div className="vk-dialog-backdrop" onClick={()=>setMaintenanceConfirm(false)}><section className="vk-dialog" role="dialog" aria-modal="true" aria-label="Konfirmasi Maintenance" onClick={e=>e.stopPropagation()}><h2>{maintenance ? "Nonaktifkan" : "Aktifkan"} Maintenance?</h2><p>Perubahan berlaku untuk sistem OJT sesuai kebijakan akses.</p><button autoFocus onClick={()=>setMaintenanceConfirm(false)}>Batal</button> <button onClick={toggleMaintenance}>Konfirmasi</button></section></div>}{menuOpen&&<button className="vk-overlay-side" onClick={()=>setMenuOpen(false)} aria-label="Tutup sidebar"/>}<div className="vk-layout">
        <aside className={`vkerg-sidebar ${menuOpen ? "open" : ""}`}>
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
              <button type="button" className="vkerg-nav-item" onClick={() => navigate("/mentor/monitoring-lisensi-kompetensi")}><Icon name="shield" size={19}/><span>Monitoring Lisensi &amp; Kompetensi</span></button>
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
                className="vkerg-nav-item active" aria-current="page"
                onClick={() => setMenuOpen(false)}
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
                  className="vkerg-nav-item"
                  onClick={() => navigate("/admin/persetujuan-mentor")}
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
          <button type="button" className="vkerg-user" disabled={!account} onClick={() => { setMenuOpen(false); setProfileOpen(true); }}>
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
            onClick={() => { setMenuOpen(false); load(true); }}
            disabled={refreshing || loading || processing}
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
            disabled={loggingOut}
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
        </aside>

<section className="vk-main"><div className="vk-mobile-head"><strong>OJT MineTrack</strong><button onClick={()=>setMenuOpen(true)} aria-label="Buka sidebar"><Icon name="menu"/></button></div><header className="vk-page-head"><div><div className="vk-eyebrow">EMERGENCY RESPONSE GROUP · PT BERAU COAL</div><h1>Verifikasi Lisensi & Kompetensi</h1><p>Persetujuan pengajuan dan monitoring masa berlaku.</p></div><button className="vk-dashboard-btn" onClick={()=>router.push("/")}>Dashboard Utama</button></header>
 {error&&<div className="vk-alert error" role="alert">{error}</div>}{message&&<div className="vk-alert success">{message}</div>}
 {account&&<>{isAdmin&&<section className="vk-panel"><div className="vk-record-actions" style={{flexDirection:"row",flexWrap:"wrap"}}><button className={!simulation?"vk-record-verify":"vk-detail-btn"} disabled={loading||refreshing||processing} onClick={()=>{if(simulation)changeMode(false);}}>Data Resmi</button><button className={simulation?"vk-record-verify":"vk-detail-btn"} disabled={loading||refreshing||processing} onClick={()=>{if(!simulation)changeMode(true);}}>Mode Simulasi</button></div>{simulation&&<p className="vk-inline-warning">MODE PENGUJIAN ADMIN — Hanya Simulasi 01. Ringkasan ini bukan rekap resmi.</p>}</section>}<section className="vk-summary-grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))"}}>{[["Total Pengajuan",items.length],["Pending",items.filter(r=>r.verification_status==="pending").length],["Disetujui",items.filter(r=>r.verification_status==="approved").length],["Ditolak",items.filter(r=>r.verification_status==="rejected").length]].map(([t,n])=><article className="vk-summary-card" key={t}><small>{t}</small><strong>{n}</strong></article>)}</section>
 <section className="vk-panel"><div className="vk-section-title"><div><h2>Monitoring Masa Berlaku</h2><p>Hanya dokumen disetujui; batas peringatan 30 hari.</p></div></div><div className="vk-summary-grid">{["Berlaku","Segera expired","Expired"].map(v=><article className="vk-summary-card" key={v}><small>{v}</small><strong>{items.filter(r=>r.verification_status==="approved"&&validity(r)===v).length}</strong></article>)}</div></section>
 <section className="vk-panel"><div className="vk-section-title"><h2>Daftar Pengajuan</h2><button onClick={()=>load(true)} disabled={loading||refreshing}>Refresh</button></div><div className="vk-record-actions" style={{flexDirection:"row",marginBottom:16}}>{Object.keys(TABLES).map(k=><button key={k} className={kind===k?"vk-record-verify":"vk-detail-btn"} onClick={()=>setKind(k)}>{k}</button>)}</div><div className="vk-filters"><label><span>Status</span><select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Semua status</option>{["pending","approved","rejected"].map(v=><option key={v} value={v}>{label(v)}</option>)}</select></label><label><span>Site</span><select value={site} onChange={e=>setSite(e.target.value)}><option value="all">Semua site</option>{SITES.map(v=><option key={v}>{v}</option>)}</select></label><label><span>Masa berlaku</span><select value={expiry} onChange={e=>setExpiry(e.target.value)}><option value="all">Semua</option>{["Berlaku","Segera expired","Expired"].map(v=><option key={v}>{v}</option>)}</select></label><label><span>Cari nama / SID</span><input value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
 {loading||refreshing?<div className="vk-empty">Memuat data...</div>:error&&!items.length?<div className="vk-empty">Data belum dapat dimuat.</div>:!filtered.length?<div className="vk-empty">Tidak ada pengajuan sesuai filter.</div>:<div className="vk-record-list">{filtered.map(r=><article className="vk-record" key={r.id}><div className="vk-record-main"><div className="vk-record-top"><span className="vk-kind">{r.kind}</span><span className={`vk-status ${r.verification_status==="approved"?"verified":r.verification_status==="pending"?"pending":"other"}`}>{label(r.verification_status)}</span></div><h3>{r.title}</h3><p>{r.full_name} · SID {r.sid} · {r.site}</p><small>Expired Date: {r.expired_date} · {validity(r)}</small></div><div className="vk-record-actions"><button className="vk-detail-btn" onClick={()=>openReview(r)}>{r.verification_status==="pending"?"Verifikasi":"Lihat Detail"}</button></div></article>)}</div>}</section></>}{loading&&!account&&<div className="vk-empty">Memeriksa sesi...</div>}</section></div>
 {active&&<div className="vk-modal-backdrop"><section className="vk-modal" role="dialog" aria-modal="true" aria-labelledby="credential-title"><header className="vk-modal-header"><div><h2 id="credential-title">{active.title}</h2><p>{active.full_name} · {active.sid} · {active.site}</p></div><button className="vk-close" disabled={processing} onClick={close} aria-label="Tutup"><Icon name="close"/></button></header><div className="vk-modal-body"><div className="vk-detail-line"><span>Expired Date</span><strong>{active.expired_date} · {validity(active)}</strong></div><p>Status: {label(active.verification_status)}</p>{active.rejection_reason&&<p>Alasan: {active.rejection_reason}</p>}<div className="vk-evidence"><strong>Dokumentasi</strong>{previewLoading?<p>Memuat...</p>:preview?<><p><a href={preview} target="_blank" rel="noopener noreferrer">Buka dokumentasi</a></p>{/\.(png|jpe?g)$/i.test(active.document_path)&&<img src={preview} alt="Dokumentasi pengajuan" style={{maxWidth:"100%",maxHeight:320,objectFit:"contain"}}/>}</>:<p>{active.document_path?previewError||"Dokumentasi tidak dapat dibuka":"Tidak ada dokumentasi (opsional)."}</p>}{active.document_path&&<button className="vk-detail-btn" disabled={processing||previewLoading} onClick={()=>openReview(active)}>Muat ulang dokumentasi</button>}</div>{error&&<div className="vk-alert error">{error}</div>}{active.verification_status==="pending"&&<><label className="vk-confirm"><input type="checkbox" checked={checked} disabled={processing||previewLoading} onChange={e=>setChecked(e.target.checked)}/>Saya sudah memeriksa pengajuan.</label><label style={{display:"grid",gap:8,marginTop:12}}>Alasan penolakan (wajib jika ditolak)<textarea value={reason} disabled={processing} onChange={e=>setReason(e.target.value)} rows={3} style={{background:"var(--vk-surface)",color:"var(--vk-text)",border:"1px solid var(--vk-border)",padding:10,borderRadius:8}}/></label><div className="vk-modal-actions"><button className="vk-secondary" disabled={!checked||processing||!reason.trim()} onClick={()=>review("rejected")}>Tolak</button><button className="vk-approve" disabled={!checked||processing||previewLoading||!!active.document_path&&!preview} onClick={()=>review("approved")}>{processing?"Menyimpan...":"Setujui"}</button></div></>}</div></section></div>}</main>;
}
const css = `
.vk-root,.vk-root *{box-sizing:border-box}
.vk-root{--vk-bg:#0d171b;--vk-panel:#17272b;--vk-surface:#203438;--vk-text:#edf8f4;--vk-muted:#a5bbb8;--vk-border:#30484b;--vk-green:#58e4a4;min-height:100vh;background:var(--vk-bg);color:var(--vk-text);font:14px/1.5 Arial,Helvetica,sans-serif;color-scheme:dark}
:root:not([data-theme="dark"]) .vk-root{--vk-bg:#f1f6f3;--vk-panel:#fff;--vk-surface:#f4f8f6;--vk-text:#183b32;--vk-muted:#627c72;--vk-border:#d5e4dc;--vk-green:#087c58;color-scheme:light}
.vk-root button,.vk-root input,.vk-root select{font:inherit}
.vk-root button{cursor:pointer}
.vk-root button:disabled{opacity:.55;cursor:not-allowed}
.vk-root :focus-visible{outline:2px solid var(--vk-green);outline-offset:2px}
.vk-layout{min-height:100vh}

/* SIDEBAR: MATCH THE MAIN MENTOR / ADMIN DASHBOARD */
.vk-root .mt-sidebar{position:fixed;top:0;bottom:0;left:0;z-index:50;width:255px;padding:20px 14px 15px;display:flex;flex-direction:column;justify-content:space-between;overflow-y:auto;color:#fff;background:linear-gradient(170deg,#063c32 0%,#042e29 55%,#03231f 100%);box-shadow:5px 0 22px rgba(0,0,0,.1)}
html[data-theme="dark"] .vk-root .mt-sidebar{background:linear-gradient(170deg,#0b2a26,#071d1b 60%,#061514)}
.vk-root .mt-brand{padding:12px 10px 22px;margin-bottom:9px;border-bottom:1px solid #ffffff25}
.vk-root .mt-brand-title{color:#fff;font-size:23px;font-weight:900;letter-spacing:-.7px;white-space:nowrap}
.vk-root .mt-brand-title span{color:#48dfa7}
.vk-root .mt-brand-title small{color:#b8dbce;font-size:10px;letter-spacing:0}
.vk-root .mt-brand p{margin:9px 0 0;color:#c0ddd0;font-size:11px;line-height:1.7}
.vk-root .mt-sidebar-nav{display:grid;gap:15px;align-content:start}
.vk-root .mt-sidebar-group{display:grid;gap:5px;padding:10px 0 14px;border-bottom:1px solid rgba(207,247,221,.16)}
.vk-root .mt-sidebar-group:last-child{border-bottom:0}
.vk-root .mt-sidebar-group .mt-menu-label{padding:4px 9px 9px;color:#8fe9bd;font-size:9.5px;letter-spacing:1.6px}
.vk-root .mt-menu-label{padding:10px 12px;color:#95cebb;font-size:10px;font-weight:800;letter-spacing:1.1px}
.vk-root .mt-nav{display:flex;align-items:center;gap:12px;width:100%;min-height:42px;padding:10px 12px;border:1px solid transparent;border-radius:10px;background:transparent;color:#e5f6ed;text-align:left;font-size:12px;font-weight:700;transition:background .15s ease}
.vk-root .mt-nav svg{flex-shrink:0}
.vk-root .mt-nav span{min-width:0;flex:1}
.vk-root .mt-nav:hover:not(:disabled){background:#ffffff16}
.vk-root .mt-nav.active{color:#fff;background:#07885c;border-color:#ffffff19}
.vk-root .mt-sidebar-bottom{margin-top:24px;padding-top:17px;border-top:1px solid #ffffff25}
.vk-root .mt-sidebar-user{display:flex;align-items:center;gap:11px;min-width:0;padding:12px;margin-bottom:13px;border:1px solid #ffffff22;border-radius:11px;background:#ffffff0e}
.vk-root .mt-sidebar-user>div:last-child{min-width:0}
.vk-root .mt-sidebar-user strong,.vk-root .mt-sidebar-user small{display:block;overflow-wrap:anywhere}
.vk-root .mt-sidebar-user strong{color:#fff;font-size:11px}
.vk-root .mt-sidebar-user small{margin-top:4px;color:#b9d8c9;font-size:10px}
.vk-root .mt-sidebar-bottom .mt-nav{min-height:40px;padding:10px 12px}
.vk-root .mt-sidebar-bottom .mt-nav:last-child{color:#ffd6cd}
.vk-root .mt-avatar{width:38px;height:38px;flex-shrink:0;display:grid;place-items:center;border-radius:50%;background:#d4f4e3;color:#07573d;font-size:12px;font-weight:900}
.vk-overlay-side{display:none}

.vk-main{min-width:0;margin-left:255px;padding:22px;display:grid;gap:16px}
.vk-mobile-head{display:none}
.vk-page-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;flex-wrap:wrap;padding:23px;border:1px solid var(--vk-border);border-radius:15px;background:linear-gradient(110deg,#0b302a,#124a3b)}
.vk-eyebrow{font-size:10px;letter-spacing:1.4px;font-weight:800;color:#82e5b5}
.vk-page-head h1{margin:7px 0 5px;font-size:clamp(27px,3vw,39px);line-height:1.15;color:#f2fff8}
.vk-page-head p{margin:0;color:#c2d9ce;font-size:13px}
.vk-page-head>div:first-child>small{display:block;margin-top:12px;color:#a8c9ba;font-size:11px}
.vk-head-actions{display:grid;justify-items:end;gap:12px;margin-left:auto}
.vk-account{display:flex;align-items:center;gap:10px}
.vk-account-avatar{width:38px;height:38px;display:grid;place-items:center;border-radius:50%;background:#d4f4e3;color:#07573d;font-weight:900}
.vk-account strong,.vk-account small{display:block}
.vk-account strong{font-size:12px;color:#fff}
.vk-account small{font-size:11px;color:#c2d9ce}
.vk-dashboard-btn,.vk-section-title>button{display:flex;align-items:center;gap:7px;border:1px solid var(--vk-border);border-radius:9px;background:var(--vk-surface);color:var(--vk-text);padding:9px 12px;font-weight:700;font-size:12px}
.vk-dashboard-btn{background:#0b8a60;border-color:#25a979;color:#fff}
.vk-alert{padding:12px 14px;border-radius:9px;font-size:12px;overflow-wrap:anywhere}
.vk-alert.error{background:#46272d;border:1px solid #91515c;color:#ffd6da}
.vk-alert.success{background:#153e30;border:1px solid #327c5e;color:#b7f5d1}
.vk-section-title{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.vk-section-title h2{margin:0;font-size:18px}
.vk-section-title p{margin:4px 0 0;color:var(--vk-muted);font-size:12px}
.vk-summary-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.vk-summary-card,.vk-panel{min-width:0;border:1px solid var(--vk-border);border-radius:13px;background:var(--vk-panel);padding:17px}
.vk-summary-card{display:grid;gap:5px;align-content:start}
.vk-summary-card small{font-size:11px;color:var(--vk-muted)}
.vk-summary-card strong{font-size:31px;line-height:1.2;color:var(--vk-green)}
.vk-summary-card span{font-size:11px;color:var(--vk-muted)}
.vk-summary-card.pending{border-top:2px solid #d7aa55}
.vk-summary-card.pending strong{color:#e7b95d}
.vk-summary-card.verified{border-top:2px solid #36b983}
.vk-category-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px;margin-top:14px}
.vk-category-card{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:5px 11px;text-align:left;padding:15px;border:1px solid var(--vk-border);border-radius:12px;background:var(--vk-surface);color:var(--vk-text);min-width:0}
.vk-category-card:hover,.vk-category-card.selected{border-color:#21b77c;background:color-mix(in srgb,var(--vk-surface) 82%,#0b9867 18%)}
.vk-category-icon{grid-row:span 3;width:42px;height:42px;display:grid;place-items:center;border-radius:11px;background:#28534422}
.vk-category-name{font-weight:800;font-size:13px;overflow-wrap:anywhere}
.vk-category-card>strong{font-size:25px;line-height:1.1;color:var(--vk-green)}
.vk-category-card>small{font-size:10px;color:var(--vk-muted)}
.vk-category-counts{grid-column:1/-1;display:flex;justify-content:space-between;gap:8px;margin-top:7px;padding-top:8px;border-top:1px solid var(--vk-border);font-size:10px}
.vk-category-counts em{font-style:normal;color:#d9ad57}
.vk-category-counts em:last-child{color:#46c98f}
.vk-chart-scroll{overflow-x:auto;margin-top:12px;padding-bottom:5px}
.vk-chart{min-width:850px;display:grid;grid-template-columns:repeat(25,minmax(0,1fr));gap:5px;align-items:end}
.vk-chart-col{min-width:0;display:grid;grid-template-rows:18px 126px 18px 16px;gap:3px;justify-items:center;border:1px solid transparent;border-radius:7px;padding:4px 2px;background:transparent;color:var(--vk-muted)}
.vk-chart-col:hover,.vk-chart-col.selected{background:var(--vk-surface);border-color:#299d72}
.vk-chart-percent{font-size:9px;font-weight:800;color:var(--vk-text)}
.vk-chart-track{width:100%;height:100%;display:flex;align-items:end;justify-content:center;border-bottom:1px solid var(--vk-border);background:repeating-linear-gradient(to top,transparent 0 calc(25% - 1px),var(--vk-border) calc(25% - 1px) 25%)}
.vk-chart-stack{width:min(22px,80%);height:100%;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;border-radius:5px 5px 0 0}
.vk-chart-stack i{display:block;flex:none;min-height:0}
.vk-chart-stack i.verified{background:#42c88e}
.vk-chart-stack i.pending{background:#e5b452}
.vk-chart-stack i.other{background:#de8087}
.vk-chart-label{font-size:9px}
.vk-chart-total{font-size:9px;color:var(--vk-text)}
.vk-legend{display:flex;gap:15px;flex-wrap:wrap;margin-top:10px;color:var(--vk-muted);font-size:11px}
.vk-legend span{display:flex;align-items:center;gap:6px}
.vk-legend i{width:9px;height:9px;border-radius:50%}
.vk-legend i.verified{background:#42c88e}.vk-legend i.pending{background:#e5b452}.vk-legend i.other{background:#de8087}
.vk-filters{display:grid;grid-template-columns:1fr 1fr 1fr minmax(180px,2fr) auto;gap:9px;align-items:end;margin:14px 0;padding-bottom:14px;border-bottom:1px solid var(--vk-border)}
.vk-filters label{display:grid;gap:5px;min-width:0}
.vk-filters label span{font-size:11px;color:var(--vk-muted);font-weight:700}
.vk-filters input,.vk-filters select{width:100%;min-width:0;min-height:39px;padding:9px 10px;border:1px solid var(--vk-border);border-radius:8px;background:var(--vk-surface);color:var(--vk-text);font-size:12px}
.vk-reset{min-height:39px;border:1px solid var(--vk-border);border-radius:8px;background:var(--vk-surface);color:var(--vk-text);padding:8px 12px;font-size:12px;font-weight:700}
.vk-record-list{display:grid;gap:10px}
.vk-record{display:flex;justify-content:space-between;align-items:center;gap:15px;padding:15px;border:1px solid var(--vk-border);border-radius:11px;background:var(--vk-surface)}
.vk-record-main{min-width:0}
.vk-record-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.vk-kind{display:inline-flex;padding:4px 8px;border-radius:6px;background:#23523f;color:#9ce9bd;font-size:10px;font-weight:800}
.vk-status{display:inline-flex;padding:4px 8px;border-radius:6px;font-size:10px;font-weight:800}
.vk-status.pending{background:#574322;color:#ffda91}
.vk-status.verified{background:#174a36;color:#a4f0c5}
.vk-status.other{background:#4a3438;color:#f3c4c8}
.vk-record h3{margin:8px 0 3px;font-size:14px}
.vk-record p{margin:4px 0;color:var(--vk-muted);font-size:11px;overflow-wrap:anywhere}
.vk-record small{color:var(--vk-muted);font-size:10px}
.vk-record-detail{margin-top:7px!important;color:var(--vk-text)!important}
.vk-record-description{max-width:900px;white-space:pre-wrap;line-height:1.5}
.vk-record-actions{flex-shrink:0;display:flex;align-items:center;gap:8px}
.vk-record-actions button{border:1px solid #278b65;border-radius:8px;background:#087c58;color:white;padding:9px 13px;font-size:11px;font-weight:800}
.vk-record-actions .vk-detail-btn{border-color:var(--vk-border);background:transparent;color:var(--vk-text)}
.vk-record-actions .vk-record-verify{border-color:#28a979;background:#087c58;color:#fff}
.vk-empty{padding:38px 12px;text-align:center;color:var(--vk-muted);font-size:12px}
.vk-footer{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 2px;color:var(--vk-muted);font-size:10px}
.vk-modal-backdrop{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;background:rgba(0,15,13,.76)}
.vk-modal{width:min(100%,680px);max-height:92vh;overflow:auto;border:1px solid var(--vk-border);border-radius:15px;background:var(--vk-panel);box-shadow:0 22px 65px rgba(0,0,0,.35)}
.vk-modal-header{display:flex;justify-content:space-between;gap:15px;padding:19px;border-bottom:1px solid var(--vk-border)}
.vk-modal-header h2{margin:10px 0 5px;font-size:20px}
.vk-modal-header p{margin:0;color:var(--vk-muted);font-size:12px}
.vk-modal-header small{display:block;margin-top:6px;color:var(--vk-muted);font-size:10px}
.vk-close{width:35px;height:35px;display:grid;place-items:center;flex:none;border:1px solid var(--vk-border);border-radius:8px;background:var(--vk-surface);color:var(--vk-text)}
.vk-modal-body{padding:19px}
.vk-detail-line{display:flex;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:8px;background:var(--vk-surface);margin-bottom:9px;font-size:12px}
.vk-description,.vk-evidence,.vk-samapta-details{padding:13px;border:1px solid var(--vk-border);border-radius:9px;background:var(--vk-surface);margin-top:11px}
.vk-description strong,.vk-evidence strong,.vk-samapta-details>strong{display:block;font-size:12px}
.vk-description p,.vk-evidence p{margin:7px 0 0;color:var(--vk-muted);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.vk-evidence a{display:inline-block;margin-top:8px;color:var(--vk-green);font-size:12px;font-weight:700}
.vk-samapta-details>div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--vk-border);font-size:11px}
.vk-samapta-details>div:last-of-type{border-bottom:0}
.vk-samapta-details>div strong{text-align:right}
.vk-inline-warning{margin-top:10px;padding:10px;border:1px solid #94723d;border-radius:8px;background:#47381f;color:#ffdfa1;font-size:11px}
.vk-confirm{display:flex;align-items:flex-start;gap:9px;margin-top:16px;color:var(--vk-text);font-size:11px;line-height:1.6}
.vk-confirm input{width:17px;height:17px;flex:none;accent-color:#0a9b69}
.vk-modal-actions{display:flex;align-items:center;justify-content:flex-end;gap:9px;flex-wrap:wrap;margin-top:18px}
.vk-secondary,.vk-approve{border:1px solid var(--vk-border);border-radius:8px;padding:10px 13px;font-size:11px;font-weight:800}
.vk-secondary{background:var(--vk-surface);color:var(--vk-text)}
.vk-approve{background:#07885c;border-color:#28a979;color:#fff}
.vk-verified-note{color:var(--vk-green);font-size:11px}
@media(max-width:1200px){.vk-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.vk-search{grid-column:span 2}.vk-reset{justify-self:start}}
@media(max-width:900px){.vk-root .mt-sidebar{width:235px}.vk-main{margin-left:235px}.vk-category-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){
  .vk-root .mt-sidebar{width:275px;transform:translateX(-105%);transition:transform .2s ease;z-index:55}
  .vk-root .mt-sidebar.open{transform:translateX(0)}
  .vk-overlay-side{display:block;position:fixed;inset:0;z-index:54;width:100%;height:100%;border:0;background:rgba(0,20,17,.65)}
  .vk-main{margin-left:0;width:100%;padding:14px}
  .vk-mobile-head{display:flex;align-items:center;justify-content:space-between;min-height:55px;margin:-14px -14px 0;padding:10px 15px;background:#06392e;color:#fff}
  .vk-mobile-head strong{font-size:18px}.vk-mobile-head strong span{color:#53e7a5}
  .vk-mobile-head button{width:36px;height:36px;display:grid;place-items:center;border:1px solid #ffffff35;border-radius:8px;background:#ffffff12;color:#fff}
  .vk-page-head{padding:16px}.vk-head-actions{margin-left:0;justify-items:start}.vk-summary-grid{grid-template-columns:1fr}.vk-filters{grid-template-columns:1fr 1fr}.vk-search{grid-column:span 2}
}
@media(max-width:520px){.vk-category-grid{grid-template-columns:1fr 1fr;gap:7px}.vk-category-card{padding:10px;gap:4px 8px}.vk-category-icon{width:34px;height:34px}.vk-category-name{font-size:11px}.vk-category-card>strong{font-size:21px}.vk-category-counts{font-size:9px}.vk-record{align-items:stretch;flex-direction:column}.vk-record-actions button{width:100%}.vk-modal-actions>*{flex:1}.vk-footer{display:grid}}

.vkerg-sidebar{position:fixed;top:0;bottom:0;left:0;z-index:50;width:255px;padding:20px 14px 15px;display:flex;flex-direction:column;justify-content:space-between;overflow-y:auto;color:#fff;background:linear-gradient(170deg,#063c32 0%,#042e29 55%,#03231f 100%);box-shadow:5px 0 22px rgba(0,0,0,.1)}
html[data-theme="dark"] .vkerg-sidebar{background:linear-gradient(170deg,#0b2a26,#071d1b 60%,#061514)}
.vkerg-brand{padding:12px 10px 22px;margin-bottom:9px;border-bottom:1px solid #ffffff25}.vkerg-brand-title{color:#fff;font-size:23px;font-weight:900;letter-spacing:-.7px;white-space:nowrap}.vkerg-brand-title span{color:#48dfa7}.vkerg-brand-title small{color:#b8dbce;font-size:10px;letter-spacing:0}.vkerg-brand p{margin:9px 0 0;color:#c0ddd0;font-size:11px;line-height:1.7}
.vkerg-nav{display:grid;gap:5px}.vkerg-nav-group{padding:8px 0 17px;margin-bottom:12px;border-bottom:1px solid #ffffff25}.vkerg-nav-label{padding:7px 9px 11px;color:#8acbb3;font-size:10px;font-weight:900;letter-spacing:1.2px}.vkerg-nav-item{width:100%;min-height:43px;display:flex;align-items:center;gap:11px;padding:10px;border:0;border-radius:9px;background:transparent;color:#d6e8e0;text-align:left;font-size:12px;font-weight:700}.vkerg-nav-item:hover,.vkerg-nav-item.active{background:#0b9868;color:#fff}.vkerg-nav-item.active{box-shadow:inset 0 0 0 1px #39c891}.vkerg-sidebar-bottom{display:grid;gap:6px}.vkerg-user{display:flex;align-items:center;gap:10px;margin:0 0 7px;padding:12px;border:1px solid #ffffff22;border-radius:11px;background:#ffffff0c}.vkerg-user>span,.vkerg-account>span{width:40px;height:40px;display:grid;place-items:center;flex:none;border-radius:50%;background:#d7f4e5;color:#07583e;font-weight:900}.vkerg-user strong,.vkerg-user small,.vkerg-account strong,.vkerg-account small{display:block}.vkerg-user strong,.vkerg-account strong{font-size:12px;color:#fff}.vkerg-user small,.vkerg-account small{font-size:10px;color:#c0d9ce}

.vk-root .vkerg-sidebar,html[data-theme="dark"] .vk-root .vkerg-sidebar{background-color:#092d28;background-image:linear-gradient(180deg,#092d28 0%,#092d28 48%,rgba(9,45,40,.94) 65%,rgba(4,35,30,.48) 100%),url("/background-erg.png.PNG");background-position:center,bottom center;background-size:cover,auto 46%;background-repeat:no-repeat;justify-content:flex-start;scrollbar-width:thin}
.vk-root .vkerg-nav-group{padding:8px 0 10px;margin-bottom:0}.vk-root .vkerg-nav-label{color:#e5c46c;font-size:10px;letter-spacing:1.2px}.vk-root .vkerg-nav-item{min-height:40px;padding:8px 10px;font-size:12px;line-height:1.4;gap:10px}.vk-root .vkerg-nav-item svg{flex-shrink:0}.vk-root .vkerg-nav-item.active{background:linear-gradient(100deg,#008954,#00a76a)}.vk-root .vkerg-sidebar-bottom{margin-top:8px;padding-top:8px}.vk-root .vkerg-user{width:100%;text-align:left;color:#e5f6ed;background:transparent;border:0;padding:8px 10px;margin-bottom:3px}.vkerg-user:hover{background:#ffffff16}.vkerg-user svg{flex-shrink:0}.vkerg-erg-footer{margin-top:auto;padding:42px 8px 12px;display:flex;align-items:center;gap:10px;color:white}.vkerg-erg-footer strong{font-size:29px;font-style:italic;color:#f4cc57}.vkerg-erg-footer span{font-size:10px;line-height:1.5;border-left:1px solid #ffffff55;padding-left:10px}
.vk-dialog-backdrop{position:fixed;inset:0;z-index:1000;background:#0009;display:grid;place-items:center;padding:20px}.vk-dialog{width:min(420px,100%);padding:20px;border:1px solid var(--vk-border);border-radius:14px;background:var(--vk-panel);color:var(--vk-text);display:grid;gap:10px;max-height:90vh;overflow:auto}.vk-dialog h2,.vk-dialog p{margin:0}.vk-dialog button{padding:10px;border:1px solid var(--vk-border);border-radius:8px;background:var(--vk-surface);color:var(--vk-text)}

@media(max-width:760px){.vkerg-sidebar{width:275px;transform:translateX(-105%);transition:transform .2s ease;z-index:55}.vkerg-sidebar.open{transform:translateX(0)}}

.vk-account{border:0;background:transparent;text-align:left;color:inherit;padding:0}

@media (min-width:761px) and (max-width:900px){.vkerg-sidebar{width:235px}}
`;
