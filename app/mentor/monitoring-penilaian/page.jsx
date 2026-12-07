"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

// OJT MINETRACK V2.0 — MONITORING PENILAIAN ADMIN / MENTOR
// Route: app/mentor/monitoring-penilaian/page.jsx
// Read-only monitoring berbasis Week global 01–25.
// Ringkasan evaluasi + cetak mingguan (browser Print / Save as PDF),
// tanpa mengubah database, skor, marker, atau status verifikasi.

const TOTAL_WEEKS = 25;
const WEEK_01_START = "2026-09-12";
// Week 01: 12–18 Sep. Week 02 mulai 20 Sep (19 Sep tidak termasuk kalender).
const WEEK_02_START = "2026-09-20";
const PAGE_SIZE = 10;
const FETCH_CHUNK = 500;
const POSTTEST_RE = /\[\[OJT_POSTTEST_REVIEW_V1:([\s\S]*?)\]\]/g;
const PRACTICE_RE = /\[\[OJT_PRACTICE_REVIEW_V1:([\s\S]*?)\]\]/g;
const SAMAPTA_RE = /\[\[OJT_SAMAPTA_REVIEW_V1:([\s\S]*?)\]\]/g;
const SAMAPTA_TYPES = ["Lari 12 Menit", "Pull-Up", "Push-Up", "Sit-Up", "Shuttle Run"];
const TABS = [
  { key: "posttest", label: "Post-Test", subtitle: "Penilaian Teori", icon: "book" },
  { key: "praktik", label: "Praktik", subtitle: "Penilaian Praktik", icon: "clipboard" },
  { key: "samapta", label: "Samapta", subtitle: "Kesamaptaan Jasmani", icon: "shield" },
];

const normalize = (value) => String(value ?? "").trim().toLowerCase();
const normalizeKey = (value) => normalize(value).replace(/[^a-z0-9]/g, "");
const normalizeSite = (value) => String(value ?? "").trim().toUpperCase();

function roleOf(value) {
  const role = normalizeKey(value);
  if (["admin", "administrator", "superadmin"].includes(role)) return "admin";
  if (role === "mentor") return "mentor";
  return "unknown";
}

function isParticipantRole(value) {
  return ["participant", "peserta"].includes(normalize(value));
}

function isSimulationParticipant(profile) {
  return profile?.id === "a3d5a0aa-a3a6-4900-bddd-4591fd5e8b2f" || normalizeKey(profile?.full_name) === "simulasi01";
}

function parseDate(value) {
  const match = String(value ?? "").slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (date.getUTCFullYear() !== Number(match[1]) || date.getUTCMonth() !== Number(match[2]) - 1 || date.getUTCDate() !== Number(match[3])) return null;
  return date;
}

