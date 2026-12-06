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

export default function MonitoringCredentials(){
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


 const [people,setPeople]=useState([]),[tab,setTab]=useState(0),[selected,setSelected]=useState(null),[from,setFrom]=useState(""),[to,setTo]=useState("");
 const [view,setView]=useState("list"),[cardKind,setCardKind]=useState("Lisensi"),[report,setReport]=useState(""),[expanded,setExpanded]=useState(false);
 const types={Lisensi:["SIMPER","KIMPER","Permit Gudang Handak"],Kompetensi:["KMPD", "KMKOP Driver Sarana / LV", "KMKOP Izin Bekerja di Ketinggian", "KMKOP Izin Bekerja di Dekat Air", "KMKOP KPP Pertama", "KMKOP Dasar K3 Listrik", "KMKOP Land Clearing", "KMKOP Tenaga Teknis CPP / Tunnel", "KMKOP Izin Bekerja Pada Ruang Terbatas", "KMKOP Izin Pengangkatan dan Pengangkutan Material", "KMKOP Izin Bekerja di Dekat Panas"]};
 const norm=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
 const load=useCallback(async()=>{setLoading(true);setError("");setAccount(null);setItems([]);setPeople([]);setSelected(null);try{
 const {data:a,error:e}=await supabase.auth.getUser();if(e||!a?.user){router.replace("/login");return;}
 const {data:p,error:pe}=await supabase.from("profiles").select("id,full_name,role").eq("id",a.user.id).single();if(pe)throw pe;if(!["admin","mentor"].includes(p.role))throw new Error("Akses khusus Admin dan Mentor.");
 const {data:m,error:me}=await supabase.from("app_settings").select("maintenance_mode").eq("id",1).single();if(me)throw me;if(m.maintenance_mode!==false&&p.role!=="admin")throw new Error("Sistem sedang maintenance.");
 let programs=[],last=null;while(true){let q=supabase.from("ojt_programs").select("id,participant_id,site,mentor_id,start_date").eq("status","active").neq("participant_id",SIM).order("id").limit(500);if(p.role==="mentor")q=q.eq("mentor_id",p.id);if(last)q=q.gt("id",last);const {data,error}=await q;if(error)throw error;if(!data?.length)break;programs.push(...data);last=data.at(-1).id;}
 const ids=[...new Set(programs.map(x=>x.participant_id))],profiles=[];for(let i=0;i<ids.length;i+=100){const {data,error}=await supabase.from("profiles").select("id,full_name,role").in("id",ids.slice(i,i+100));if(error)throw error;profiles.push(...data);}
 const map=new Map(profiles.filter(x=>["participant","peserta"].includes(x.role)).map(x=>[x.id,x]));programs=programs.filter(x=>map.has(x.participant_id));const allowed=new Map(programs.map(x=>[x.id,x.participant_id]));
 const lists=await Promise.all(Object.keys(TABLES).map(k=>fetchRows(k)));const records=lists.flat().filter(x=>allowed.get(x.program_id)===x.participant_id).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 setPeople(programs.map(x=>({...x,name:map.get(x.participant_id).full_name})).sort((a,b)=>String(a.name).localeCompare(String(b.name))));setItems(records);setAccount({...p,email:a.user.email});
 }catch(e){setError(e.message||"Gagal memuat data");}finally{setLoading(false);}},[router]);
 useEffect(()=>{load();},[load]);
 async function logout(){setLoggingOut(true);setAccount(null);setItems([]);setPeople([]);const {error}=await supabase.auth.signOut();if(error){setError(error.message);setLoggingOut(false);}else router.replace("/login");}
 const visible=people.filter(p=>(site==="all"||p.site===site)&&[p.name,p.site,...items.filter(r=>r.program_id===p.id).map(r=>r.sid)].join(" ").toLowerCase().includes(search.toLowerCase()));
 const rows=items.filter(r=>visible.some(p=>p.id===r.program_id));
 const current=(p,k,t)=>{const matches=rows.filter(r=>r.program_id===p.id&&r.kind===k&&norm(r.title)===norm(t));return matches.find(r=>r.verification_status==="approved"&&validity(r)!=="Expired"&&validity(r)!=="Tidak diketahui")||matches[0];};
 const state=r=>!r?"Belum input":r.verification_status!=="approved"?label(r.verification_status):validity(r);
 const valid=r=>r?.verification_status==="approved"&&["Berlaku","Segera expired"].includes(validity(r));
 const count=(p,k)=>types[k].filter(t=>valid(current(p,k,t))).length;
 const chosen=visible.find(p=>p.id===selected)||visible[0];
 const history=rows.filter(r=>(report!=="verified"||!!r.verified_at)&&(report!=="validity"||r.verification_status==="approved")&&(status==="all"||r.verification_status===status)&&(expiry==="all"||validity(r)===expiry)&&(!from||String(r.created_at).slice(0,10)>=from)&&(!to||String(r.created_at).slice(0,10)<=to));
 function exportCSV(){const cell=v=>'"'+String(v??"").replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';const data=[["Nama","SID","Site","Jenis","Dokumen","Status","Masa berlaku","Expired","Pengajuan","Verifikasi"],...history.map(r=>[r.full_name,r.sid,r.site,r.kind,r.title,label(r.verification_status),validity(r),r.expired_date,r.created_at,r.verified_at])].map(r=>r.map(cell).join(",")).join("\r\n");const url=URL.createObjectURL(new Blob(["\uFEFF",data],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="monitoring-lisensi-kompetensi.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function documentLink(r){setPreview(null);setActive(r);setPreviewError("");const seq=++previewSeq.current;try{const {data,error}=await supabase.storage.from("participant-credentials").createSignedUrl(r.document_path,300);if(error)throw error;if(seq===previewSeq.current)setPreview(data.signedUrl);}catch(e){if(seq===previewSeq.current)setPreviewError(e.message);}}
 const [reportPreview,setReportPreview]=useState(null);
 const [pdfBusy,setPdfBusy]=useState(false),[pdfError,setPdfError]=useState("");
 const dateWita=v=>v?new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Makassar",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(v)):"—";
 const siteRows=[...new Set(visible.map(p=>p.site))].map(st=>{const rr=rows.filter(r=>visible.some(p=>p.id===r.program_id&&p.site===st));return [st,visible.filter(p=>p.site===st).length,rr.filter(valid).length,rr.filter(r=>r.verification_status==="pending").length,rr.filter(r=>r.verification_status==="approved"&&validity(r)==="Expired").length];});
 function openReport(mode=report){
 const title=({submitted:"Riwayat Pengajuan",verified:"Riwayat Verifikasi",validity:"Laporan Masa Berlaku",site:"Rekap per Site",matrix:"Matriks "+kind})[mode]||"Riwayat Pengajuan";
 const stamp=new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",dateStyle:"long",timeStyle:"short"}).format(new Date())+" WITA";
 const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Makassar"}).format(new Date());
 const headers=mode==="matrix"?["No.","Nama peserta","Site",...types[kind]]:mode==="site"?["Site","Program aktif","Berlaku","Pending","Expired"]:["No.","Nama peserta","SID","Site","Dokumen","Pengajuan","Verifikasi","Expired","Sisa hari","Status"];
 const data=mode==="matrix"?visible.map((p,i)=>[i+1,p.name,p.site,...types[kind].map(t=>state(current(p,kind,t)))]):mode==="site"?siteRows:history.map((r,i)=>[i+1,r.full_name,r.sid||"—",r.site,r.title,dateWita(r.created_at),dateWita(r.verified_at),r.expired_date||"—",r.expired_date?Math.round((Date.parse(r.expired_date)-Date.parse(day))/86400000):"—",state(r)]);
 const summary=mode==="matrix"?[]:mode==="site"?[]:["Berlaku","Pending","Segera expired","Expired","Ditolak"].map(st=>[st,history.filter(r=>state(r)===st).length]);
 setPdfError("");
 setReportPreview({mode,matrixKind:kind,title,stamp,headers,data,summary,filters:`Site: ${site==="all"?"Semua":site} · Pencarian: ${search||"Semua"}${mode==="matrix"||mode==="site"?"":` · Verifikasi: ${status==="all"?"Semua":label(status)} · Masa berlaku: ${expiry==="all"?"Semua":expiry} · Tanggal pengajuan: ${from||"Awal"} – ${to||"Akhir"}`}`});
 }
 async function exportReportPDF(){
  if(!reportPreview||pdfBusy)return;
  setPdfBusy(true);setPdfError('');
  try{
   const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')]);
   const r=reportPreview, matrix=r.mode==='matrix', doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
   const W=297,H=210,M=10, green=[6,76,55], gold=[211,173,65];
   const clean=v=>String(v??'-').replace(/[—–]/g,'-');
   const palette={'Berlaku':['V',[218,245,226],[10,99,51]],'Pending':['P',[255,241,199],[133,87,10]],'Segera expired':['H30',[255,231,170],[133,87,10]],'Expired':['E',[253,222,222],[153,27,27]],'Ditolak':['T',[253,222,222],[153,27,27]],'Belum input':['-',[242,245,244],[100,116,110]],'Tidak diketahui':['?',[242,245,244],[100,116,110]]};
   const codes=r.headers.slice(3).map((_,i)=>(r.matrixKind==='Lisensi'?'L':'K')+(i+1));
   const totals=Object.fromEntries(Object.keys(palette).map(k=>[k,0]));
   if(matrix)r.data.forEach(row=>row.slice(3).forEach(v=>{if(v in totals)totals[v]++;}));
   function header(){
    doc.setFillColor(...green);doc.rect(0,0,W,23,'F');doc.setFillColor(...gold);doc.rect(0,23,W,1.5,'F');
    doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('ERG',M,11);doc.setFontSize(9);doc.text('Emergency Response Group | PT Berau Coal',M,17);
    doc.setFontSize(15);doc.text('OJT MineTrack v2.0',W-M,12,{align:'right'});
    doc.setTextColor(...green);doc.setFontSize(15);doc.text(r.title.toUpperCase(),M,33);
    doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text(clean(r.stamp+' | '+accountRole),M,39);
    doc.text(doc.splitTextToSize(clean(r.filters),W-2*M).slice(0,2),M,44);
    if(matrix){const stats=[['Program aktif',r.data.length],['Jenis '+r.matrixKind,codes.length],...Object.entries(totals).map(([k,v])=>[k,v])];const w=(W-2*M)/stats.length;stats.forEach(([k,v],i)=>{const x=M+i*w;doc.setFillColor(...(palette[k]?.[1]||[232,243,237]));doc.roundedRect(x,53,w-1,13,1,1,'F');doc.setTextColor(...green);doc.setFontSize(7);doc.text(k,x+2,57);doc.setFontSize(12);doc.setFont('helvetica','bold');doc.text(String(v),x+2,63);doc.setFont('helvetica','normal');});}
   }
   const columns=matrix?{0:{cellWidth:9,halign:'center'},1:{cellWidth:53},2:{cellWidth:22,halign:'center'},...Object.fromEntries(codes.map((_,i)=>[i+3,{cellWidth:193/codes.length,halign:'center'}]))}:r.headers.length===10?{0:{cellWidth:9},1:{cellWidth:40},2:{cellWidth:20},3:{cellWidth:20},4:{cellWidth:65},5:{cellWidth:25},6:{cellWidth:25},7:{cellWidth:25},8:{cellWidth:20},9:{cellWidth:28}}:{};
   autoTable(doc,{head:[matrix?[...r.headers.slice(0,3),...codes]:r.headers],body:r.data.map(row=>row.map(clean)),startY:matrix?70:53,margin:{top:matrix?70:53,left:M,right:M,bottom:matrix?58:18},theme:'grid',showHead:'everyPage',rowPageBreak:'avoid',styles:{font:'helvetica',fontSize:matrix?8:8,cellPadding:matrix?1.1:2,overflow:'linebreak',valign:'middle',lineColor:[213,225,219],lineWidth:.15,textColor:[30,55,46]},headStyles:{fillColor:green,textColor:255,fontStyle:'bold',halign:'center'},alternateRowStyles:{fillColor:[241,247,243]},columnStyles:columns,didParseCell(d){if(d.section==='body'&&(matrix?d.column.index>=3:r.headers[d.column.index]==='Status')){const p=palette[d.cell.raw];if(p){d.cell.styles.fillColor=p[1];d.cell.styles.textColor=p[2];d.cell.styles.fontStyle='bold';d.cell.styles.halign='center';if(matrix)d.cell.text=[p[0]];}}},willDrawPage:header,didDrawPage(){if(matrix){let y=156;doc.setTextColor(...green);doc.setFont('helvetica','bold');doc.setFontSize(8);doc.text('KETERANGAN STATUS',M,y);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.text('V Berlaku | P Pending | H30 Segera expired | E Expired | T Ditolak | - Belum input | ? Tidak diketahui',M,y+5);doc.setFont('helvetica','bold');doc.text('DAFTAR '+r.matrixKind.toUpperCase(),M,y+11);doc.setFont('helvetica','normal');r.headers.slice(3).forEach((name,i)=>{const col=i%2,row=Math.floor(i/2);doc.text(clean(codes[i]+'  '+name),M+col*139,y+16+row*4.2);});}}});
   const pages=doc.getNumberOfPages();for(let i=1;i<=pages;i++){doc.setPage(i);doc.setDrawColor(...gold);doc.line(M,H-9,W-M,H-9);doc.setTextColor(80);doc.setFontSize(7);doc.text('OJT MineTrack | Data program aktif sesuai filter',M,H-5);doc.text(`${i} / ${pages}`,W-M,H-5,{align:'right'});}
   doc.save('OJT-MineTrack-'+r.title.replace(/[^a-zA-Z0-9]+/g,'-')+'.pdf');
  }catch(e){setPdfError('Gagal membuat PDF: '+(e.message||e));}finally{setPdfBusy(false);}
 }

 function exportReportExcel(){
  if(!reportPreview)return;
  const r=reportPreview,n=r.headers.length;
  const esc=v=>String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const statuses={Berlaku:"Good",Pending:"Warn",Expired:"Bad",Ditolak:"Bad","Segera expired":"Warn","Belum input":"Muted","Tidak diketahui":"Muted"};
  const cell=(v,s,merge=0)=>`<Cell ss:StyleID="${s}"${merge?` ss:MergeAcross="${merge}"`:""}><Data ss:Type="${typeof v==="number"&&Number.isFinite(v)?"Number":"String"}">${esc(v)}</Data></Cell>`;
  const band=(v,s,h)=>`<Row ss:Height="${h}">${cell(v,s,n-1)}</Row>`;
  const widths={"No.":38,"Nama peserta":185,SID:75,Site:70,Dokumen:260,Pengajuan:90,Verifikasi:90,Expired:90,"Sisa hari":65,Status:105,"Program aktif":90};
  const style=(id,fill,color,bold=false,align="Left",size=10,border=true)=>`<Style ss:ID="${id}"><Alignment ss:Horizontal="${align}" ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Calibri" ss:Size="${size}" ss:Color="${color}" ss:Bold="${bold?1:0}"/><Interior ss:Color="${fill}" ss:Pattern="Solid"/>${border?'<Borders>'+['Bottom','Left','Right','Top'].map(p=>`<Border ss:Position="${p}" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#DCE5E1"/>`).join('')+'</Borders>':''}</Style>`;
  const styles=[style("Title","#064E3B","#FFFFFF",true,"Left",17,false),style("Subtitle","#D4AF37","#16352C",true,"Left",14,false),style("Meta","#F0F5F2","#34564B",false,"Left",10,false),style("Head","#07563E","#FFFFFF",true,"Center"),style("Body","#FFFFFF","#243B34"),style("Alt","#F2F7F4","#243B34"),style("Center","#FFFFFF","#243B34",false,"Center"),style("CenterAlt","#F2F7F4","#243B34",false,"Center"),style("Good","#D1FAE5","#065F46",true,"Center"),style("Warn","#FEF3C7","#92400E",true,"Center"),style("Bad","#FEE2E2","#991B1B",true,"Center"),style("Muted","#E5E7EB","#4B5563",false,"Center"),style("Total","#DCECE4","#064E3B",true)].join("");
  const body=r.data.map((values,i)=>`<Row ss:Height="${r.headers.includes("Dokumen")?34:32}">${values.map((v,j)=>cell(v,statuses[v]||(["Nama peserta","Dokumen"].includes(r.headers[j])?(i%2?"Alt":"Body"):(i%2?"CenterAlt":"Center")))).join("")}</Row>`).join("");
  const xml=`<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:x="urn:schemas-microsoft-com:office:excel"><Styles>${styles}</Styles><Worksheet ss:Name="Laporan"><Table>${r.headers.map(h=>`<Column ss:Width="${widths[h]||125}"/>`).join("")}${band("EMERGENCY RESPONSE GROUP · PT BERAU COAL","Title",32)}${band("OJT MineTrack | "+r.title,"Subtitle",26)}${band(r.stamp,"Meta",22)}${band(r.filters,"Meta",34)}<Row ss:Height="${r.headers.length>10?72:36}">${r.headers.map(h=>cell(h,"Head")).join("")}</Row>${body}${band("Total baris: "+r.data.length,"Total",24)}${r.summary.map(v=>`<Row ss:Height="22">${cell(v[0],statuses[v[0]]||"Body")}${cell(v[1],"Center")}</Row>`).join("")}</Table><WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><FreezePanes/><FrozenNoSplit/><SplitHorizontal>5</SplitHorizontal><TopRowBottomPane>5</TopRowBottomPane><ActivePane>2</ActivePane><PageSetup><Layout x:Orientation="Landscape"/><PageMargins x:Bottom="0.35" x:Left="0.25" x:Right="0.25" x:Top="0.35"/></PageSetup><FitToPage/><Print><FitWidth>1</FitWidth><FitHeight>0</FitHeight></Print></WorksheetOptions></Worksheet></Workbook>`;
  const url=URL.createObjectURL(new Blob([xml],{type:"application/vnd.ms-excel"}));const a=document.createElement("a");a.href=url;a.download="OJT-MineTrack-Laporan.xml";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }

 const symbols={"Berlaku":"✓","Pending":"◷","Segera expired":"!","Expired":"×","Ditolak":"×","Belum input":"—","Tidak diketahui":"?"};
 const matrix=<><div className="mc-scroll mc-matrix"><table><thead><tr><th>No.</th><th>Nama peserta / Site</th>{types[kind].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{visible.map((p,i)=><tr key={p.id}><td>{i+1}</td><td><button className="mc-name" onClick={()=>{setSelected(p.id);setView("list");}}><strong>{p.name}</strong><small>{p.site}</small></button></td>{types[kind].map(t=>{const st=state(current(p,kind,t));return <td key={t}><span className="mc-status mc-symbol" data-state={st} title={st} aria-label={st}>{symbols[st]||"?"}</span></td>})}</tr>)}</tbody></table></div><div className="mc-legend">{Object.entries(symbols).map(([st,ic])=><span key={st}><span className="mc-status mc-symbol" data-state={st}>{ic}</span> {st}</span>)}</div><button className="mc-link" onClick={()=>openReport("matrix")}>Preview / Export matriks</button></>;

 const cards=<section className="vk-panel mc-detail">{chosen?<><h2>{chosen.name}</h2><p>Site: {chosen.site} · Lisensi {count(chosen,"Lisensi")}/3 · Kompetensi {count(chosen,"Kompetensi")}/11</p><div className="mc-tabs mc-sub">{Object.keys(types).map(k=><button key={k} className={cardKind===k?"mc-active":""} onClick={()=>setCardKind(k)}>Kartu {k}</button>)}</div><div className="mc-cards">{types[cardKind].map(t=>current(chosen,cardKind,t)).filter(Boolean).map(r=><article key={r.id} className="mc-card"><small>ERG · PT BERAU COAL</small><h3>{r.title}</h3><strong>{chosen.name}</strong><p>SID: {r.sid||"—"} · Site: {r.site||chosen.site}</p><p>Expired: {r.expired_date||"—"}</p><span className="mc-status" data-state={state(r)}>{state(r)}</span><p>Verifikasi: {label(r.verification_status)}</p>{r.document_path&&<button onClick={()=>documentLink(r)}>Lihat dokumen</button>}</article>)}</div>{!types[cardKind].some(t=>current(chosen,cardKind,t))&&<p className="mc-empty">Belum ada pengajuan {cardKind.toLowerCase()}.</p>}</>:<p>Pilih peserta.</p>}</section>;
 const pending=rows.filter(r=>r.verification_status==="pending").length;
 const expired=rows.filter(r=>r.verification_status==="approved"&&validity(r)==="Expired").length;
 const soon=rows.filter(r=>valid(r)&&validity(r)==="Segera expired").length;
 const coverage=(k,t)=>visible.filter(p=>valid(current(p,k,t))).length;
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
                  navigate("/mentor/jadwal-kegiatan");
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
                onClick={() => navigate("/mentor/monitoring-kegiatan")}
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
              <button type="button" className="vkerg-nav-item active" onClick={() => navigate("/mentor/monitoring-lisensi-kompetensi")}><Icon name="shield" size={19}/><span>Monitoring Lisensi &amp; Kompetensi</span></button>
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
                  navigate("/mentor/peserta-ojt");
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
              {!isAdmin && <button
                type="button"
                className="vkerg-nav-item"
                onClick={() => navigate("/mentor/persetujuan-peserta")}
              >
                <Icon name="check" size={19} />
                <span>Persetujuan Peserta</span>
              </button>}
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

<section className="vk-main"><div className="vk-mobile-head"><strong>OJT MineTrack</strong><button onClick={()=>setMenuOpen(true)}>☰</button></div><header className="vk-page-head"><div><div className="vk-eyebrow">EMERGENCY RESPONSE GROUP · PT BERAU COAL</div><h1>Monitoring Lisensi &amp; Kompetensi</h1><p>Pemantauan dokumen peserta OJT</p></div></header>{error&&<div className="vk-alert error">{error}</div>}{loading?<p>Memuat data...</p>:account&&<><div className="mc-tabs">{["Monitoring","Daftar & Matriks Peserta","Riwayat & Laporan"].map((t,i)=><button key={t} className={tab===i?"mc-active":""} onClick={()=>{setTab(i);setStatus("all");setExpiry("all");setFrom("");setTo("");setReport("");}}>{t}</button>)}</div><section className="vk-panel mc-filters"><input placeholder="Cari nama / SID" value={search} onChange={e=>setSearch(e.target.value)}/><select value={site} onChange={e=>setSite(e.target.value)}><option value="all">Semua site</option>{[...new Set(people.map(p=>p.site))].filter(Boolean).map(s=><option key={s}>{s}</option>)}</select><button onClick={load}>Refresh</button></section>{tab===0&&<><div className="mc-metrics">{[["Program aktif",visible.length,"users"],["Dokumen berlaku",rows.filter(valid).length,"shield"],["Pending",pending,"file"],["H-30",soon,"calendar"],["Expired",expired,"warning"]].map(([l,n,ic])=><article className="mc-metric" key={l}><span><Icon name={ic} size={24}/></span><div><small>{l}</small><strong>{n}</strong></div></article>)}</div><div className="mc-coverage">{Object.keys(types).map(k=><section className="vk-panel" key={k}><h2>Cakupan {k}</h2><div className="mc-coverage-list">{types[k].filter(t=>k==="Lisensi"||expanded||coverage(k,t)>0).map(t=><div key={t} className="mc-bar"><div><span>{t}</span><strong>{coverage(k,t)}/{visible.length}</strong></div><progress max={visible.length||1} value={coverage(k,t)}/></div>)}</div>{k==="Kompetensi"&&<button className="mc-link" onClick={()=>setExpanded(!expanded)}>{expanded?"Ringkas":"Lihat semua 11 jenis"}</button>}<p className="mc-note">Cakupan dokumen berlaku, bukan persyaratan wajib.</p></section>)}</div><section className="vk-panel mc-attention"><Icon name="warning" size={28}/><div><h2>Perhatian khusus</h2><p>{pending} pengajuan menunggu verifikasi · {soon} dokumen H-30 · {expired} expired</p></div><button className="mc-link" onClick={()=>{setTab(2);setReport("validity");setExpiry("all");}}>Lihat laporan</button></section></>}
 {tab===1&&<><div className="mc-tabs mc-sub"><button className={view==="list"?"mc-active":""} onClick={()=>setView("list")}>Daftar Peserta</button><button className={view==="matrix"?"mc-active":""} onClick={()=>setView("matrix")}>Matriks Peserta</button></div>{view==="list"?<div className="mc-split"><section className="vk-panel"><h2>Daftar peserta ({visible.length})</h2><div className="mc-people">{visible.map(p=><button className={`mc-person ${chosen?.id===p.id?"mc-selected":""}`} key={p.id} onClick={()=>setSelected(p.id)}><Icon name="user"/><span><strong>{p.name}</strong><small>{p.site} · L {count(p,"Lisensi")}/3 · K {count(p,"Kompetensi")}/11</small></span></button>)}</div></section>{cards}</div>:<section className="vk-panel"><h2>Matriks peserta</h2><p>Cakupan jenis berlaku, bukan persyaratan wajib.</p><div className="mc-tabs mc-sub">{Object.keys(types).map(k=><button key={k} className={kind===k?"mc-active":""} onClick={()=>setKind(k)}>{k}</button>)}</div>{matrix}</section>}</>}
 {tab===2&&<><div className="mc-report-grid">{[["submitted","Riwayat pengajuan","clipboard"],["verified","Riwayat verifikasi","shield"],["validity","Laporan masa berlaku","calendar"],["site","Rekap per site","chart"]].map(([v,l,ic])=><button key={v} className={report===v?"mc-selected":""} onClick={()=>{setReport(v);setStatus("all");setExpiry("all");setFrom("");setTo("");}}><Icon name={ic} size={30}/><strong>{l}</strong></button>)}</div>{report==="site"?<section className="vk-panel"><h2>Rekap per site</h2><button className="mc-link" onClick={()=>openReport("site")}>Preview Laporan</button><div className="mc-scroll"><table><thead><tr>{["Site","Program aktif","Berlaku","Pending","Expired"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{[...new Set(visible.map(p=>p.site))].map(st=>{const rr=rows.filter(r=>visible.some(p=>p.id===r.program_id&&p.site===st));return <tr key={st}><td>{st}</td><td>{visible.filter(p=>p.site===st).length}</td><td>{rr.filter(valid).length}</td><td>{rr.filter(r=>r.verification_status==="pending").length}</td><td>{rr.filter(r=>r.verification_status==="approved"&&validity(r)==="Expired").length}</td></tr>})}</tbody></table></div></section>:report?<section className="vk-panel"><h2>{({submitted:"Riwayat pengajuan",verified:"Riwayat verifikasi",validity:"Laporan masa berlaku"})[report]}</h2><p>Data program aktif; bukan audit log perubahan atau bukti perpanjangan.</p><div className="mc-filters"><select value={status} onChange={e=>setStatus(e.target.value)}>{["all","pending","approved","rejected"].map(s=><option key={s} value={s}>{s==="all"?"Semua verifikasi":label(s)}</option>)}</select><select value={expiry} onChange={e=>setExpiry(e.target.value)}>{["all","Berlaku","Segera expired","Expired"].map(s=><option key={s} value={s}>{s==="all"?"Semua masa berlaku":s}</option>)}</select><label>Dari <input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Sampai <input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button onClick={()=>openReport()}>Preview Laporan</button><button onClick={exportCSV}>Export CSV</button></div><div className="mc-scroll"><table><thead><tr>{["Peserta","Dokumen","Pengajuan","Verifikasi","Expired","Status"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{history.map(r=><tr key={r.kind+r.id}><td>{r.full_name}</td><td>{r.title}</td><td>{String(r.created_at||"").slice(0,10)}</td><td>{String(r.verified_at||"").slice(0,10)||"—"}</td><td>{r.expired_date}</td><td>{state(r)}</td></tr>)}</tbody></table></div></section>:<section className="vk-panel"><p>Pilih kategori laporan untuk melihat rincian.</p><button className="mc-link" onClick={exportCSV}>Export seluruh pengajuan (CSV)</button></section>}</>}
 </>}{active&&<div className="vk-dialog-backdrop"><section className="vk-dialog"><h2>{active.title}</h2>{preview?<a href={preview} target="_blank" rel="noreferrer">Buka dokumen (5 menit)</a>:<p>{previewError||"Memuat dokumen..."}</p>}<button onClick={()=>{++previewSeq.current;setActive(null);setPreview(null);}}>Tutup</button></section></div>}</section></div>{reportPreview&&<div className="mc-report-overlay" role="dialog" aria-modal="true" aria-label="Preview laporan"><div className="mc-report-actions"><button onClick={()=>setReportPreview(null)}>Tutup</button><button disabled={pdfBusy} onClick={exportReportPDF}>{pdfBusy?"Membuat PDF...":"Download PDF"}</button>{pdfError&&<span role="alert">{pdfError}</span>}<button onClick={exportReportExcel}>Export Excel (XML)</button></div><article className="mc-paper"><header><strong>ERG · Emergency Response Group<br/>PT Berau Coal</strong><h1>{reportPreview.title}</h1><p>Lisensi &amp; Kompetensi Peserta OJT</p></header><p>{reportPreview.filters}</p><p>Dicetak: {reportPreview.stamp} · {accountRole}</p><table><thead><tr>{reportPreview.headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{reportPreview.data.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j} data-report-state={v}>{v}</td>)}</tr>)}</tbody></table><h3>Ringkasan laporan · {reportPreview.data.length} baris</h3><div className="mc-paper-summary">{reportPreview.summary.map(([l,n])=><span key={l}>{l}: <strong>{n}</strong></span>)}</div><p>Data program aktif sesuai filter; bukan audit log atau bukti perpanjangan. Sisa hari dihitung berdasarkan tanggal WITA.</p><footer>OJT MineTrack v2.0 · Emergency Response Group – PT Berau Coal</footer></article></div>}</main>;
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

.mc-tabs,.mc-filters{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.mc-tabs button,.mc-filters button,.mc-person,.mc-card button,.mc-scroll button{border:1px solid var(--vk-border);border-radius:8px;padding:9px;background:var(--vk-surface);color:var(--vk-text)}.mc-tabs .mc-active{background:#087c58;color:white}.mc-filters input,.mc-filters select{padding:8px;border:1px solid var(--vk-border);border-radius:8px;background:var(--vk-surface);color:var(--vk-text)}.mc-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}.mc-scroll{overflow:auto}.mc-scroll table{border-collapse:collapse;width:100%;font-size:12px}.mc-scroll th,.mc-scroll td{padding:9px;border-bottom:1px solid var(--vk-border);text-align:left}.mc-person{display:block;width:100%;text-align:left;margin:5px 0}.mc-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}.mc-card{background:linear-gradient(135deg,#103b32,#071e1c);color:#fff;border:1px solid #bba04d;border-radius:12px;padding:14px}.mc-card small{color:#f4cc57}.mc-status{display:inline-block;padding:4px 7px;border-radius:6px;background:#52615e;color:white;font-size:11px;white-space:nowrap}.mc-status[data-state="Berlaku"]{background:#087c58}.mc-status[data-state="Segera expired"]{background:#9b650b}.mc-status[data-state="Expired"],.mc-status[data-state="Ditolak"]{background:#a52c35}.mc-bar{display:grid;gap:4px;margin:8px 0}.mc-bar progress{width:100%;accent-color:#009e60}.mc-card button{display:block;margin-top:8px}@media(max-width:1100px){.mc-split{grid-template-columns:1fr}}

.vk-root{--vk-bg:#092d28;--vk-panel:#123b34;--vk-surface:#19463d;--vk-border:#356057}.vk-main{min-width:0}.vk-page-head{background-image:linear-gradient(90deg,#07392e 35%,#07392eaa),url('/background-erg.png.PNG');background-size:cover;background-position:center}.mc-tabs:not(.mc-sub)>button{flex:1;min-height:48px;font-weight:700}.mc-tabs:not(.mc-sub) .mc-active{background:#f5e8c9;color:#17352d;border-color:#e5c46c}.mc-metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}.mc-metric{display:flex;align-items:center;gap:12px;background:var(--vk-panel);border:1px solid var(--vk-border);border-radius:12px;padding:16px;min-width:0}.mc-metric>span{color:var(--vk-green)}.mc-metric small,.mc-metric strong{display:block}.mc-metric strong{font-size:28px}.mc-coverage{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px}.mc-bar>div{display:flex;justify-content:space-between;gap:8px}.mc-coverage-list{max-height:290px;overflow:auto}.mc-note{font-size:12px;color:var(--vk-muted)}.mc-link{border:1px solid var(--vk-border);border-radius:8px;background:var(--vk-surface);color:var(--vk-text);padding:9px 14px}.mc-attention{display:flex;align-items:center;gap:14px;margin-top:14px}.mc-attention>svg{color:#e5c46c;flex:none}.mc-attention>div{flex:1}.mc-attention h2,.mc-attention p{margin:0}.mc-split{grid-template-columns:minmax(220px,1fr) minmax(0,2fr);align-items:start}.mc-people{max-height:440px;overflow-y:auto;overscroll-behavior:contain;padding-right:5px}.mc-person{display:flex;align-items:center;gap:10px;min-height:62px}.mc-person svg{flex:none}.mc-person small{display:block;color:inherit;opacity:.8}.mc-selected{background:#087c58!important;color:white!important;border-color:#39c891!important}.mc-detail{min-height:360px}.mc-cards{grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));max-height:520px;overflow:auto}.mc-card{max-width:430px;min-height:190px;background:linear-gradient(145deg,#07563e,#042c25 75%,#8b702b);padding:20px}.mc-card h3{font-size:20px}.mc-empty{padding:30px;text-align:center;color:var(--vk-muted)}.mc-report-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:16px 0}.mc-report-grid button{display:grid;justify-items:center;gap:12px;padding:24px 12px;border:1px solid var(--vk-border);border-radius:12px;background:var(--vk-panel);color:var(--vk-text)}.mc-report-grid svg{color:var(--vk-green)}.mc-scroll{max-height:520px}.mc-scroll th{position:sticky;top:0;background:var(--vk-panel);z-index:1}.vk-root .vkerg-sidebar{background-size:cover,auto 55%;background-image:linear-gradient(180deg,#092d28 0%,#092d28 52%,#092d28b0 75%,#092d2840 100%),url('/background-erg.png.PNG')}
@media(max-width:1200px){.mc-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:900px){.mc-split{grid-template-columns:1fr}.mc-people{max-height:280px}.mc-report-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.mc-metrics,.mc-coverage{grid-template-columns:repeat(2,minmax(0,1fr))}.mc-coverage{grid-template-columns:1fr}.mc-metric{padding:10px;gap:6px}.mc-attention{flex-wrap:wrap}.mc-tabs:not(.mc-sub)>button{flex-basis:100%}.mc-card{max-width:none}}

.mc-matrix table{border-collapse:separate;border-spacing:0;min-width:850px}.mc-matrix th,.mc-matrix td{text-align:center}.mc-matrix th:first-child,.mc-matrix td:first-child{position:sticky;left:0;width:42px;min-width:42px;background:var(--vk-panel);z-index:2}.mc-matrix th:nth-child(2),.mc-matrix td:nth-child(2){position:sticky;left:42px;min-width:185px;width:185px;text-align:left;background:var(--vk-panel);z-index:2;box-shadow:2px 0 0 var(--vk-border)}.mc-matrix thead th{z-index:3}.mc-matrix thead th:nth-child(-n+2){z-index:4}.mc-matrix .mc-name{border:0;background:none;text-align:left;padding:3px 0;width:100%;white-space:normal}.mc-name strong,.mc-name small{display:block}.mc-name small{color:var(--vk-muted);font-size:11px}.mc-symbol{min-width:25px;text-align:center;font-size:15px;padding:2px 6px}.mc-symbol[data-state="Belum input"]{background:transparent;color:var(--vk-muted)}.mc-status[data-state="Pending"]{background:#946315;color:white}.mc-legend{display:flex;flex-wrap:wrap;gap:12px;margin:14px 0;font-size:12px}.mc-report-overlay{position:fixed;inset:0;z-index:2000;background:#e5ebe7;overflow:auto;padding:20px;color:#17352d}.mc-report-actions{display:flex;gap:10px;flex-wrap:wrap;max-width:1200px;margin:0 auto 15px}.mc-report-actions button{background:#07563e;color:white;border:0;border-radius:7px;padding:10px 15px}.mc-paper{background:white;color:#17352d;max-width:1200px;margin:auto;padding:24px;overflow:auto}.mc-paper header{border-top:8px solid #07563e;border-bottom:3px solid #d9b74c;padding:15px 0}.mc-paper h1{margin:10px 0 0;text-transform:uppercase}.mc-paper table{width:100%;border-collapse:collapse;font-size:11px}.mc-paper th{background:#07563e;color:white}.mc-paper td,.mc-paper th{border:1px solid #cbd5d0;padding:8px;text-align:left;overflow-wrap:anywhere}.mc-paper tbody tr:nth-child(even){background:#f0f5f2}.mc-paper td[data-report-state="Berlaku"]{background:#d1fae5}.mc-paper td[data-report-state="Pending"],.mc-paper td[data-report-state="Segera expired"]{background:#fef3c7}.mc-paper td[data-report-state="Expired"],.mc-paper td[data-report-state="Ditolak"]{background:#fee2e2}.mc-paper-summary{display:flex;gap:14px;flex-wrap:wrap}.mc-paper footer{border-top:2px solid #d9b74c;margin-top:20px;padding-top:10px}@media print{@page{size:A4 landscape;margin:10mm}body:has(.mc-report-overlay){margin:0!important;background:white!important}body:has(.mc-report-overlay) *{visibility:hidden}body:has(.mc-report-overlay) .mc-report-overlay,body:has(.mc-report-overlay) .mc-report-overlay *{visibility:visible}.vk-root:has(.mc-report-overlay)>.vk-layout,.mc-report-actions{display:none!important}.mc-report-overlay{position:absolute;inset:0;overflow:visible;padding:0;background:white}.mc-paper{max-width:none;padding:0;overflow:visible;print-color-adjust:exact;-webkit-print-color-adjust:exact}.mc-paper thead{display:table-header-group}.mc-paper tr{break-inside:avoid}.mc-paper table{font-size:9px}.mc-paper td,.mc-paper th{padding:5px}}
`;