function addUtcDays(dateText, amount) {
  const date = parseDate(dateText);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function globalWeekInfo(number) {
  if (!Number.isInteger(number) || number < 1 || number > TOTAL_WEEKS) return null;
  const start = number === 1 ? WEEK_01_START : addUtcDays(WEEK_02_START, (number - 2) * 7);
  return { number, start, end: addUtcDays(start, 6) };
}

function weekForDate(dateText) {
  const day = String(dateText ?? "").slice(0, 10);
  if (!parseDate(day)) return null;
  for (let week = 1; week <= TOTAL_WEEKS; week += 1) {
    const period = globalWeekInfo(week);
    if (day >= period.start && day <= period.end) return week;
  }
  return null;
}

function todayWITA() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const part = (key) => parts.find((p) => p.type === key)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function currentGlobalWeek() {
  const today = todayWITA();
  const week = weekForDate(today);
  if (week !== null) return week;
  if (today < WEEK_01_START) return 1;
  if (today > "2027-03-06") return TOTAL_WEEKS;
  // Tanggal 19 September 2026 sengaja tidak masuk Week 01 atau 02.
  return 1;
}

function isProgramInWeek(program, period) {
  if (!program || !period) return false;
  const start = String(program.start_date || "").slice(0, 10);
  const end = String(program.end_date || "").slice(0, 10);
  return parseDate(start) !== null && start <= period.end &&
    (!parseDate(end) || end >= period.start);
}

function weekdayDate(period, utcDay) {
  if (!period) return null;
  for (let date = period.start; date <= period.end; date = addUtcDays(date, 1)) {
    if (parseDate(date)?.getUTCDay() === utcDay) return date;
  }
  return null;
}

function formatDate(value) {
  const date = parseDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString("id-ID", { maximumFractionDigits: digits }) : "—";
}

function initials(value) {
  return String(value || "Pengguna").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function decodeMeta(raw, regex) {
  let found = null;
  const pattern = new RegExp(regex.source, "g");
  for (const match of String(raw ?? "").matchAll(pattern)) {
    try {
      const parsed = JSON.parse(decodeURIComponent(match[1]));
      if (parsed && typeof parsed === "object") found = parsed;
    } catch {
      // Marker yang tidak valid diabaikan agar halaman monitoring tetap dapat dibuka.
    }
  }
  return found;
}

function stripMarker(raw, regex) {
  return String(raw ?? "").replace(new RegExp(regex.source, "g"), "").trim();
}

function parsePostTestNotes(raw) {
  const clean = stripMarker(raw, POSTTEST_RE)
    .replace(/\[\[OJT_POSTTEST_SYNC_V1:[\s\S]*?\]\]/g, "")
    .replace(/\r\n/g, "\n").trim();
  const lines = clean.split("\n");
  const first = lines[0]?.trim() || "";
  const match = first.match(/^Materi:\s*(.+)$/i);
  return {
    material: match?.[1]?.trim() || "Post-Test",
    description: match ? lines.slice(1).join("\n").trim() : clean,
  };
}

function getEvidence(raw, programId) {
  const pattern = /\[\[OJT_FILE_V1:([\s\S]*?)\]\]/g;
  const meta = decodeMeta(raw, pattern);
  const path = typeof meta?.path === "string" ? meta.path : "";
  if (!path.startsWith(`${programId}/`)) return null;
  return { name: String(meta?.name || "Dokumentasi Praktik"), path };
}

function postTestStatus(notes) {
  const meta = decodeMeta(notes, POSTTEST_RE);
  if (meta?.status === "pending") return "pending";
  if (meta?.status === "verified") return "verified";
  // Data historis sebelum marker persetujuan diperlakukan sebagai Verified.
  return "verified";
}

function practiceStatus(row) {
  const meta = decodeMeta(row.notes, PRACTICE_RE);
  if (meta?.status === "pending") return "pending";
  if (meta?.status === "verified" || (row.score !== null && row.score !== undefined)) return "verified";
  return "other";
}

function samaptaStatus(rows) {
  const pending = rows.some((row) => decodeMeta(row.notes, SAMAPTA_RE)?.status === "pending");
  const names = new Set(rows.map((row) => normalizeKey(row.test_type)));
  const complete = SAMAPTA_TYPES.every((name) => names.has(normalizeKey(name))) && rows.length === SAMAPTA_TYPES.length;
  if (pending) return { status: "pending", complete };
  return { status: complete ? "verified" : "other", complete };
}

async function fetchAllRows(table, columns, programIds) {
  const rows = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .in("program_id", programIds)
      .order("id", { ascending: true })
      .range(offset, offset + FETCH_CHUNK - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < FETCH_CHUNK) break;
    offset += FETCH_CHUNK;
  }
  return rows;
}

function buildSamaptaSessions(rows, programMap, peopleMap) {
  const grouped = new Map();
  for (const row of rows) {
    const date = String(row.test_date ?? "").slice(0, 10);
    const key = `${row.program_id}::${date}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }

  return [...grouped.entries()].map(([key, sourceRows]) => {
    const [programId, date] = key.split("::");
    const program = programMap.get(programId);
    const person = peopleMap.get(program?.participant_id);
    const rowsSorted = SAMAPTA_TYPES.map((type) => sourceRows.find((row) => normalizeKey(row.test_type) === normalizeKey(type))).filter(Boolean);
    const state = samaptaStatus(sourceRows);
    // Rumus penilaian Samapta asli: Nilai A = Lari; Nilai B =
    // rata-rata Pull-Up, Push-Up, Sit-Up, Shuttle Run; akhir (A+B)/2.
    // Jika komponen tidak lengkap, jangan memperkirakan nilai resmi.
    const componentScores = rowsSorted.map((row) =>
      row.score === null || row.score === undefined || row.score === ""
        ? null : Number(row.score)
    );
    const validScores = state.complete && componentScores.length === SAMAPTA_TYPES.length &&
      componentScores.every((value) => value !== null && Number.isFinite(value));
    const bScore = validScores
      ? componentScores.slice(1).reduce((sum, value) => sum + value, 0) / 4
      : null;
    const score = validScores ? (componentScores[0] + bScore) / 2 : null;
    return {
      id: `samapta-${programId}-${date}`,
      kind: "samapta",
      programId,
      participantId: program?.participant_id,
      person: person?.full_name || "Peserta OJT",
      department: person?.department || "—",
      site: program?.site || "—",
      date,
      title: "Samapta",
      score,
      status: state.status,
      complete: state.complete,
      rows: rowsSorted,
      verifiedAt: rowsSorted.map((row) => decodeMeta(row.notes, SAMAPTA_RE)?.reviewedAt).find(Boolean) || null,
      details: rowsSorted.map((row) => `${row.test_type}: ${formatNumber(row.result_value, 2)} ${row.result_unit || ""} · Skor ${formatNumber(row.score)}`).join("\n"),
    };
  });
}

async function fetchMonitoringData(user, role) {
  let programQuery = supabase
    .from("ojt_programs")
    .select("id,participant_id,mentor_id,site,status,start_date,end_date")
    .in("status", ["active", "approved"])
    .order("start_date", { ascending: false });
  if (role === "mentor") programQuery = programQuery.eq("mentor_id", user.id);

  const { data: rawPrograms, error: programError } = await programQuery;
  if (programError) throw new Error(`Program OJT: ${programError.message}`);

  const participantIds = [...new Set((rawPrograms || []).map((program) => program.participant_id).filter(Boolean))];
  if (!participantIds.length) return { programs: [], postTests: [], practices: [], samapta: [] };

  const { data: people, error: peopleError } = await supabase
    .from("profiles")
    .select("id,full_name,department,role")
    .in("id", participantIds);
  if (peopleError) throw new Error(`Profil peserta: ${peopleError.message}`);

  const peopleMap = new Map((people || []).map((person) => [person.id, person]));
  const programs = (rawPrograms || []).flatMap((program) => {
    const person = peopleMap.get(program.participant_id);
    if (!person || !isParticipantRole(person.role) || isSimulationParticipant(person)) return [];
    return [{ ...program, peserta: person }];
  });
  const programIds = programs.map((program) => program.id);
  if (!programIds.length) return { programs: [], postTests: [], practices: [], samapta: [] };

  const [postTests, practices, samaptaRows] = await Promise.all([
    fetchAllRows("post_test_scores", "id,program_id,test_date,score,notes,created_by,created_at", programIds),
    fetchAllRows("weekly_practice_scores", "id,program_id,practice_date,practice_name,score,notes,created_by,created_at", programIds),
    fetchAllRows("samapta_records", "id,program_id,test_date,test_type,result_value,result_unit,score,notes,outcome", programIds),
  ]);

  const programMap = new Map(programs.map((program) => [program.id, program]));
  const insideProgram = (date, program) => {
    const day = String(date ?? "").slice(0, 10);
    if (!parseDate(day) || !parseDate(program?.start_date)) return false;
    const start = String(program.start_date).slice(0, 10);
    const end = parseDate(program.end_date) ? String(program.end_date).slice(0, 10) : null;
    return day >= start && (!end || day <= end);
  };
  const validPostTests = postTests.filter((row) => insideProgram(row.test_date, programMap.get(row.program_id))).map((row) => {
    const program = programMap.get(row.program_id);
    const person = peopleMap.get(program?.participant_id);
    const parsed = parsePostTestNotes(row.notes);
    return {
      id: `posttest-${row.id}`,
      sourceId: row.id,
      kind: "posttest",
      programId: row.program_id,
      participantId: program?.participant_id,
      person: person?.full_name || "Peserta OJT",
      department: person?.department || "—",
      site: program?.site || "—",
      date: row.test_date,
      title: parsed.material,
      score: row.score,
      status: postTestStatus(row.notes),
      details: parsed.description,
      notes: row.notes || "",
      createdAt: row.created_at || "",
      review: decodeMeta(row.notes, POSTTEST_RE),
      verifiedAt: decodeMeta(row.notes, POSTTEST_RE)?.reviewedAt || null,
    };
  });

  const validPractices = practices.filter((row) => insideProgram(row.practice_date, programMap.get(row.program_id))).map((row) => {
    const program = programMap.get(row.program_id);
    const person = peopleMap.get(program?.participant_id);
    const review = decodeMeta(row.notes, PRACTICE_RE);
    return {
      id: `praktik-${row.id}`,
      sourceId: row.id,
      kind: "praktik",
      programId: row.program_id,
      participantId: program?.participant_id,
      person: person?.full_name || "Peserta OJT",
      department: person?.department || "—",
      site: program?.site || "—",
      date: row.practice_date,
      title: row.practice_name || "Penilaian Praktik",
      score: review?.submittedScore ?? row.score,
      status: practiceStatus(row),
      details: String(row.notes || "").replace(new RegExp(PRACTICE_RE.source, "g"), "").replace(/\[\[OJT_FILE_V1:[\s\S]*?\]\]/g, "").trim(),
      notes: row.notes || "",
      createdAt: row.created_at || "",
      review,
      verifiedAt: review?.reviewedAt || null,
      evidence: getEvidence(row.notes, row.program_id),
    };
  });

  const validSamaptaRows = samaptaRows.filter((row) => insideProgram(row.test_date, programMap.get(row.program_id)));
  const samapta = buildSamaptaSessions(validSamaptaRows, programMap, peopleMap);
  return { programs, postTests: validPostTests, practices: validPractices, samapta };
}

function Icon({ name, size = 19 }) {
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
    book: <><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22.5z" /><path d="M4 4.5v18M8 6h8M8 10h8" /></>,
    clipboard: <><rect x="5" y="5" width="14" height="16" rx="2" /><path d="M9 3h6v5H9zM9 13h6M9 17h5" /></>,
    refresh: <path d="M20 11a8 8 0 0 0-14-5L3 9M3 3v6h6M4 13a8 8 0 0 0 14 5l3-3" />,
    logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="M5 5l14 14M19 5 5 19" />,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 20h16" /></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    arrow: <path d="M19 12H5m7-7-7 7 7 7" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.file}</svg>;
}

// Statistik laporan lintas-jenis penilaian untuk Week terpilih.
// Pending tidak pernah masuk rata-rata resmi.
function summarizeWeekType(rows, programs) {
  const participantIds = new Set(programs.map((program) => program.participant_id));
  const attendedIds = new Set(rows.map((row) => row.participantId).filter(Boolean));
  const official = rows.filter((row) => row.status === "verified");
  const scores = official.map((row) => row.score)
    .filter((value) => value !== null && value !== undefined && value !== "")
    .map(Number).filter(Number.isFinite);
  return {
    participants: participantIds.size,
    attended: attendedIds.size,
    withoutRecord: Math.max(0, participantIds.size - attendedIds.size),
    total: rows.length,
    verified: official.length,
    pending: rows.filter((row) => row.status === "pending").length,
    other: rows.filter((row) => row.status === "other").length,
    average: scores.length ? scores.reduce((total, value) => total + value, 0) / scores.length : null,
  };
}

function reportScoreText(entries) {
  if (!entries.length) return "Belum tercatat";
  return entries.map((entry) => {
    if (entry.status === "pending") return `${entry.title}: Pending`;
    if (entry.status === "other") return `${entry.title}: Periksa`;
    return `${entry.title}: ${formatNumber(entry.score, 1)}`;
  }).join("; ");
}

function reportCountText(entries) {
  if (!entries.length) return "Belum tercatat";
  const verified = entries.filter((entry) => entry.status === "verified").length;
  const pending = entries.filter((entry) => entry.status === "pending").length;
  const other = entries.filter((entry) => entry.status === "other").length;
  const groups = [];
  if (verified) groups.push(`${verified} Verified`);
  if (pending) groups.push(`${pending} Pending`);
  if (other) groups.push(`${other} Periksa`);
  return groups.join("; ") || "Belum tercatat";
}

function StatusBadge({ status }) {
  const config = {
    verified: { label: "Terverifikasi", className: "verified" },
    pending: { label: "Menunggu", className: "pending" },
    other: { label: "Perlu Pemeriksaan", className: "other" },
    not_started: { label: "Belum Mengikuti", className: "not-started" },
  }[status] || { label: "Perlu Pemeriksaan", className: "other" };
  return <span className={`mp-status ${config.className}`}>{config.label}</span>;
}

export default function MonitoringPenilaianPage() {
  const router = useRouter();
  const refreshLock = useRef(false);
  const [account, setAccount] = useState(null);
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState("posttest");
  const [selectedWeek, setSelectedWeek] = useState(currentGlobalWeek);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [siteFilter, setSiteFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [detailPreview, setDetailPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  // Catatan evaluasi hanya untuk dokumen cetak, bukan data Supabase.
  const [evaluationNotesByWeek, setEvaluationNotesByWeek] = useState({});

  const isAdmin = account?.role === "admin";
  const accountName = account?.full_name || "Pengguna";
  const accountRole = isAdmin ? "Administrator" : "Mentor OJT";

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
      const access=await verifyAccess(); if(!access || access.profile.role!=="admin" || access.user.id!==account?.id) throw new Error("Akses admin tidak valid.");
      const {data,error}=await supabase.from("app_settings").update({maintenance_mode:next}).eq("id",1).eq("maintenance_mode",maintenance).select("maintenance_mode").maybeSingle();
      if(error) throw error; if(data?.maintenance_mode!==next) throw new Error("Status berubah atau izin ditolak. Refresh halaman."); setMaintenance(next);
    } catch(err){setError(err.message);setMaintenance(null);} finally {setMaintenanceSaving(false);}
  }

  const verifyAccess = useCallback(async () => {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData?.user) {
      router.replace("/login");
      return null;
    }
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id,full_name,role,department")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new Error("Profil pengguna tidak ditemukan.");
    const role = roleOf(profile.role);
    if (!['admin', 'mentor'].includes(role)) {
      router.replace("/dashboard-peserta");
      return null;
    }
    return { user: authData.user, profile: { ...profile, role, email: authData.user.email } };
  }, [router]);

  const load = useCallback(async (silent = false) => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError("");
    try {
      const access = await verifyAccess();
      if (!access) return;
      const nextData = await fetchMonitoringData(access.user, access.profile.role);
      setAccount(access.profile);
      setData(nextData);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err?.message || "Gagal memuat Monitoring Penilaian.");
    } finally {
      refreshLock.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, [verifyAccess]);

  useEffect(() => { load(false); }, [load]);

  useEffect(() => {
    if (!account) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load(true);
    }, 60000);
    return () => clearInterval(timer);
  }, [account, load]);

  const selectedPeriod = useMemo(() => globalWeekInfo(selectedWeek), [selectedWeek]);
  const allPrograms = data?.programs || [];
  // Untuk Week lama, hanya peserta dengan periode program yang mencakup minggu
  // tersebut yang dihitung sebagai peserta yang seharusnya mengikuti.
  const activePrograms = useMemo(() =>
    allPrograms.filter((program) => isProgramInWeek(program, selectedPeriod)),
    [allPrograms, selectedPeriod]
  );
  const activeEntries = useMemo(() => {
    if (!data || !selectedPeriod) return [];
    const source = activeTab === "posttest" ? data.postTests
      : activeTab === "praktik" ? data.practices : data.samapta;
    const eligible = new Set(activePrograms.map((program) => program.id));
    return source.filter((entry) =>
      eligible.has(entry.programId) &&
      String(entry.date || "").slice(0, 10) >= selectedPeriod.start &&
      String(entry.date || "").slice(0, 10) <= selectedPeriod.end
    );
  }, [data, activeTab, activePrograms, selectedPeriod]);

  // Sumber laporan selalu mencakup ketiga jenis, terlepas dari tab, pencarian,
  // filter status/site, maupun halaman tabel yang sedang dibuka.
  const weekRecords = useMemo(() => {
    if (!data || !selectedPeriod) return { posttest: [], praktik: [], samapta: [] };
    const allowed = new Set(activePrograms.map((program) => program.id));
    const pick = (rows) => rows.filter((row) => {
      const date = String(row.date || "").slice(0, 10);
      return allowed.has(row.programId) &&
        date >= selectedPeriod.start && date <= selectedPeriod.end;
    });
    return {
      posttest: pick(data.postTests),
      praktik: pick(data.practices),
      samapta: pick(data.samapta),
    };
  }, [data, activePrograms, selectedPeriod]);

  const weeklyEvaluation = useMemo(() => {
    const posttest = summarizeWeekType(weekRecords.posttest, activePrograms);
    const praktik = summarizeWeekType(weekRecords.praktik, activePrograms);
    const samapta = summarizeWeekType(weekRecords.samapta, activePrograms);
    const tuesday = weekdayDate(selectedPeriod, 2);
    const thursday = weekdayDate(selectedPeriod, 4);
    const examDay = (date) => {
      const values = weekRecords.posttest.filter((row) => row.date === date);
      return { date, count: values.length, pending: values.filter((row) => row.status === "pending").length,
        verified: values.filter((row) => row.status === "verified").length,
        people: new Set(values.map((row) => row.participantId)).size };
    };
    const examDays = [examDay(tuesday), examDay(thursday)];
    const today = todayWITA();
    const insights = [];
    const totalPending = posttest.pending + praktik.pending + samapta.pending;
    const totalOther = posttest.other + praktik.other + samapta.other;
    if (totalPending) insights.push(`${totalPending} hasil/sesi masih Pending dan belum masuk nilai resmi. Post-Test dan Samapta memerlukan verifikasi Admin; Praktik dapat diverifikasi Mentor/Admin.`);
    if (totalOther) insights.push(`${totalOther} hasil/sesi berstatus perlu pemeriksaan. Periksa kelengkapan dan metadata sebelum evaluasi.`);
    for (const [index, item] of examDays.entries()) {
      if (item.date && item.date <= today && item.count === 0) {
        insights.push(`Belum ada hasil Post-Test ${index === 0 ? "Selasa" : "Kamis"} (${formatDate(item.date)}) yang tercatat. Periksa pelaksanaan dan sinkronisasi Google Forms.`);
      }
    }
    if (!weekRecords.posttest.length && !weekRecords.praktik.length && !weekRecords.samapta.length) {
      insights.push("Belum ada hasil penilaian yang tercatat untuk Week ini.");
    }
    if (!insights.length) insights.push("Seluruh hasil yang tercatat sudah berada pada status Verified. Lanjutkan evaluasi capaian berdasarkan nilai resmi.");

    // Satu baris per peserta agar ringkasan cetak tidak bergantung pada pagination.
    const distinctPeople = new Map();
    for (const program of activePrograms) {
      if (!distinctPeople.has(program.participant_id)) {
        distinctPeople.set(program.participant_id, {
          id: program.participant_id,
          name: program.peserta?.full_name || "Peserta OJT",
          site: program.site || "—",
        });
      }
    }
    const people = [...distinctPeople.values()].map((person) => {
      const byPerson = (list) => list.filter((row) => row.participantId === person.id);
      const post = byPerson(weekRecords.posttest);
      const practice = byPerson(weekRecords.praktik);
      const fitness = byPerson(weekRecords.samapta);
      const followups = [];
      if ([...post, ...practice, ...fitness].some((item) => item.status === "pending")) followups.push("Verifikasi pending");
      if ([...post, ...practice, ...fitness].some((item) => item.status === "other")) followups.push("Periksa data");
      if (!post.length && !practice.length && !fitness.length) followups.push("Belum ada catatan");
      return {
        ...person,
        tuesday: reportScoreText(post.filter((item) => item.date === tuesday)),
        thursday: reportScoreText(post.filter((item) => item.date === thursday)),
        postOtherDays: post.filter((item) => item.date !== tuesday && item.date !== thursday),
        praktik: reportCountText(practice),
        samapta: reportCountText(fitness),
        followup: followups.join("; ") || "—",
      };
    }).sort((a, b) => a.name.localeCompare(b.name, "id"));
    return { posttest, praktik, samapta, examDays, insights, people,
      totalPending, totalOther, participantCount: distinctPeople.size };
  }, [weekRecords, activePrograms, selectedPeriod]);

  const postTestDays = useMemo(() => {
    if (activeTab !== "posttest" || !selectedPeriod) return [];
    return [
      { label: "Selasa", utcDay: 2 },
      { label: "Kamis", utcDay: 4 },
    ].map(({ label, utcDay }) => {
      const date = weekdayDate(selectedPeriod, utcDay);
      const entries = activeEntries.filter((entry) => entry.date === date);
      const materials = [...new Set(entries.map((entry) => entry.title).filter((title) =>
        title && title !== "Post-Test"
      ))];
      return {
        label, date,
        participants: new Set(entries.map((entry) => entry.participantId)).size,
        results: entries.length,
        pending: entries.filter((entry) => entry.status === "pending").length,
        verified: entries.filter((entry) => entry.status === "verified").length,
        materials: materials.join(", ") || "Materi belum tercatat",
      };
    });
  }, [activeTab, selectedPeriod, activeEntries]);

  function changeWeek(nextWeek) {
    if (!Number.isInteger(nextWeek) || nextWeek < 1 || nextWeek > TOTAL_WEEKS) return;
    setSelectedWeek(nextWeek);
    setDateFrom("");
    setDateTo("");
    setPage(1);
    setDetail(null);
  }

  const summary = useMemo(() => {
    if (!data) return null;
    const participantIds = new Set(activePrograms.map((program) => program.participant_id));
    const submittedIds = new Set(activeEntries.map((entry) => entry.participantId).filter(Boolean));
    const verified = activeEntries.filter((entry) => entry.status === "verified");
    const pending = activeEntries.filter((entry) => entry.status === "pending");
    const other = activeEntries.filter((entry) => entry.status === "other");
    const scores = verified
      .filter((entry) => entry.score !== null && entry.score !== undefined && entry.score !== "")
      .map((entry) => Number(entry.score))
      .filter(Number.isFinite);
    const average = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
    const activeCount = participantIds.size;
    const attended = submittedIds.size;
    const title = activeTab === "posttest" ? "Post-Test" : activeTab === "praktik" ? "Praktik" : "Samapta";
    const unit = activeTab === "samapta" ? "sesi" : activeTab === "praktik" ? "pengajuan" : "hasil";
    return {
      title,
      unit,
      activeCount,
      attended,
      notStarted: Math.max(0, activeCount - attended),
      pending: pending.length,
      verified: verified.length,
      other: other.length,
      totalEntries: activeEntries.length,
      progress: activeCount ? (attended / activeCount) * 100 : 0,
      average,
      scoreCount: scores.length,
    };
  }, [data, activePrograms, activeEntries, activeTab]);

  const sites = useMemo(() => [...new Set(activePrograms.map((program) => normalizeSite(program.site)).filter(Boolean))].sort(), [activePrograms]);

  const tableRows = useMemo(() => {
    if (!data) return [];
    const programsById = new Map(activePrograms.map((program) => [program.id, program]));
    const represented = new Set(activeEntries.map((entry) => entry.programId));
    const rows = [...activeEntries];
    for (const program of activePrograms) {
      if (represented.has(program.id)) continue;
      const person = program.peserta || {};
      rows.push({
        id: `not-started-${activeTab}-${program.id}`,
        kind: activeTab,
        programId: program.id,
        participantId: program.participant_id,
        person: person.full_name || "Peserta OJT",
        department: person.department || "—",
        site: program.site || "—",
        date: "",
        title: activeTab === "posttest" ? "Belum Mengikuti Post-Test" : activeTab === "praktik" ? "Belum Ada Penilaian Praktik" : "Belum Mengikuti Samapta",
        score: null,
        status: "not_started",
        details: "Belum terdapat data penilaian pada program OJT aktif ini.",
        rows: [],
      });
    }
    return rows.map((row) => {
      const program = programsById.get(row.programId);
      return { ...row, site: row.site || program?.site || "—" };
    }).sort((a, b) => {
      const statusOrder = { pending: 0, other: 1, not_started: 2, verified: 3 };
      if (statusOrder[a.status] !== statusOrder[b.status]) return statusOrder[a.status] - statusOrder[b.status];
      return String(b.date || "").localeCompare(String(a.date || "")) || String(a.person).localeCompare(String(b.person));
    });
  }, [data, activePrograms, activeEntries, activeTab]);

  const filteredRows = useMemo(() => {
    const keyword = normalize(search);
    return tableRows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (siteFilter !== "all" && normalizeSite(row.site) !== siteFilter) return false;
      if (dateFrom && (!row.date || row.date < dateFrom)) return false;
      if (dateTo && (!row.date || row.date > dateTo)) return false;
      if (keyword) {
        const haystack = [row.person, row.department, row.site, row.title, row.details, row.score].join(" ").toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
  }, [tableRows, search, statusFilter, siteFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [activeTab, selectedWeek, search, statusFilter, siteFilter, dateFrom, dateTo]);

  async function openDetail(row) {
    setDetail(row);
    setDetailPreview(null);
    if (!row.evidence?.path) return;
    setPreviewLoading(true);
    const { data: signedData, error: signedError } = await supabase
      .storage.from("achievement-files").createSignedUrl(row.evidence.path, 120);
    if (!signedError) setDetailPreview(signedData?.signedUrl || null);
    setPreviewLoading(false);
  }

  function resetFilters() {
    setSearch("");
    setStatusFilter("all");
    setSiteFilter("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  }

  function printWeeklySummary() {
    // Browser menyediakan opsi Cetak maupun Simpan sebagai PDF; data tidak dikirim
    // ke server, tidak memakai library tambahan, dan tidak mengubah Supabase.
    if (!account || !data || loading || refreshing) return;
    exportPostTestMatrix("pdf", true);
  }

  function exportPostTestMatrix(format, weekly = false) {
    const schedule = [{"week": 8, "date": "2026-11-03", "title": "Navigasi Darat"}, {"week": 8, "date": "2026-11-05", "title": "Water Rescue"}, {"week": 9, "date": "2026-11-10", "title": "Medical"}, {"week": 9, "date": "2026-11-12", "title": "CSSR"}, {"week": 10, "date": "2026-11-17", "title": "Scene Size Up"}, {"week": 10, "date": "2026-11-19", "title": "RAR"}, {"week": 11, "date": "2026-11-24", "title": "HAR"}, {"week": 11, "date": "2026-11-26", "title": "Fire"}, {"week": 12, "date": "2026-12-01", "title": "Hazmat"}, {"week": 12, "date": "2026-12-03", "title": "CSR"}, {"week": 13, "date": "2026-12-08", "title": "Navigasi Darat"}, {"week": 13, "date": "2026-12-10", "title": "Water Rescue"}, {"week": 14, "date": "2026-12-15", "title": "Medical"}, {"week": 14, "date": "2026-12-17", "title": "CSSR"}, {"week": 15, "date": "2026-12-22", "title": "Scene Size Up"}, {"week": 15, "date": "2026-12-24", "title": "RAR"}, {"week": 7, "date": "2026-10-27", "title": "Post-Test Selasa", "unknown": true}, {"week": 7, "date": "2026-10-29", "title": "Post-Test Kamis", "unknown": true}, {"week": 16, "date": "2026-12-29", "title": "Post-Test Selasa", "unknown": true}, {"week": 16, "date": "2026-12-31", "title": "Post-Test Kamis", "unknown": true}, {"week": 17, "date": "2027-01-05", "title": "Post-Test Selasa", "unknown": true}, {"week": 17, "date": "2027-01-07", "title": "Post-Test Kamis", "unknown": true}, {"week": 18, "date": "2027-01-12", "title": "Post-Test Selasa", "unknown": true}, {"week": 18, "date": "2027-01-14", "title": "Post-Test Kamis", "unknown": true}];
    const inRange = date => weekly || ((!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo));
    const columns = schedule.filter(x => x.week === selectedWeek && inRange(x.date));
    const key = title => String(title || '').toLowerCase().replace(/^post[ -]?test\s*(materi\s*)?/,'').replace(/[- ]ojt$/,'').replace(/[^a-z0-9]/g,'');
    for (const entry of weekRecords.posttest.filter(x => inRange(x.date))) {
      if (!columns.some(c => c.date === entry.date && (c.unknown || key(c.title) === key(entry.title)))) columns.push({date:entry.date,title:entry.title,extra:true});
    }
    columns.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
    if (!columns.length && !weekly) { window.alert('Belum ada jadwal atau data Post-Test pada periode ini.'); return; }
    const today = todayWITA();
    const people = activePrograms.filter(p => weekly || siteFilter === 'all' || normalizeSite(p.site) === siteFilter).map(p => {
      const name = p.peserta?.full_name || 'Peserta OJT';
      const cells = columns.map(c => {
        const applicable = !c.extra && (!p.start_date || c.date >= p.start_date) && (!p.end_date || c.date <= p.end_date);
        const matches = weekRecords.posttest.filter(e => e.programId === p.id && e.date === c.date && (c.unknown || key(e.title) === key(c.title)));
        const verified = matches.filter(e=>e.status==='verified' && e.score != null && e.score !== '').sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
        if (verified.length) return {value:verified[0].score,kind:'verified',applicable};
        if (matches.some(e=>e.status==='pending')) return {value:'Pending',kind:'pending',applicable};
        if (matches.length) return {value:'Perlu pemeriksaan',kind:'other',applicable};
        if (!applicable) return {value:'—',kind:'na',applicable};
        return {value:c.date > today ? 'Belum jadwal' : 'Belum ada nilai',kind:c.date > today ? 'future':'not_started',applicable};
      });
      const total = cells.filter(c=>c.applicable).length, done = cells.filter(c=>c.applicable && c.kind==='verified').length;
      const status = !total ? 'Tidak terjadwal' : done===total ? 'Selesai' : done ? 'Dalam proses' : 'Belum selesai';
      return {id:p.id,name,site:p.site || '—',department:p.peserta?.department || '—',cells,total,done,status};
    }).filter(p => weekly || ((statusFilter==='all' || p.cells.some(c=>c.kind===statusFilter)) && (!search || [p.name,p.site,p.department,...columns.map(c=>c.title),...p.cells.map(c=>c.value)].join(' ').toLowerCase().includes(search.toLowerCase().trim())))).sort((a,b)=>a.name.localeCompare(b.name));
    const complete=people.filter(p=>p.status==='Selesai').length, partial=people.filter(p=>p.status==='Dalam proses').length, incomplete=people.filter(p=>p.status==='Belum selesai').length;
    const headers=['No','Peserta','Site',...columns.map(c=>c.title+' · '+formatDate(c.date)+(c.extra?' (di luar jadwal)':'')),'Penyelesaian','Status'];
    const rows=people.map((p,i)=>[i+1,p.name,p.site,...p.cells.map(c=>c.value),p.done+'/'+p.total,p.status]);
    if (weekly) {
      headers.push('Praktik','Samapta');
      people.forEach((p,i)=>{ rows[i].push(reportCountText(weekRecords.praktik.filter(e=>e.programId===p.id)),reportCountText(weekRecords.samapta.filter(e=>e.programId===p.id))); });
    }
    const title=(weekly?'Laporan Evaluasi Mingguan OJT – Week ':'Rekap Post-Test Peserta OJT – Week ')+selectedWeek;
    const stamp=new Date().toLocaleString('id-ID',{timeZone:'Asia/Makassar'})+' WITA';
    const summary='Total: '+people.length+' | Selesai: '+complete+' | Dalam proses: '+partial+' | Belum selesai: '+incomplete+' | Tidak terjadwal: '+(people.length-complete-partial-incomplete);
    const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    if(format==='excel') {
      const cell=(v,style='')=>'<Cell'+(style?' ss:StyleID="'+style+'"':'')+'><Data ss:Type="'+(typeof v==='number'?'Number':'String')+'">'+esc(v)+'</Data></Cell>';
      const styles='<Styles><Style ss:ID="head"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#073D32" ss:Pattern="Solid"/><Alignment ss:WrapText="1"/></Style><Style ss:ID="verified"><Interior ss:Color="#DDF4E5" ss:Pattern="Solid"/></Style><Style ss:ID="pending"><Interior ss:Color="#FFF0C4" ss:Pattern="Solid"/></Style><Style ss:ID="not_started"><Interior ss:Color="#FBE0E0" ss:Pattern="Solid"/></Style></Styles>';
      const xml='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'+styles+'<Worksheet ss:Name="Rekap"><Table>'+headers.map((_,i)=>'<Column ss:Width="'+(i===1?220:i===0?35:135)+'"/>').join('')+[title,'Emergency Response Group – PT Berau Coal',periodLabel,summary,'Diekspor: '+stamp].map(v=>'<Row>'+cell(v,'head').replace('<Cell','<Cell ss:MergeAcross="'+(headers.length-1)+'"')+'</Row>').join('')+'<Row ss:Height="35">'+headers.map(v=>cell(v,'head')).join('')+'</Row>'+rows.map((r,i)=>'<Row>'+r.map((v,j)=>cell(v,['verified','pending','not_started'].includes(people[i].cells[j-3]?.kind)?people[i].cells[j-3].kind:'')).join('')+'</Row>').join('')+'</Table></Worksheet></Workbook>';
      const url=URL.createObjectURL(new Blob([xml],{type:'application/xml'})); const a=document.createElement('a'); a.href=url;a.download='Rekap_PostTest_Week'+selectedWeek+'.xml';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);return;
    }
    const extraReport = weekly ? '<h2>Ringkasan Penilaian</h2><table><thead><tr><th>Jenis</th><th>Verified</th><th>Pending</th><th>Rata-rata resmi</th></tr></thead><tbody>'+[['Post-Test',weeklyEvaluation.posttest],['Praktik',weeklyEvaluation.praktik],['Samapta',weeklyEvaluation.samapta]].map(([label,v])=>'<tr><td>'+esc(label)+'</td><td>'+esc(v.verified)+'</td><td>'+esc(v.pending)+'</td><td>'+esc(formatNumber(v.average,1))+'</td></tr>').join('')+'</tbody></table>' : '';
    const notes = weekly ? '<h2>Catatan Evaluasi Mentor</h2><p style="white-space:pre-wrap">'+esc(evaluationNotesByWeek[selectedWeek] || 'Belum ada catatan tambahan.')+'</p>' : '';
    const win=window.open('','_blank'); if(!win){window.alert('Izinkan pop-up untuk membuka laporan.');return;}
    win.document.write('<!doctype html><html lang="id"><meta charset="utf-8"><title>'+esc(title)+'</title><style>@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font:12px Arial;color:#16332c;margin:20px}header{background:#073d32;color:white;padding:20px;border-bottom:5px solid #d8b451}h1{margin:8px 0}table{width:100%;border-collapse:collapse}th,td{padding:5px;border:1px solid #ccd8d3;text-align:left}th{background:#073d32;color:white}tr:nth-child(even){background:#f1f5f3}.verified{background:#ddf4e5}.pending{background:#fff0c4}.not_started{background:#fbe0e0}thead{display:table-header-group}tr,td,th{break-inside:avoid;page-break-inside:avoid}h2{break-after:avoid}aside{padding:15px;background:#eef4f1;margin:15px 0}footer{margin-top:15px}@media print{button{display:none}body{margin:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style><button onclick="window.print()">Cetak / Simpan PDF</button><header>OJT MineTrack v2.0 · ERG<h1>'+esc(title)+'</h1>Emergency Response Group – PT Berau Coal</header><aside>'+esc(periodLabel)+' · '+esc(weekly||siteFilter==='all'?'Semua Site':siteFilter)+'<p>'+esc(summary)+'</p></aside>'+extraReport+'<h2>Matriks per Peserta</h2><table><thead><tr>'+headers.map(v=>'<th>'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr>'+r.map((v,j)=>'<td class="'+(people[i].cells[j-3]?.kind||'')+'">'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+notes+'<footer>Nilai resmi: terverifikasi. Belum ada nilai tidak membuktikan ketidakhadiran. Penyelesaian hanya materi terjadwal dalam periode program. · '+esc(stamp)+'</footer></html>');win.document.close();
  }

  function exportCsv() {
    if (activeTab === "posttest") return exportPostTestMatrix("excel");
    const headers = ["No", "Peserta", "Departemen", "Site", "Judul Penilaian", "Nilai", "Tanggal", "Status"];
    const rows = filteredRows.map((row, index) => [index + 1, row.person, row.department, row.site, row.title, row.score ?? "", row.date || "", row.status]);
    const csv = [headers, ...rows].map((line) => line.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `Monitoring_${activeTab}_Week${String(selectedWeek).padStart(2, "0")}_${selectedPeriod.start}_${selectedPeriod.end}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setError("");
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      router.replace("/login");
      router.refresh();
    } catch (err) {
      setError(err?.message || "Gagal keluar dari akun.");
      setLoggingOut(false);
    }
  }

  const tabLabel = TABS.find((tab) => tab.key === activeTab)?.label || "Post-Test";
  const periodLabel = `${formatDate(selectedPeriod.start)} – ${formatDate(selectedPeriod.end)}`;

  return (
    <main className="mpen-root">
      <style>{css}</style>
      {profileOpen && <div className="mpen-dialog-backdrop" onClick={()=>setProfileOpen(false)}><section className="mpen-dialog" role="dialog" aria-modal="true" aria-label="Profil Akun" onClick={e=>e.stopPropagation()}><h2>Profil Akun</h2><p>{accountName}</p><p>{account?.email || "—"}</p><p>{account?.department || "—"}</p><p>{accountRole}</p><button autoFocus onClick={()=>setProfileOpen(false)}>Tutup</button></section></div>}
      {isAdmin && maintenanceConfirm && <div className="mpen-dialog-backdrop" onClick={()=>setMaintenanceConfirm(false)}><section className="mpen-dialog" role="dialog" aria-modal="true" aria-label="Konfirmasi Maintenance" onClick={e=>e.stopPropagation()}><h2>{maintenance ? "Nonaktifkan" : "Aktifkan"} Maintenance?</h2><p>Perubahan berlaku untuk sistem OJT sesuai kebijakan akses.</p><button autoFocus onClick={()=>setMaintenanceConfirm(false)}>Batal</button> <button onClick={toggleMaintenance}>Konfirmasi</button></section></div>}

      {menuOpen && <button className="mpen-overlay" type="button" aria-label="Tutup sidebar" onClick={() => setMenuOpen(false)} />}
      <div className="mpen-shell">
        <aside className={`mpen-sidebar ${menuOpen ? "open" : ""}`}>
          <div>
            <div className="mpen-brand">
              <div className="mpen-brand-title">OJT <span>MineTrack</span><small> v2.0</small></div>
              <p>Emergency Response Group<br />PT Berau Coal</p>
            </div>
          <nav className="mpen-nav" aria-label="Navigasi Mentor dan Admin">
            <div className="mpen-nav-group">
              <div className="mpen-nav-label">UTAMA</div>
              <button
                type="button"
                className="mpen-nav-item"
                onClick={() => {
                  navigate("/");
                }}
              >
                <Icon name="home" size={19} />
                <span>Dashboard {isAdmin ? "Admin" : "Mentor"}</span>
              </button>
              <button
                type="button"
                className="mpen-nav-item"
                onClick={() => {
                  navigate("/#jadwal-kegiatan");
                }}
              >
                <Icon name="calendar" size={19} />
                <span>Jadwal Kegiatan Mingguan</span>
              </button>
            </div>
            <div className="mpen-nav-group">
              <div className="mpen-nav-label">MONITORING OJT</div>
              <button
                type="button"
                className="mpen-nav-item"
                onClick={() => navigate("/mentor/monitoring-peserta")}
              >
                <Icon name="chart" size={19} />
                <span>Monitoring Kegiatan</span>
              </button>
              <button
                type="button"
                className="mpen-nav-item active" aria-current="page"
                onClick={() => setMenuOpen(false)}
              >
                <Icon name="file" size={19} />
                <span>Monitoring Penilaian</span>
              </button>
            </div>
            <div className="mpen-nav-group">
              <div className="mpen-nav-label">VERIFIKASI</div>
              <button
                type="button"
                className="mpen-nav-item"
                onClick={() => navigate("/mentor/verifikasi-kegiatan")}
              >
                <Icon name="shield" size={19} />
                <span>Verifikasi Kegiatan</span>
              </button>
              <button
                type="button"
                className="mpen-nav-item"
                onClick={() => navigate("/mentor/verifikasi-lisensi-kompetensi")}
              >
                <Icon name="shield" size={19} />
                <span>Verifikasi Lisensi &amp; Kompetensi</span>
              </button>
            </div>
            <div className="mpen-nav-group">
              <div className="mpen-nav-label">MANAJEMEN PESERTA</div>
              <button
                type="button"
                className="mpen-nav-item"
                onClick={() => {
                  navigate("/#daftar-peserta");
                }}
              >
                <Icon name="users" size={19} />
                <span>Peserta OJT</span>
              </button>
              <button
                type="button"
                className="mpen-nav-item"
                onClick={() => navigate("/mentor/daftar-peserta")}
              >
                <Icon name="file" size={19} />
                <span>Pendaftaran Peserta</span>
              </button>
              <button
                type="button"
                className="mpen-nav-item"
                onClick={() => navigate("/mentor/persetujuan-peserta")}
              >
                <Icon name="check" size={19} />
                <span>Persetujuan Peserta</span>
              </button>
              {isAdmin && (
<button
                  type="button"
                  className="mpen-nav-item"
                  onClick={() => navigate("/admin/persetujuan-mentor")}
                >
                  <Icon name="check" size={19} />
                  <span>Persetujuan Mentor</span>
                </button>
              )}
            </div>
          </nav>
        </div>

        <div className="mpen-sidebar-bottom">
          <div className="mpen-nav-label">PENGATURAN AKUN</div>
          <button type="button" className="mpen-user" onClick={() => { setMenuOpen(false); setProfileOpen(true); }}>
            <Icon name="user" size={19} />
            <div><strong>Profil Akun</strong><small>{accountName} · {accountRole}</small></div>
          </button>
          <button type="button" className="mpen-nav-item" onClick={toggleTheme}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={19} />
            <span>{theme === "dark" ? "Mode Terang" : "Mode Gelap"}</span>
          </button>
          {isAdmin && <button type="button" className="mpen-nav-item" onClick={() => { setMenuOpen(false); setMaintenanceConfirm(true); }}
            disabled={maintenanceSaving || refreshing || typeof maintenance !== "boolean"}
            aria-pressed={maintenance === true}>
            <Icon name="tools" size={19} />
            <span>{maintenanceSaving ? "Menyimpan..." : maintenance === true ? "Maintenance: ON" : maintenance === false ? "Maintenance: OFF" : "Maintenance: —"}</span>
          </button>}
          <button
            type="button"
            className="mpen-nav-item"
            onClick={() => load(true)}
            disabled={refreshing}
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
            className="mpen-nav-item"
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
        <div className="mpen-erg-footer"><strong>ERG</strong><span>Emergency Response Group<br />PT Berau Coal</span></div>
        </aside>

        <section className="mpen-main">
          <div className="mpen-mobile-head"><strong>OJT <span>MineTrack</span></strong><button type="button" onClick={() => setMenuOpen(true)} aria-label="Buka sidebar"><Icon name="menu" size={22}/></button></div>
          <header className="mpen-page-head">
            <div><div className="mpen-eyebrow">EMERGENCY RESPONSE GROUP · PT BERAU COAL</div><h1>Monitoring Penilaian</h1><p>Monitoring hasil penilaian Peserta OJT (Post-Test, Praktik, dan Samapta).</p></div>
            <div className="mpen-head-actions"><div className="mpen-account"><span>{initials(accountName)}</span><div><strong>{accountName}</strong><small>{accountRole}</small></div></div><button type="button" className="mpen-dashboard" onClick={() => router.push("/")}><Icon name="arrow" size={16}/> Dashboard Utama</button></div>
          </header>

          {error && <div className="mpen-alert error" role="alert">{error}</div>}
          <div className="mpen-tab-row" role="tablist" aria-label="Jenis penilaian">
            {TABS.map((tab) => <button key={tab.key} type="button" role="tab" aria-selected={activeTab === tab.key} className={`mpen-tab ${activeTab === tab.key ? "active" : ""}`} onClick={() => { setActiveTab(tab.key); setDetail(null); }}><Icon name={tab.icon} size={18}/><span>{tab.label}</span><small>{tab.subtitle}</small></button>)}
          </div>

          <section className="mpen-week-panel" aria-label="Pilih minggu monitoring penilaian">
            <div className="mpen-week-info">
              <span>MONITORING PER MINGGU</span>
              <strong>Week {String(selectedWeek).padStart(2, "0")}</strong>
              <small>{periodLabel} · seluruh ringkasan dan tabel dibatasi ke Week ini</small>
            </div>
            <div className="mpen-week-controls">
              <button type="button" aria-label="Week sebelumnya" disabled={selectedWeek <= 1} onClick={() => changeWeek(selectedWeek - 1)}>‹</button>
              <label>
                <span>Pilih Week</span>
                <select value={selectedWeek} onChange={(event) => changeWeek(Number(event.target.value))}>
                  {Array.from({ length: TOTAL_WEEKS }, (_, index) => globalWeekInfo(index + 1)).map((period) => (
                    <option key={period.number} value={period.number}>
                      Week {String(period.number).padStart(2, "0")} · {formatDate(period.start)} – {formatDate(period.end)}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" aria-label="Week berikutnya" disabled={selectedWeek >= TOTAL_WEEKS} onClick={() => changeWeek(selectedWeek + 1)}>›</button>
              <button type="button" className="mpen-week-today" onClick={() => changeWeek(currentGlobalWeek())}>Week Berjalan</button>
            </div>
          </section>

          {/* Ringkasan evaluasi lintas-penilaian, selalu berdasarkan Week terpilih. */}
          <section className="mpen-week-evaluation" aria-labelledby="mpen-week-evaluation-title">
            <div className="mpen-eval-head">
              <div>
                <span className="mpen-eval-eyebrow">EVALUASI MINGGUAN · READ ONLY</span>
                <h2 id="mpen-week-evaluation-title">Ringkasan Evaluasi Week {String(selectedWeek).padStart(2, "0")}</h2>
                <p>{periodLabel} · Post-Test, Praktik, dan Samapta dalam satu laporan.</p>
              </div>
              <button type="button" className="mpen-print-button" onClick={printWeeklySummary} disabled={!data || loading || refreshing}>
                <Icon name="file" size={17}/> Cetak / Simpan PDF Mingguan
              </button>
            </div>
            {loading || !data ? (
              <p className="mpen-eval-muted">Memuat ringkasan evaluasi mingguan...</p>
            ) : (
              <>
                <div className="mpen-eval-grid">
                  {[
                    { label: "Post-Test", stats: weeklyEvaluation.posttest, unit: "hasil" },
                    { label: "Praktik", stats: weeklyEvaluation.praktik, unit: "penilaian" },
                    { label: "Samapta", stats: weeklyEvaluation.samapta, unit: "sesi" },
                  ].map((item) => (
                    <div className="mpen-eval-card" key={item.label}>
                      <strong>{item.label}</strong>
                      <div className="mpen-eval-metrics"><span>{item.stats.verified} Verified</span><span>{item.stats.pending} Pending</span></div>
                      <p>{item.stats.attended}/{item.stats.participants} peserta tercatat · {item.stats.total} {item.unit}</p>
                      <small>Rata-rata resmi: <b>{formatNumber(item.stats.average, 1)}</b></small>
                    </div>
                  ))}
                </div>
                <div className="mpen-eval-bottom">
                  <div className="mpen-eval-insights">
                    <strong>Temuan untuk Evaluasi Mentor</strong>
                    <ul>{weeklyEvaluation.insights.map((item, index) => <li key={index}>{item}</li>)}</ul>
                  </div>
                  <label className="mpen-eval-notes">
                    <strong>Catatan dan Tindak Lanjut Mentor (untuk cetak)</strong>
                    <textarea rows={4} maxLength={2500} value={evaluationNotesByWeek[selectedWeek] || ""}
                      onChange={(event) => setEvaluationNotesByWeek((previous) => ({ ...previous, [selectedWeek]: event.target.value }))}
                      placeholder="Contoh: tindak lanjut nilai Pending, kelengkapan penilaian, atau agenda pendampingan berikutnya..." />
                    <small>Catatan ini tidak disimpan ke database. Salin atau cetak sebelum meninggalkan halaman.</small>
                  </label>
                </div>
              </>
            )}
          </section>

          <section className="mpen-content-panel">
            <div className="mpen-section-heading">
              <div><span className="mpen-section-icon"><Icon name={activeTab === "posttest" ? "book" : activeTab === "praktik" ? "clipboard" : "shield"} size={22}/></span><div><h2>Monitoring {tabLabel}</h2><p>{activeTab === "posttest" ? "Evaluasi pengetahuan peserta OJT" : activeTab === "praktik" ? "Pemantauan hasil dan dokumentasi penilaian praktik" : "Pemantauan sesi kesamaptaan dan lima komponen tes"} · Emergency Response Group</p></div></div>
              <div className="mpen-period"><Icon name="calendar" size={17}/><div><small>Periode Week {String(selectedWeek).padStart(2, "0")}</small><strong>{periodLabel}</strong></div></div>
            </div>

            {loading || !summary ? <div className="mpen-loading">Memuat data penilaian dari Supabase...</div> : (
              <>
                {activeTab === "posttest" && (
                  <div className="mpen-day-grid" aria-label="Post-Test Selasa dan Kamis pada Week ini">
                    {postTestDays.map((day) => (
                      <article key={day.label} className="mpen-day-card">
                        <div><strong>Post-Test {day.label}</strong><small>{formatDate(day.date)}</small></div>
                        <div className="mpen-day-count"><strong>{day.participants}</strong><span>peserta mengikuti · {day.results} hasil</span></div>
                        <p>{day.results ? day.materials : "Belum ada hasil ujian tercatat pada tanggal ini"}</p>
                        <small>{day.pending} Menunggu · {day.verified} Terverifikasi</small>
                      </article>
                    ))}
                  </div>
                )}
                <div className="mpen-summary-grid">
                  <article className="mpen-stat"><span className="mpen-stat-icon blue"><Icon name="users" size={22}/></span><div><small>Peserta Aktif</small><strong>{summary.activeCount}</strong><em>Peserta aktif pada Week ini</em></div></article>
                  <article className="mpen-stat"><span className="mpen-stat-icon green"><Icon name="check" size={22}/></span><div><small>Sudah Mengikuti</small><strong>{summary.attended}</strong><em>Peserta unik</em></div></article>
                  <article className="mpen-stat warning"><span className="mpen-stat-icon amber"><Icon name="clock" size={22}/></span><div><small>Menunggu Verifikasi</small><strong>{summary.pending}</strong><em>{summary.unit} berstatus Pending</em></div></article>
                  <article className="mpen-stat verified"><span className="mpen-stat-icon blue"><Icon name="shield" size={22}/></span><div><small>Terverifikasi</small><strong>{summary.verified}</strong><em>{summary.unit} hasil resmi</em></div></article>
                </div>

                <div className="mpen-progress-panel">
                  <div className="mpen-progress-heading"><strong>Progress Pelaksanaan {tabLabel}</strong><strong>{formatNumber(summary.progress, 1)}%</strong></div>
                  <div className="mpen-progress-track"><span style={{ width: `${summary.progress}%` }}/></div>
                  <div className="mpen-progress-foot"><span><b>{summary.attended}</b> dari {summary.activeCount} peserta sudah mengikuti</span><span>{summary.notStarted} peserta belum mengikuti</span></div>
                </div>

                <div className="mpen-secondary-summary">
                  <div><small>Belum Mengikuti</small><strong>{summary.notStarted}</strong></div>
                  <div><small>Perlu Pemeriksaan</small><strong>{summary.other}</strong></div>
                  <div><small>Total {summary.unit}</small><strong>{summary.totalEntries}</strong></div>
                  <div><small>Rata-rata Nilai Resmi</small><strong>{summary.average === null ? "—" : formatNumber(summary.average, 1)}</strong><em>{summary.scoreCount} nilai Verified dihitung</em></div>
                </div>
                <p className="mpen-count-note">Catatan Week {String(selectedWeek).padStart(2, "0")}: seluruh angka dihitung hanya pada {periodLabel}. “Sudah Mengikuti” dan “Belum Mengikuti” menghitung peserta unik yang programnya berlangsung pada Week ini. Pending, Verified, dan Total menghitung hasil Post-Test/Praktik atau sesi Samapta. Rata-rata resmi hanya menggunakan Verified. Nilai historis di Week lain tetap tersimpan dan dapat dilihat melalui pilihan Week.</p>
              </>
            )}
          </section>

          <section className="mpen-table-panel">
            <div className="mpen-table-heading"><div><h2>Daftar Peserta – {tabLabel} · Week {String(selectedWeek).padStart(2, "0")}</h2><p>Hanya data {periodLabel}. Pilih Week lain untuk melihat penilaian mingguan sebelumnya.</p></div><div className="mpen-table-actions"><label className="mpen-search"><Icon name="search" size={17}/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama peserta, site, atau penilaian..."/></label><button type="button" className="mpen-export" onClick={exportCsv} disabled={loading || !data || (activeTab !== "posttest" && !filteredRows.length)}><Icon name="download" size={16}/> {activeTab === "posttest" ? "Ekspor Excel Matriks" : "Ekspor"}</button>{activeTab === "posttest" && <button type="button" className="mpen-export" onClick={() => exportPostTestMatrix("pdf")} disabled={loading || !data}>PDF Matriks</button>}</div></div>
            <div className="mpen-filters">
              <label><span>Status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Semua Status</option><option value="verified">Terverifikasi</option><option value="pending">Menunggu</option><option value="other">Perlu Pemeriksaan</option><option value="not_started">Belum Mengikuti</option></select></label>
              <label><span>Site / Posisi</span><select value={siteFilter} onChange={(event) => setSiteFilter(event.target.value)}><option value="all">Semua Site</option>{sites.map((site) => <option key={site} value={site}>{site}</option>)}</select></label>
              <label><span>Dari Tanggal (opsional)</span><input type="date" min={selectedPeriod.start} max={selectedPeriod.end} value={dateFrom} onChange={(event) => setDateFrom(event.target.value)}/></label>
              <label><span>Sampai Tanggal (opsional)</span><input type="date" min={selectedPeriod.start} max={selectedPeriod.end} value={dateTo} onChange={(event) => setDateTo(event.target.value)}/></label>
              <button type="button" className="mpen-reset" onClick={resetFilters}>Reset</button>
            </div>

            <div className="mpen-table-wrap">
              <table className="mpen-table">
                <thead><tr><th>No</th><th>Peserta</th><th>Site / Posisi</th><th>{activeTab === "samapta" ? "Nilai Akhir Samapta" : "Nilai"}</th><th>{activeTab === "posttest" ? "Tanggal Post-Test" : activeTab === "praktik" ? "Tanggal Praktik" : "Tanggal Samapta"}</th>{activeTab === "posttest" && <th>Materi</th>}{activeTab === "praktik" && <th>Jenis Praktik</th>}{activeTab === "samapta" && <th>Komponen</th>}<th>Status</th><th>Aksi</th></tr></thead>
                <tbody>
                  {loading ? <tr><td colSpan={8} className="mpen-empty">Memuat data...</td></tr> : pagedRows.length ? pagedRows.map((row, index) => <tr key={row.id}>
                    <td>{(page - 1) * PAGE_SIZE + index + 1}</td>
                    <td><strong>{row.person}</strong><small>{row.department}</small></td>
                    <td>{row.site}</td>
                    <td><strong>{formatNumber(row.score, 1)}</strong></td>
                    <td>{formatDate(row.date)}</td>
                    {activeTab === "posttest" && <td>{row.status === "not_started" ? "—" : row.title}</td>}
                    {activeTab === "praktik" && <td>{row.title}</td>}
                    {activeTab === "samapta" && <td>{row.rows?.length || 0}/5</td>}
                    <td><StatusBadge status={row.status}/></td>
                    <td><button type="button" className="mpen-detail-btn" onClick={() => openDetail(row)}><Icon name="eye" size={15}/> Lihat Detail</button></td>
                  </tr>) : <tr><td colSpan={8} className="mpen-empty">Tidak ada data yang sesuai dengan filter.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="mpen-table-footer"><span>Week {String(selectedWeek).padStart(2, "0")} · Menampilkan {filteredRows.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, filteredRows.length)} dari {filteredRows.length} data</span><div className="mpen-pagination"><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>‹</button><span>Halaman {page} / {totalPages}</span><button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages}>›</button></div></div>
          </section>

          <footer className="mpen-footer"><span>OJT MineTrack v2.0 · Emergency Response Group · PT Berau Coal</span><span>{lastUpdated ? `Diperbarui ${lastUpdated.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Makassar" })} WITA` : ""}</span></footer>
        </section>
      </div>

      {/* Lembar cetak khusus: tidak bergantung tab aktif atau filter tabel. */}
      {data && account && (
        <article className="mpen-print-report" aria-label="Laporan Evaluasi Penilaian Mingguan">
          <header className="mpen-print-header">
            <div>
              <span>EMERGENCY RESPONSE GROUP · PT BERAU COAL</span>
              <h1>LAPORAN MONITORING & EVALUASI PENILAIAN OJT</h1>
              <p>OJT MineTrack v2.0 · Week {String(selectedWeek).padStart(2, "0")} · {periodLabel}</p>
            </div>
            <div className="mpen-print-meta">
              <div><b>Pelapor:</b> {accountName} ({accountRole})</div>
              <div><b>Tanggal cetak:</b> {formatDate(todayWITA())} WITA</div>
              <div><b>Peserta dalam cakupan:</b> {weeklyEvaluation.participantCount}</div>
            </div>
          </header>
          <h2>1. Rekapitulasi Penilaian Week {String(selectedWeek).padStart(2, "0")}</h2>
          <table className="mpen-print-table">
            <thead><tr><th>Jenis Penilaian</th><th>Peserta Tercatat</th><th>Total Hasil / Sesi</th><th>Verified</th><th>Pending</th><th>Perlu Periksa</th><th>Rata-rata Resmi</th></tr></thead>
            <tbody>
              {[
                ["Post-Test", weeklyEvaluation.posttest],
                ["Praktik", weeklyEvaluation.praktik],
                ["Samapta", weeklyEvaluation.samapta],
              ].map(([label, stats]) => <tr key={label}><td>{label}</td><td>{stats.attended}/{stats.participants}</td><td>{stats.total}</td><td>{stats.verified}</td><td>{stats.pending}</td><td>{stats.other}</td><td>{formatNumber(stats.average, 1)}</td></tr>)}
            </tbody>
          </table>
          <h2>2. Post-Test Selasa dan Kamis</h2>
          <table className="mpen-print-table mpen-print-narrow">
            <thead><tr><th>Jadwal</th><th>Tanggal</th><th>Peserta Tercatat</th><th>Jumlah Hasil</th><th>Verified</th><th>Pending</th></tr></thead>
            <tbody>{weeklyEvaluation.examDays.map((item, index) => <tr key={index}><td>{index === 0 ? "Selasa" : "Kamis"}</td><td>{formatDate(item.date)}</td><td>{item.people}</td><td>{item.count}</td><td>{item.verified}</td><td>{item.pending}</td></tr>)}</tbody>
          </table>
          {weeklyEvaluation.people.length > 0 && (
            <>
              <h2>3. Rekapitulasi per Peserta</h2>
              <table className="mpen-print-table mpen-print-people">
                <thead><tr><th>No.</th><th>Peserta / Site</th><th>Post-Test Selasa</th><th>Post-Test Kamis</th><th>Praktik</th><th>Samapta</th><th>Tindak Lanjut</th></tr></thead>
                <tbody>{weeklyEvaluation.people.map((person, index) => (
                  <tr key={person.id}>
                    <td>{index + 1}</td>
                    <td><strong>{person.name}</strong><br/>{person.site}</td>
                    <td>{person.tuesday}</td><td>{person.thursday}</td>
                    <td>{person.praktik}</td><td>{person.samapta}</td><td>{person.followup}</td>
                  </tr>
                ))}</tbody>
              </table>
              {weeklyEvaluation.people.some((person) => person.postOtherDays.length > 0) && (
                <p className="mpen-print-note">Catatan: terdapat Post-Test di luar jadwal Selasa/Kamis. Hasil tersebut tetap dihitung di rekap keseluruhan, tetapi tidak ditempatkan pada kolom Selasa/Kamis.</p>
              )}
            </>
          )}
          <h2>4. Temuan dan Tindak Lanjut</h2>
          <ul className="mpen-print-findings">{weeklyEvaluation.insights.map((item, index) => <li key={index}>{item}</li>)}</ul>
          <h2>5. Catatan Evaluasi Mentor</h2>
          <p className="mpen-print-notes">{evaluationNotesByWeek[selectedWeek]?.trim() || "Belum ada catatan evaluasi tambahan."}</p>
          <div className="mpen-print-signature"><div>Disusun oleh,<br/>Mentor / Admin OJT<br/><br/><br/><strong>{accountName}</strong></div><div>Mengetahui,<br/>Penanggung Jawab Program<br/><br/><br/><strong>_______________________</strong></div></div>
          <p className="mpen-print-note"><b>Catatan data:</b> Laporan hanya mencakup program aktif/approved yang dapat diakses akun ini dan tanggal pada Week terpilih. "Belum tercatat" berarti belum ada hasil di database, bukan bukti peserta tidak hadir. Nilai Pending tidak dihitung dalam rata-rata resmi. Riwayat tanpa marker persetujuan diperlakukan Verified sesuai kebijakan historis MineTrack. Catatan evaluasi pada halaman tidak disimpan ke Supabase.</p>
        </article>
      )}

      {detail && <div className="mpen-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null); }}><section className="mpen-modal" role="dialog" aria-modal="true" aria-labelledby="mpen-detail-title"><header><div><span className="mpen-modal-kicker">DETAIL PENILAIAN</span><h2 id="mpen-detail-title">{detail.title}</h2><p>{detail.person} · {detail.department} · {detail.site}</p></div><button type="button" onClick={() => setDetail(null)} aria-label="Tutup"><Icon name="close"/></button></header><div className="mpen-modal-body"><div className="mpen-detail-grid"><div><small>Status</small><StatusBadge status={detail.status}/></div><div><small>Tanggal Penilaian</small><strong>{formatDate(detail.date)}</strong></div><div><small>Nilai / Rata-rata Skor</small><strong>{formatNumber(detail.score, 2)}</strong></div><div><small>Jenis</small><strong>{tabLabel}</strong></div></div>
        {activeTab === "samapta" && <div className="mpen-detail-block"><strong>Rincian Lima Komponen Samapta</strong>{SAMAPTA_TYPES.map((type) => { const row = detail.rows?.find((item) => normalizeKey(item.test_type) === normalizeKey(type)); return <div className="mpen-component-row" key={type}><span>{type}</span><strong>{row ? `${formatNumber(row.result_value, 2)} ${row.result_unit || ""} · Skor ${formatNumber(row.score, 2)}` : "Belum ada data"}</strong></div>; })}</div>}
        {activeTab === "praktik" && <div className="mpen-detail-block"><strong>Dokumentasi Praktik</strong>{detail.evidence ? (previewLoading ? <p>Membuka dokumentasi...</p> : detailPreview ? <p>File: {detail.evidence.name}<br/><a className="mpen-evidence-link" href={detailPreview} target="_blank" rel="noopener noreferrer">Buka dokumentasi ↗</a></p> : <p>Dokumentasi tercatat ({detail.evidence.name}), tetapi tautan belum dapat dibuka.</p>) : <p>Dokumentasi tidak tercatat pada metadata pengajuan ini.</p>}</div>}
        {detail.verifiedAt && <div className="mpen-detail-block"><strong>Tanggal Verifikasi</strong><p>{new Date(detail.verifiedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</p></div>}
        {detail.details && <div className="mpen-detail-block"><strong>Catatan / Deskripsi</strong><p>{detail.details}</p></div>}
        {detail.status === "pending" && <div className="mpen-readonly-note">Data ini masih menunggu proses persetujuan sesuai kewenangan Admin/Mentor. Perubahan status dilakukan melalui halaman Verifikasi Kegiatan, bukan dari halaman monitoring.</div>}
      </div><footer><button type="button" onClick={() => { setDetail(null); setDetailPreview(null); }}>Tutup</button></footer></section></div>}
    </main>
  );
}

const css = `
.mpen-root,.mpen-root *{box-sizing:border-box}
.mpen-root{--mpen-bg:#0d171b;--mpen-panel:#17272b;--mpen-surface:#203438;--mpen-text:#edf8f4;--mpen-muted:#a5bbb8;--mpen-border:#30484b;--mpen-green:#58e4a4;min-height:100vh;background:var(--mpen-bg);color:var(--mpen-text);font:14px/1.5 Arial,Helvetica,sans-serif;color-scheme:dark}
:root:not([data-theme="dark"]) .mpen-root{--mpen-bg:#f1f6f3;--mpen-panel:#fff;--mpen-surface:#f4f8f6;--mpen-text:#183b32;--mpen-muted:#627c72;--mpen-border:#d5e4dc;--mpen-green:#087c58;color-scheme:light}
.mpen-root button,.mpen-root input,.mpen-root select{font:inherit}.mpen-root button{cursor:pointer}.mpen-root button:disabled{opacity:.55;cursor:not-allowed}.mpen-root :focus-visible{outline:2px solid var(--mpen-green);outline-offset:2px}
.mpen-shell{min-height:100vh}.mpen-sidebar{position:fixed;top:0;bottom:0;left:0;z-index:50;width:255px;padding:20px 14px 15px;display:flex;flex-direction:column;justify-content:space-between;overflow-y:auto;color:#fff;background:linear-gradient(170deg,#063c32 0%,#042e29 55%,#03231f 100%);box-shadow:5px 0 22px rgba(0,0,0,.1)}
html[data-theme="dark"] .mpen-sidebar{background:linear-gradient(170deg,#0b2a26,#071d1b 60%,#061514)}
.mpen-brand{padding:12px 10px 22px;margin-bottom:9px;border-bottom:1px solid #ffffff25}.mpen-brand-title{color:#fff;font-size:23px;font-weight:900;letter-spacing:-.7px;white-space:nowrap}.mpen-brand-title span{color:#48dfa7}.mpen-brand-title small{color:#b8dbce;font-size:10px;letter-spacing:0}.mpen-brand p{margin:9px 0 0;color:#c0ddd0;font-size:11px;line-height:1.7}
.mpen-nav{display:grid;gap:5px}.mpen-nav-group{padding:8px 0 17px;margin-bottom:12px;border-bottom:1px solid #ffffff25}.mpen-nav-label{padding:7px 9px 11px;color:#8acbb3;font-size:10px;font-weight:900;letter-spacing:1.2px}.mpen-nav-item{width:100%;min-height:43px;display:flex;align-items:center;gap:11px;padding:10px;border:0;border-radius:9px;background:transparent;color:#d6e8e0;text-align:left;font-size:12px;font-weight:700}.mpen-nav-item:hover,.mpen-nav-item.active{background:#0b9868;color:#fff}.mpen-nav-item.active{box-shadow:inset 0 0 0 1px #39c891}.mpen-sidebar-bottom{display:grid;gap:6px}.mpen-user{display:flex;align-items:center;gap:10px;margin:0 0 7px;padding:12px;border:1px solid #ffffff22;border-radius:11px;background:#ffffff0c}.mpen-user>span,.mpen-account>span{width:40px;height:40px;display:grid;place-items:center;flex:none;border-radius:50%;background:#d7f4e5;color:#07583e;font-weight:900}.mpen-user strong,.mpen-user small,.mpen-account strong,.mpen-account small{display:block}.mpen-user strong,.mpen-account strong{font-size:12px;color:#fff}.mpen-user small,.mpen-account small{font-size:10px;color:#c0d9ce}
.mpen-main{min-width:0;margin-left:255px;padding:15px 19px 22px;display:grid;gap:13px}.mpen-mobile-head{display:none}.mpen-page-head{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:17px 19px;border:1px solid var(--mpen-border);border-radius:13px;background:linear-gradient(110deg,#0b302a,#124a3b)}.mpen-eyebrow{color:#80e4b6;font-size:10px;font-weight:900;letter-spacing:1.1px}.mpen-page-head h1{margin:3px 0 2px;color:#f5fff9;font-size:29px;line-height:1.2}.mpen-page-head p{margin:0;color:#c4ddd1;font-size:12px}.mpen-head-actions{display:grid;justify-items:end;gap:9px}.mpen-account{display:flex;align-items:center;gap:9px}.mpen-dashboard{display:flex;align-items:center;gap:7px;padding:9px 12px;border:1px solid #26aa79;border-radius:9px;background:#07875d;color:#fff;font-size:11px;font-weight:800}
.mpen-alert{padding:11px 13px;border-radius:9px;font-size:12px}.mpen-alert.error{border:1px solid #96535d;background:#47292f;color:#ffd9dd}.mpen-tab-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.mpen-tab{min-height:48px;display:flex;align-items:center;justify-content:center;gap:9px;border:1px solid var(--mpen-border);border-radius:9px;background:var(--mpen-panel);color:var(--mpen-text);font-weight:800}.mpen-tab small{color:var(--mpen-muted);font-size:10px;font-weight:500}.mpen-tab.active{border-color:#159b6b;background:#087c58;color:#fff}.mpen-tab.active small{color:#d6f6e8}
.mpen-content-panel,.mpen-table-panel{min-width:0;padding:16px;border:1px solid var(--mpen-border);border-radius:13px;background:var(--mpen-panel)}.mpen-section-heading{display:flex;align-items:center;justify-content:space-between;gap:15px;margin-bottom:14px}.mpen-section-heading>div:first-child{display:flex;align-items:center;gap:12px;min-width:0}.mpen-section-icon{width:46px;height:46px;display:grid;place-items:center;flex:none;border-radius:11px;background:#0b795b;color:#8df0c0}.mpen-section-heading h2{margin:0;font-size:20px}.mpen-section-heading p{margin:2px 0 0;color:var(--mpen-muted);font-size:11px}.mpen-period{display:flex;align-items:center;gap:9px;padding:9px 12px;border:1px solid var(--mpen-border);border-radius:9px;background:var(--mpen-surface)}.mpen-period small,.mpen-period strong{display:block}.mpen-period small{color:var(--mpen-muted);font-size:9px}.mpen-period strong{font-size:11px}
.mpen-summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.mpen-stat{min-width:0;display:flex;align-items:center;gap:11px;padding:13px;border:1px solid var(--mpen-border);border-radius:11px;background:var(--mpen-surface)}.mpen-stat-icon{width:43px;height:43px;display:grid;place-items:center;flex:none;border-radius:10px}.mpen-stat-icon.blue{background:#153d53;color:#83caff}.mpen-stat-icon.green{background:#12533c;color:#6ce5ad}.mpen-stat-icon.amber{background:#55401e;color:#f1c36a}.mpen-stat small,.mpen-stat strong,.mpen-stat em{display:block}.mpen-stat small{color:var(--mpen-muted);font-size:10px;font-weight:700}.mpen-stat strong{font-size:25px;line-height:1.2}.mpen-stat em{margin-top:2px;color:var(--mpen-muted);font-size:9px;font-style:normal}.mpen-stat.warning strong{color:#e6b75b}.mpen-stat.verified strong{color:var(--mpen-green)}
.mpen-progress-panel{margin-top:11px;padding:13px 15px;border:1px solid var(--mpen-border);border-radius:10px;background:var(--mpen-surface)}.mpen-progress-heading,.mpen-progress-foot{display:flex;justify-content:space-between;align-items:center;gap:10px}.mpen-progress-heading strong:first-child{font-size:12px}.mpen-progress-heading strong:last-child{font-size:16px;color:var(--mpen-green)}.mpen-progress-track{height:12px;margin:8px 0;overflow:hidden;border-radius:99px;background:var(--mpen-border)}.mpen-progress-track span{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#0aa66f,#45df9f)}.mpen-progress-foot{color:var(--mpen-muted);font-size:10px}.mpen-progress-foot b{color:var(--mpen-green)}
.mpen-secondary-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-top:10px}.mpen-secondary-summary>div{padding:10px 12px;border:1px solid var(--mpen-border);border-radius:9px;background:var(--mpen-surface)}.mpen-secondary-summary small,.mpen-secondary-summary strong,.mpen-secondary-summary em{display:block}.mpen-secondary-summary small{color:var(--mpen-muted);font-size:9px}.mpen-secondary-summary strong{margin-top:2px;font-size:18px}.mpen-secondary-summary em{color:var(--mpen-muted);font-size:9px;font-style:normal}.mpen-count-note{margin:10px 0 0;color:var(--mpen-muted);font-size:10px;line-height:1.5}.mpen-loading{padding:32px;text-align:center;color:var(--mpen-muted);font-size:12px}
.mpen-table-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.mpen-table-heading h2{margin:0;font-size:19px}.mpen-table-heading p{margin:2px 0 0;color:var(--mpen-muted);font-size:11px}.mpen-table-actions{display:flex;gap:8px;align-items:center}.mpen-search{min-width:250px;display:flex;align-items:center;gap:8px;padding:0 10px;border:1px solid var(--mpen-border);border-radius:8px;background:var(--mpen-surface);color:var(--mpen-muted)}.mpen-search input{width:100%;min-height:37px;border:0;outline:none;background:transparent;color:var(--mpen-text);font-size:11px}.mpen-export,.mpen-reset{min-height:37px;padding:8px 11px;border:1px solid var(--mpen-border);border-radius:8px;background:var(--mpen-surface);color:var(--mpen-text);font-size:11px;font-weight:800}.mpen-export{display:flex;align-items:center;gap:6px;border-color:#32966e}.mpen-filters{display:grid;grid-template-columns:1.1fr 1.1fr 1fr 1fr auto;gap:9px;align-items:end;margin:13px 0;padding-bottom:13px;border-bottom:1px solid var(--mpen-border)}.mpen-filters label{display:grid;gap:5px;min-width:0}.mpen-filters label span{color:var(--mpen-muted);font-size:10px;font-weight:700}.mpen-filters input,.mpen-filters select{width:100%;min-width:0;min-height:37px;padding:8px 9px;border:1px solid var(--mpen-border);border-radius:8px;background:var(--mpen-surface);color:var(--mpen-text);font-size:11px}
.mpen-table-wrap{width:100%;overflow-x:auto}.mpen-table{width:100%;border-collapse:collapse;min-width:850px}.mpen-table th{padding:10px 9px;background:var(--mpen-surface);color:var(--mpen-muted);font-size:10px;text-align:left;white-space:nowrap}.mpen-table td{padding:10px 9px;border-bottom:1px solid var(--mpen-border);font-size:11px;vertical-align:middle}.mpen-table td strong,.mpen-table td small{display:block}.mpen-table td small{margin-top:2px;color:var(--mpen-muted);font-size:9px}.mpen-status{display:inline-flex;padding:5px 8px;border-radius:7px;font-size:9px;font-weight:800;white-space:nowrap}.mpen-status.verified{background:#174b37;color:#a5f0c7}.mpen-status.pending{background:#584321;color:#ffdb93}.mpen-status.other{background:#4a3438;color:#f2c3c7}.mpen-status.not-started{background:#35434a;color:#cbd5d8}.mpen-detail-btn{display:flex;align-items:center;gap:6px;padding:7px 9px;border:1px solid var(--mpen-border);border-radius:7px;background:var(--mpen-surface);color:var(--mpen-text);font-size:10px;font-weight:700;white-space:nowrap}.mpen-empty{padding:28px!important;text-align:center;color:var(--mpen-muted)}.mpen-table-footer{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;color:var(--mpen-muted);font-size:10px}.mpen-pagination{display:flex;align-items:center;gap:9px}.mpen-pagination button{width:29px;height:29px;border:1px solid var(--mpen-border);border-radius:7px;background:var(--mpen-surface);color:var(--mpen-text)}.mpen-pagination button:disabled{opacity:.4}.mpen-footer{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:5px 2px;color:var(--mpen-muted);font-size:9px}
.mpen-modal-backdrop{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;background:rgba(0,15,13,.76)}.mpen-modal{width:min(100%,620px);max-height:90vh;overflow:auto;border:1px solid var(--mpen-border);border-radius:14px;background:var(--mpen-panel);box-shadow:0 22px 65px rgba(0,0,0,.35)}.mpen-modal>header{display:flex;justify-content:space-between;gap:14px;padding:17px;border-bottom:1px solid var(--mpen-border)}.mpen-modal>header h2{margin:5px 0;font-size:19px}.mpen-modal>header p{margin:0;color:var(--mpen-muted);font-size:11px}.mpen-modal>header button{width:34px;height:34px;display:grid;place-items:center;border:1px solid var(--mpen-border);border-radius:8px;background:var(--mpen-surface);color:var(--mpen-text)}.mpen-modal-kicker{color:var(--mpen-green);font-size:9px;font-weight:900;letter-spacing:1px}.mpen-modal-body{padding:17px}.mpen-detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.mpen-detail-grid>div{display:grid;gap:5px;padding:11px;border:1px solid var(--mpen-border);border-radius:8px;background:var(--mpen-surface)}.mpen-detail-grid small{color:var(--mpen-muted);font-size:9px}.mpen-detail-grid strong{font-size:12px}.mpen-detail-block{margin-top:12px;padding:12px;border:1px solid var(--mpen-border);border-radius:9px;background:var(--mpen-surface)}.mpen-detail-block>strong{display:block;margin-bottom:8px;font-size:11px}.mpen-detail-block p{margin:0;color:var(--mpen-muted);font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere}.mpen-evidence-link{display:inline-block;margin-top:6px;color:var(--mpen-green);font-weight:800;text-decoration:underline}.mpen-component-row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--mpen-border);font-size:10px}.mpen-component-row:last-child{border-bottom:0}.mpen-component-row strong{text-align:right}.mpen-readonly-note{margin-top:12px;padding:10px;border-left:3px solid #d6aa56;border-radius:6px;background:#4b3b21;color:#ffdfa1;font-size:10px}.mpen-modal>footer{display:flex;justify-content:flex-end;padding:0 17px 17px}.mpen-modal>footer button{padding:9px 14px;border:1px solid var(--mpen-border);border-radius:8px;background:var(--mpen-surface);color:var(--mpen-text);font-size:11px;font-weight:800}
.mpen-week-panel{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:14px;padding:16px;border:1px solid var(--mpen-border);border-radius:13px;background:var(--mpen-panel)}
.mpen-week-info{display:grid;gap:4px}.mpen-week-info>span{font-size:10px;font-weight:900;letter-spacing:1px;color:var(--mpen-green)}.mpen-week-info>strong{font-size:22px}.mpen-week-info>small{font-size:11px;color:var(--mpen-muted)}
.mpen-week-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:end}.mpen-week-controls>button{min-width:37px;min-height:39px;border:1px solid var(--mpen-border);border-radius:9px;background:var(--mpen-surface);color:var(--mpen-text);font-weight:900;font-size:22px}.mpen-week-controls>button:disabled{opacity:.4;cursor:not-allowed}.mpen-week-controls>label{display:grid;gap:4px}.mpen-week-controls>label>span{font-size:10px;color:var(--mpen-muted)}.mpen-week-controls select{height:39px;min-width:245px;max-width:100%;border:1px solid var(--mpen-border);border-radius:9px;padding:8px 9px;background:var(--mpen-surface);color:var(--mpen-text);font-size:11px}.mpen-week-controls>button.mpen-week-today{font-size:11px;font-weight:800;padding:0 11px;color:var(--mpen-green)}
.mpen-day-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:13px}.mpen-day-card{padding:13px;border:1px solid var(--mpen-border);border-radius:10px;background:var(--mpen-surface);display:grid;gap:8px}.mpen-day-card>div:first-child{display:flex;justify-content:space-between;align-items:center;gap:10px}.mpen-day-card>div:first-child>strong{font-size:13px}.mpen-day-card>div:first-child>small{color:var(--mpen-muted);font-size:10px}.mpen-day-count{display:flex;align-items:center;gap:9px}.mpen-day-count strong{font-size:24px;color:var(--mpen-green)}.mpen-day-count span{font-size:10px;color:var(--mpen-muted)}.mpen-day-card p{margin:0;font-size:10px;color:var(--mpen-text)}.mpen-day-card>small{font-size:10px;color:var(--mpen-muted)}
/* Evaluasi lintas-jenis pada halaman monitoring */
.mpen-week-evaluation{padding:16px;border:1px solid var(--mpen-border);border-radius:13px;background:var(--mpen-panel)}
.mpen-eval-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.mpen-eval-head h2{font-size:19px;margin:3px 0}.mpen-eval-head p{margin:2px 0;color:var(--mpen-muted);font-size:11px}.mpen-eval-eyebrow{font-size:10px;font-weight:800;letter-spacing:1px;color:var(--mpen-green)}
.mpen-print-button{display:flex;gap:8px;align-items:center;justify-content:center;padding:11px 14px;border:1px solid #1aaa76;border-radius:9px;background:#0b815f;color:#fff!important;font-size:12px;font-weight:800}.mpen-print-button:disabled{opacity:.5}
.mpen-eval-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:13px}.mpen-eval-card{padding:12px;border:1px solid var(--mpen-border);border-radius:10px;background:var(--mpen-surface)}.mpen-eval-card>strong{font-size:13px}.mpen-eval-card p{margin:7px 0;color:var(--mpen-muted);font-size:10px}.mpen-eval-card small{color:var(--mpen-muted);font-size:10px}.mpen-eval-metrics{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;font-size:15px;font-weight:900}.mpen-eval-metrics span:first-child{color:var(--mpen-green)}.mpen-eval-metrics span:last-child{color:#d8a64c}
.mpen-eval-bottom{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}.mpen-eval-insights,.mpen-eval-notes{display:block;padding:12px;border:1px solid var(--mpen-border);border-radius:9px;background:var(--mpen-surface)}.mpen-eval-insights>strong,.mpen-eval-notes>strong{display:block;font-size:12px}.mpen-eval-insights ul{padding-left:17px;margin:8px 0 0;color:var(--mpen-text);font-size:11px;line-height:1.6}.mpen-eval-notes textarea{display:block;width:100%;min-height:95px;resize:vertical;padding:9px;margin-top:8px;border:1px solid var(--mpen-border);border-radius:7px;background:var(--mpen-panel);color:var(--mpen-text);font-size:12px;font-family:inherit}.mpen-eval-notes small,.mpen-eval-muted{display:block;margin-top:6px;color:var(--mpen-muted);font-size:10px}
.mpen-print-report{display:none}
@media(max-width:760px){.mpen-eval-grid{grid-template-columns:1fr}.mpen-eval-bottom{grid-template-columns:1fr}.mpen-print-button{width:100%}}
@media print {
  @page { size: A4 landscape; margin: 12mm }
  html,body { background:white!important; color:black!important; margin:0!important; padding:0!important }
  .mpen-root{background:#fff!important;color:#111!important;min-height:0!important;color-scheme:light!important;font:10pt/1.4 Arial,Helvetica,sans-serif!important}
  .mpen-shell,.mpen-overlay,.mpen-modal-backdrop{display:none!important}
  .mpen-print-report{display:block!important;width:100%;margin:0!important;padding:0!important;background:#fff!important;color:#111!important;overflow:visible!important}
  .mpen-print-report *{color:#111!important;background:transparent!important;box-shadow:none!important}
  .mpen-print-header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #13533c;padding-bottom:12px;margin-bottom:15px}
  .mpen-print-header span{font-size:9pt;font-weight:800;letter-spacing:.5px}.mpen-print-header h1{font-size:16pt;margin:6px 0 2px}.mpen-print-header p{font-size:10pt;margin:0}.mpen-print-meta{flex:none;font-size:8pt;line-height:1.65}
  .mpen-print-report h2{font-size:11pt;margin:13px 0 6px;padding:0 0 4px;border-bottom:1px solid #91b3a4;break-after:avoid}
  .mpen-print-table{width:100%;border-collapse:collapse;font-size:8pt;table-layout:fixed;margin:5px 0 11px}
  .mpen-print-table th,.mpen-print-table td{border:1px solid #9cafa7;padding:5px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
  .mpen-print-table th{background:#eaf3ee!important;font-weight:800}
  .mpen-print-table thead{display:table-header-group}
  .mpen-print-table tr{break-inside:avoid;page-break-inside:avoid}
  .mpen-print-people th:nth-child(1),.mpen-print-people td:nth-child(1){width:4%}
  .mpen-print-people th:nth-child(2),.mpen-print-people td:nth-child(2){width:17%}
  .mpen-print-people th:nth-child(3),.mpen-print-people td:nth-child(3),.mpen-print-people th:nth-child(4),.mpen-print-people td:nth-child(4){width:18%}
  .mpen-print-people th:nth-child(5),.mpen-print-people td:nth-child(5),.mpen-print-people th:nth-child(6),.mpen-print-people td:nth-child(6){width:13%}
  .mpen-print-people th:nth-child(7),.mpen-print-people td:nth-child(7){width:17%}
  .mpen-print-findings{font-size:9pt;line-height:1.55;margin:5px 0 12px;padding-left:21px}
  .mpen-print-notes{min-height:45px;white-space:pre-wrap;border:1px solid #adbbb2!important;padding:10px;margin:5px 0 15px;font-size:9pt;overflow-wrap:anywhere}
  .mpen-print-signature{display:flex;justify-content:space-around;gap:15px;break-inside:avoid;text-align:center;margin:20px 0 14px;font-size:9pt}.mpen-print-signature>div{width:38%}
  .mpen-print-note{font-size:7.5pt;line-height:1.45;color:#555!important;margin:8px 0;overflow-wrap:anywhere}
}
@media(max-width:1100px){.mpen-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.mpen-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.mpen-reset{justify-self:start}}
@media(max-width:760px){.mpen-sidebar{width:275px;transform:translateX(-105%);transition:transform .2s ease;z-index:55}.mpen-sidebar.open{transform:translateX(0)}.mpen-overlay{display:block;position:fixed;inset:0;z-index:54;width:100%;height:100%;border:0;background:rgba(0,20,17,.65)}.mpen-main{margin-left:0;padding:12px}.mpen-mobile-head{display:flex;align-items:center;justify-content:space-between;min-height:48px;margin:-12px -12px 0;padding:8px 13px;background:#06392e;color:#fff}.mpen-mobile-head strong{font-size:17px}.mpen-mobile-head strong span{color:#53e7a5}.mpen-mobile-head button{width:35px;height:35px;display:grid;place-items:center;border:1px solid #ffffff35;border-radius:8px;background:#ffffff12;color:#fff}.mpen-page-head{align-items:flex-start;padding:14px}.mpen-head-actions{justify-items:start}.mpen-section-heading{align-items:flex-start;flex-direction:column}.mpen-table-heading{align-items:stretch}.mpen-table-actions{width:100%}.mpen-search{flex:1;min-width:0}}
@media(max-width:520px){.mpen-week-controls{width:100%}.mpen-week-controls>label{flex:1;min-width:0}.mpen-week-controls select{width:100%;min-width:0}.mpen-day-grid{grid-template-columns:1fr}.mpen-page-head{flex-direction:column}.mpen-tab{flex-direction:column;gap:4px;padding:9px 4px;font-size:11px}.mpen-tab small{font-size:8px}.mpen-summary-grid{grid-template-columns:1fr 1fr;gap:7px}.mpen-stat{padding:9px;gap:8px}.mpen-stat-icon{width:34px;height:34px}.mpen-stat strong{font-size:21px}.mpen-stat small{font-size:9px}.mpen-stat em{font-size:8px}.mpen-secondary-summary{grid-template-columns:1fr 1fr}.mpen-progress-foot{align-items:flex-start;flex-direction:column}.mpen-filters{grid-template-columns:1fr 1fr}.mpen-table-actions{flex-wrap:wrap}.mpen-search{flex-basis:100%}.mpen-export{flex:1;justify-content:center}.mpen-table-footer{align-items:flex-start;flex-direction:column}.mpen-footer{display:grid}.mpen-detail-grid{grid-template-columns:1fr 1fr}}

.mpen-root .mpen-sidebar,html[data-theme="dark"] .mpen-root .mpen-sidebar{background-color:#092d28;background-image:linear-gradient(180deg,#092d28 0%,#092d28 48%,rgba(9,45,40,.94) 65%,rgba(4,35,30,.48) 100%),url("/background-erg.png.PNG");background-position:center,bottom center;background-size:cover,auto 46%;background-repeat:no-repeat;justify-content:flex-start;scrollbar-width:thin}
.mpen-root .mpen-nav-group{padding:8px 0 10px;margin-bottom:0}.mpen-root .mpen-nav-label{color:#e5c46c;font-size:10px;letter-spacing:1.2px}.mpen-root .mpen-nav-item{min-height:40px;padding:8px 10px;font-size:12px;line-height:1.4;gap:10px}.mpen-root .mpen-nav-item svg{flex-shrink:0}.mpen-root .mpen-nav-item.active{background:linear-gradient(100deg,#008954,#00a76a)}.mpen-root .mpen-sidebar-bottom{margin-top:8px;padding-top:8px}.mpen-root .mpen-user{width:100%;text-align:left;color:#e5f6ed;background:transparent;border:0;padding:8px 10px;margin-bottom:3px}.mpen-user:hover{background:#ffffff16}.mpen-user svg{flex-shrink:0}.mpen-erg-footer{margin-top:auto;padding:42px 8px 12px;display:flex;align-items:center;gap:10px;color:white}.mpen-erg-footer strong{font-size:29px;font-style:italic;color:#f4cc57}.mpen-erg-footer span{font-size:10px;line-height:1.5;border-left:1px solid #ffffff55;padding-left:10px}
.mpen-dialog-backdrop{position:fixed;inset:0;z-index:1000;background:#0009;display:grid;place-items:center;padding:20px}.mpen-dialog{width:min(420px,100%);padding:20px;border:1px solid var(--mpen-border);border-radius:14px;background:var(--mpen-panel);color:var(--mpen-text);display:grid;gap:10px;max-height:90vh;overflow:auto}.mpen-dialog h2,.mpen-dialog p{margin:0}.mpen-dialog button{padding:10px;border:1px solid var(--mpen-border);border-radius:8px;background:var(--mpen-surface);color:var(--mpen-text)}
@media print{.mpen-dialog-backdrop{display:none!important}}
`;
