"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import WeeklySchedulePoster, { FUTURE_WEEKLY_SCHEDULE } from "../components/WeeklySchedulePoster";

// ======================================================
// OJT MINETRACK V2.0
// DASHBOARD PESERTA — MONITORING TERINTEGRASI
//
// - Light / Dark Mode global
// - Tombol tema hanya pada Dashboard awal
// - Admin preview tetap menggunakan akun Admin
// - Pilihan peserta, menu, dan minggu dipulihkan
// - Monitoring dan riwayat Achievement dalam satu halaman
// - Rumus progres dan approval dipertahankan
// - Tidak mengubah struktur database Supabase
//
// PERBAIKAN DOKUMENTASI ACHIEVEMENT:
// - Metadata OJT_FILE_V1 tidak tampil sebagai teks
// - Deskripsi kegiatan tetap ditampilkan
// - Nama file dokumentasi ditampilkan
// - Tombol Lihat Bukti menggunakan Supabase Storage
// - Cetak PDF tidak menampilkan metadata mentah
// ======================================================

const TOTAL_WEEKS = 25;
const BACKGROUND_IMAGE = "/background-erg.png.PNG";
const THEME_KEY = "ojt-minetrack-theme";
const VIEW_KEY = "ojt-minetrack-participant-view-v2";

const TARGETS = [
  { name: "Fisik", target: 25, icon: "run" },
  { name: "Training", target: 4, icon: "training" },
  { name: "Sosialisasi", target: 3, icon: "users" },
  { name: "Coaching", target: 1, icon: "message" },
  { name: "Orientasi Area", target: 2, icon: "compass" },
  { name: "Hazard", target: 2, icon: "warning" },
];

const META_START = "[[SIMPER_V2]]";
const META_END = "[[/SIMPER_V2]]";

const MENUS = [
 {id:"dashboard",label:"Dashboard",icon:"home"}, {id:"jadwal",label:"Jadwal Kegiatan",icon:"calendar"},
 {id:"input-kegiatan",label:"Input Kegiatan",icon:"clipboard"}, {id:"monitoring",label:"Monitoring & Achievement",icon:"chart"},
 {id:"hasil",label:"Penilaian & Evaluasi",icon:"file"}, {id:"simper",label:"Lisensi & Kompetensi",icon:"shield"}
];

// MENU INPUT: satu akses terpusat; link Google Forms tetap di Jadwal Kegiatan.
// Input manual Post-Test adalah opsi setelah arahan Mentor, bukan kewajiban.
// Pengajuan baru tetap Pending sampai verifikasi Admin.
const INPUT_MENUS = [
  { id: "achievement", label: "Input Achievement", icon: "trophy" },
  { id: "posttest", label: "Input Post-Test", icon: "file" },
  { id: "praktik", label: "Input Praktik", icon: "tools", route: (id) => `/praktik/${id}` },
  { id: "samapta", label: "Input Samapta", icon: "run", route: (id) => `/samapta/${id}` },
  { id: "lisensi", label: "Input Lisensi", icon: "shield" },
  { id: "kompetensi", label: "Input Kompetensi", icon: "graduation" },
];

// Materi konsisten dengan form Post-Test Mentor/Admin yang sudah dipakai.
const POST_TEST_MATERIALS = [
  "HAR", "Fire", "Hazmat", "CSR", "Navigasi Darat",
  "Water Rescue", "Medical", "CSSR", "Size Up", "RAR",
];

const PAGE_TITLES = {
  dashboard: "Dashboard Peserta",
  jadwal: "Jadwal Kegiatan",
  monitoring: "Monitoring & Achievement",
  achievement: "Monitoring & Achievement",
  "input-achievement": "Input Achievement",
  hasil: "Penilaian & Evaluasi",
  "input-kegiatan": "Input Kegiatan",
  "input-posttest": "Input Post-Test",
  "input-lisensi": "Input Lisensi",
  "input-kompetensi": "Input Kompetensi",
  simper: "Lisensi & Kompetensi",
  rapor: "Rapor & Evaluasi",
  profil: "Profil Akun",
};

// ======================================================
// PERBAIKAN DOKUMENTASI ACHIEVEMENT
//
// Mengikuti format dari halaman Input Achievement.
// Tidak memerlukan kolom database tambahan.
// ======================================================

const ACHIEVEMENT_BUCKET = "achievement-files";
const ACHIEVEMENT_FILE_MARKER = "[[OJT_FILE_V1:";

/**
 * Pisahkan teks deskripsi dengan metadata lampiran.
 *
 * Format penyimpanan dari Input Achievement:
 *
 * Deskripsi kegiatan
 * [[OJT_FILE_V1:<encoded JSON>]]
 *
 * JSON memuat:
 * {
 *   name: "nama-file.jpg",
 *   path: "program-id/file.jpg"
 * }
 *
 * Metadata dihapus hanya dari tampilan.
 * Nilai asli database tidak diubah.
 */
function parseAchievementDescription(raw) {
  const source = String(raw ?? "");
  let file = null;

  // Hilangkan seluruh penanda metadata yang lengkap.
  const cleaned = source.replace(
    /\[\[OJT_FILE_V1:([\s\S]*?)\]\]/g,
    (_match, encoded) => {
      try {
        const metadata = JSON.parse(
          decodeURIComponent(encoded)
        );

        if (
          metadata &&
          typeof metadata === "object" &&
          !Array.isArray(metadata) &&
          typeof metadata.path === "string" &&
          metadata.path.trim()
        ) {
          file = {
            name:
              typeof metadata.name === "string" &&
              metadata.name.trim()
                ? metadata.name.trim()
                : "Dokumentasi Achievement",
            path: metadata.path.trim(),
          };
        }
      } catch {
        // Metadata tidak valid tetap disembunyikan
        // agar tidak muncul sebagai kode mentah.
      }

      return "";
    }
  );

  // Antisipasi metadata tidak lengkap yang tidak
  // mempunyai penutup "]]".
  const markerIndex = cleaned.indexOf(
    ACHIEVEMENT_FILE_MARKER
  );

  const description = (
    markerIndex >= 0
      ? cleaned.slice(0, markerIndex)
      : cleaned
  ).trim();

  return {
    description,
    file,
  };
}

// ======================================================
// JADWAL WEEK 08–15
// Tanggal, kegiatan, dan materi dipertahankan.
// Deskripsi panjang ditampilkan bila dibuka.
// ======================================================

const ORIGINAL_WEEKLY_SCHEDULE = [
  // Jadwal Week 07 yang tercantum dalam Excel Link Andien.xlsx.
  // Materi tidak disebutkan dalam Excel, sehingga judulnya mengikuti tanggal.
  {
    id: "w07-tue-posttest",
    week: 7,
    start: "2026-10-27",
    end: "2026-10-27",
    type: "Post-Test",
    title: "Post-Test Selasa, 27 Oktober 2026",
    description: "Akses sesuai jadwal pada tanggal yang ditetapkan.",
    icon: "clipboard",
  },
  {
    id: "w07-thu-posttest",
    week: 7,
    start: "2026-10-29",
    end: "2026-10-29",
    type: "Post-Test",
    title: "Post-Test Kamis, 29 Oktober 2026",
    description: "Akses sesuai jadwal pada tanggal yang ditetapkan.",
    icon: "clipboard",
  },
  {
    id: "w08-navigation",
    week: 8,
    start: "2026-11-03",
    end: "2026-11-03",
    type: "Post-Test",
    title: "Post Test Navigasi Darat",
    description:
      "Evaluasi kompas, pembacaan peta, penentuan arah, dan koordinat.",
    icon: "compass",
  },
  {
    id: "w08-water",
    week: 8,
    start: "2026-11-05",
    end: "2026-11-05",
    type: "Post-Test",
    title: "Post Test Water Rescue",
    description:
      "Evaluasi keselamatan perairan, penyelamatan korban, dan penggunaan peralatan rescue.",
    icon: "water",
  },
  {
    id: "w08-tog",
    week: 8,
    start: "2026-11-01",
    end: "2026-11-07",
    type: "Praktik",
    title: "Praktik Donning & Doffing TOG",
    description:
      "Praktik penggunaan dan pelepasan Turnout Gear sesuai prosedur. Pelaksanaan mengikuti jadwal site.",
    icon: "vest",
  },
  {
    id: "w09-medical",
    week: 9,
    start: "2026-11-10",
    end: "2026-11-10",
    type: "Post-Test",
    title: "Post Test Materi Medical",
    description:
      "Evaluasi scene size-up, primary assessment, penanganan awal korban, bantuan hidup dasar, trauma, stabilisasi, dan evakuasi medis.",
    icon: "medical",
  },
  {
    id: "w09-cssr",
    week: 9,
    start: "2026-11-12",
    end: "2026-11-12",
    type: "Post-Test",
    title: "Post Test Materi CSSR",
    description:
      "Evaluasi bahaya struktur runtuh, prosedur keselamatan, pencarian dan penyelamatan korban, serta penggunaan peralatan CSSR.",
    icon: "rescue",
  },
  {
    id: "w09-extrication",
    week: 9,
    start: "2026-11-08",
    end: "2026-11-14",
    type: "Praktik",
    title: "Praktik Ekstrikasi Ram, Spreader & Cutter",
    description:
      "Praktik penggunaan peralatan hidraulik Ram, Spreader, dan Cutter. Pelaksanaan mengikuti jadwal site.",
    icon: "tools",
  },
  {
    id: "w10-sizeup",
    week: 10,
    start: "2026-11-17",
    end: "2026-11-17",
    type: "Post-Test",
    title: "Post Test Materi Scene Size Up",
    description:
      "Evaluasi identifikasi bahaya, penilaian situasi awal, prioritas penanganan, kebutuhan sumber daya, dan sistem komando.",
    icon: "clipboard",
  },
  {
    id: "w10-rar",
    week: 10,
    start: "2026-11-19",
    end: "2026-11-19",
    type: "Post-Test",
    title: "Post Test Materi RAR",
    description:
      "Evaluasi Road Accident Rescue, pengamanan lokasi, stabilisasi kendaraan, teknik ekstrikasi, penggunaan peralatan rescue, dan evakuasi.",
    icon: "rescue",
  },
  {
    id: "w10-cpr",
    week: 10,
    start: "2026-11-15",
    end: "2026-11-21",
    type: "Praktik",
    title: "Praktik CPR & AED",
    description:
      "Praktik bantuan hidup dasar, teknik CPR, penggunaan AED, koordinasi tim, dan evaluasi sesuai prosedur. Jadwal mengikuti site.",
    icon: "medical",
  },
  {
    id: "w11-har",
    week: 11,
    start: "2026-11-24",
    end: "2026-11-24",
    type: "Post-Test",
    title: "Post Test Materi HAR",
    description:
      "Evaluasi High Angle Rescue, identifikasi bahaya ketinggian, anchor dan belay, rope rescue, serta pengangkatan dan penurunan korban.",
    icon: "rope",
  },
  {
    id: "w11-fire",
    week: 11,
    start: "2026-11-26",
    end: "2026-11-26",
    type: "Post-Test",
    title: "Post Test Materi Fire",
    description:
      "Evaluasi klasifikasi dan bahaya kebakaran, teknik pemadaman, penggunaan APAR dan peralatan fire fighting, serta keselamatan.",
    icon: "fire",
  },
  {
    id: "w11-patient",
    week: 11,
    start: "2026-11-22",
    end: "2026-11-28",
    type: "Praktik",
    title: "Praktik Patient Assessment (Trauma)",
    description:
      "Praktik scene size-up, primary assessment, secondary assessment, trauma management, dan patient handover. Jadwal mengikuti site.",
    icon: "medical",
  },
  {
    id: "w12-hazmat",
    week: 12,
    start: "2026-12-01",
    end: "2026-12-01",
    type: "Post-Test",
    title: "Post Test Materi Hazmat",
    description:
      "Evaluasi identifikasi bahan berbahaya, karakteristik bahaya, penggunaan APD, penanganan insiden HAZMAT, dan pengendalian risiko.",
    icon: "warning",
  },
  {
    id: "w12-csr",
    week: 12,
    start: "2026-12-03",
    end: "2026-12-03",
    type: "Post-Test",
    title: "Post Test Materi CSR",
    description:
      "Evaluasi Confined Space Rescue, bahaya ruang terbatas, prosedur keselamatan, akses dan evakuasi korban, serta penggunaan peralatan rescue.",
    icon: "rescue",
  },
  {
    id: "w12-spinal",
    week: 12,
    start: "2026-11-29",
    end: "2026-12-05",
    type: "Praktik",
    title: "Praktik Spinal Immobilization",
    description:
      "Praktik penanganan korban dengan dugaan cedera tulang belakang menggunakan teknik dan peralatan imobilisasi. Jadwal mengikuti site.",
    icon: "medical",
  },
  {
    id: "w13-navigation",
    week: 13,
    start: "2026-12-08",
    end: "2026-12-08",
    type: "Post-Test",
    title: "Post Test Materi Navigasi Darat",
    description:
      "Evaluasi kompas, GPS, pembacaan peta topografi, penentuan arah dan koordinat, serta perencanaan rute aman.",
    icon: "compass",
  },
  {
    id: "w13-water",
    week: 13,
    start: "2026-12-10",
    end: "2026-12-10",
    type: "Post-Test",
    title: "Post Test Materi Water Rescue",
    description:
      "Evaluasi keselamatan perairan, penggunaan peralatan rescue, serta metode Reach, Throw, Row, dan Go.",
    icon: "water",
  },
  {
    id: "w13-knots",
    week: 13,
    start: "2026-12-06",
    end: "2026-12-12",
    type: "Praktik",
    title: "Praktik Simpul (Rescue Knots)",
    description:
      "Praktik Figure Eight Knot, Bowline Knot, Clove Hitch, Double Fisherman's Knot, Prusik Knot, serta pemeriksaan simpul dan keselamatan.",
    icon: "rope",
  },
  {
    id: "w14-medical",
    week: 14,
    start: "2026-12-15",
    end: "2026-12-15",
    type: "Post-Test",
    title: "Post Test Materi Medical",
    description:
      "Evaluasi scene size-up, primary assessment, bantuan hidup dasar, trauma management, stabilisasi, dan evakuasi medis.",
    icon: "medical",
  },
  {
    id: "w14-cssr",
    week: 14,
    start: "2026-12-17",
    end: "2026-12-17",
    type: "Post-Test",
    title: "Post Test Materi CSSR",
    description:
      "Evaluasi bahaya struktur runtuh, teknik pencarian dan penyelamatan korban, stabilisasi struktur, serta keselamatan operasi.",
    icon: "rescue",
  },
  {
    id: "w14-ma",
    week: 14,
    start: "2026-12-13",
    end: "2026-12-19",
    type: "Praktik",
    title: "Praktik Mechanical Advantage (MA)",
    description:
      "Praktik Basic Mechanical Advantage, sistem 3:1 dan 5:1, Anchor & Pulley System, koordinasi hauling dan lowering, serta keselamatan.",
    icon: "tools",
  },
  {
    id: "w15-sizeup",
    week: 15,
    start: "2026-12-22",
    end: "2026-12-22",
    type: "Post-Test",
    title: "Post Test Materi Scene Size Up",
    description:
      "Evaluasi identifikasi bahaya, penilaian situasi, prioritas penanganan, kebutuhan sumber daya, sistem komando, dan pengendalian risiko.",
    icon: "clipboard",
  },
  {
    id: "w15-rar",
    week: 15,
    start: "2026-12-24",
    end: "2026-12-24",
    type: "Post-Test",
    title: "Post Test Materi RAR",
    description:
      "Evaluasi pengamanan lokasi kecelakaan, stabilisasi kendaraan, akses dan ekstrikasi korban, serta koordinasi penanganan medis dan evakuasi.",
    icon: "rescue",
  },
  {
    id: "w15-scba",
    week: 15,
    start: "2026-12-20",
    end: "2026-12-26",
    type: "Praktik",
    title: "Praktik SCBA",
    description:
      "Praktik identifikasi komponen SCBA, inspeksi, pemeriksaan facepiece, air management, prosedur darurat, serta pengembalian peralatan.",
    icon: "shield",
  },
  ...FUTURE_WEEKLY_SCHEDULE,
];

// ======================================================
// HELPERS
// ======================================================

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

function normalizeType(value) {
  return normalize(value).replace(/[^a-z0-9]/g, "");
}

function isParticipantRole(role) {
  return ["participant", "peserta"].includes(normalize(role));
}

function initials(value) {
  return (
    String(value || "Peserta")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join("")
      .toUpperCase() || "P"
  );
}

function parseDate(value) {
  const match = String(value ?? "")
    .slice(0, 10)
    .match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!match) return null;

  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const date = new Date(Date.UTC(y, m - 1, d));

  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }

  return date;
}

function addDays(value, count) {
  const date = parseDate(value);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

function formatDate(value) {
  const date = parseDate(value);
  if (!date) return "—";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatShort(value) {
  const date = parseDate(value);
  if (!date) return "—";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function todayWITA() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type) =>
    parts.find((item) => item.type === type)?.value || "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function getGlobalWeek(number) {
  if (
    !Number.isInteger(number) ||
    number < 1 ||
    number > TOTAL_WEEKS
  ) {
    return null;
  }

  if (number === 1) {
    return {
      number,
      start: "2026-09-12",
      end: "2026-09-18",
    };
  }

  const start = addDays("2026-09-20", (number - 2) * 7);
  return { number, start, end: addDays(start, 6) };
}

const POST_TEST_WEEKLY_SCHEDULE = Array.from({length: TOTAL_WEEKS}, (_, i) => getGlobalWeek(i + 1)).flatMap(w => Array.from({length: 7}, (_, i) => addDays(w.start, i)).filter(date => [2,4].includes(parseDate(date).getUTCDay())).map(date => ORIGINAL_WEEKLY_SCHEDULE.find(e => e.type === "Post-Test" && e.start === date) || {id: `posttest-${date}`, week: w.number, start: date, end: date, type: "Post-Test", title: `Post-Test ${formatDate(date)}`, description: "Jadwal Post-Test. Materi dan link mengikuti arahan Mentor.", icon: "clipboard"}));

const WEEKLY_SCHEDULE = [
  ...POST_TEST_WEEKLY_SCHEDULE,
  ...ORIGINAL_WEEKLY_SCHEDULE.filter((item) => item.type === "Praktik" && item.week >= 16),
];

function globalWeekOf(value) {
  const date = String(value ?? "").slice(0, 10);
  if (!parseDate(date)) return null;

  for (let i = 1; i <= TOTAL_WEEKS; i++) {
    const week = getGlobalWeek(i);
    if (date >= week.start && date <= week.end) return i;
  }

  return null;
}

function getCurrentGlobalWeek() {
  const today = todayWITA();
  const matched = globalWeekOf(today);

  if (matched !== null) return matched;
  if (today < "2026-09-12") return 1;
  if (today > "2027-03-06") return TOTAL_WEEKS;

  return 1;
}

// Rumus minggu program peserta dipertahankan.
function weekOf(value, startValue) {
  const date = parseDate(value);
  const start = parseDate(startValue);
  if (!date || !start) return null;

  const days = Math.round(
    (date.getTime() - start.getTime()) / 86400000
  );

  if (days < 0) return null;

  const week = Math.floor(days / 7) + 1;
  return week >= 1 && week <= TOTAL_WEEKS ? week : null;
}

function weekLabel(value) {
  return `Week ${String(value).padStart(2, "0")}`;
}

function clamp(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

function scoreText(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const number = Number(value);
  if (!Number.isFinite(number)) return "—";

  return number.toLocaleString("id-ID", {
    maximumFractionDigits: 2,
  });
}

function amountText(value) {
  return Number(value || 0).toLocaleString("id-ID", {
    maximumFractionDigits: 3,
  });
}

function averageScores(records) {
  const values = records
    .map((record) => record.score)
    .filter(
      (value) =>
        value !== null &&
        value !== undefined &&
        value !== ""
    )
    .map(Number)
    .filter(Number.isFinite);

  if (!values.length) return null;

  return (
    values.reduce((sum, value) => sum + value, 0) /
    values.length
  );
}

const POSTTEST_REVIEW_RE = /\[\[OJT_POSTTEST_REVIEW_V1:([\s\S]*?)\]\]/g;
const PRACTICE_REVIEW_RE = /\[\[OJT_PRACTICE_REVIEW_V1:([\s\S]*?)\]\]/g;
const SAMAPTA_REVIEW_RE = /\[\[OJT_SAMAPTA_REVIEW_V1:([\s\S]*?)\]\]/g;
const SAMAPTA_COMPONENTS = ["Lari 12 Menit", "Pull-Up", "Push-Up", "Sit-Up", "Shuttle Run"];

function readReviewMeta(notes, regex) {
  let meta = null;
  for (const match of String(notes || "").matchAll(new RegExp(regex.source, "g"))) {
    try { meta = JSON.parse(decodeURIComponent(match[1])); } catch { /* ignore invalid legacy metadata */ }
  }
  return meta;
}

function isOfficialPostTest(record) {
  return readReviewMeta(record?.notes, POSTTEST_REVIEW_RE)?.status !== "pending";
}

function isOfficialPractice(record) {
  const meta = readReviewMeta(record?.notes, PRACTICE_REVIEW_RE);
  if (meta?.status === "pending") return false;
  return meta?.status === "verified" || (record?.score !== null && record?.score !== undefined);
}

function isOfficialSamaptaSession(records) {
  if (!records?.length) return false;
  const names = new Set(records.map((row) => String(row.test_type || "").toLowerCase().replace(/[^a-z0-9]/g, "")));
  const complete = records.length === SAMAPTA_COMPONENTS.length && SAMAPTA_COMPONENTS.every((name) => names.has(name.toLowerCase().replace(/[^a-z0-9]/g, "")));
  return complete && !records.some((row) => readReviewMeta(row.notes, SAMAPTA_REVIEW_RE)?.status === "pending");
}

function verifiedSamaptaRows(records) {
  const groups = new Map();
  for (const row of records || []) {
    const date = String(row.test_date || "").slice(0, 10);
    if (!date) continue;
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(row);
  }
  return [...groups.values()].filter(isOfficialSamaptaSession).flat();
}

function countOfficialSamaptaSessions(records) {
  const groups = new Map();
  for (const row of records || []) {
    const date = String(row.test_date || "").slice(0, 10);
    if (!date) continue;
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(row);
  }
  return [...groups.values()].filter(isOfficialSamaptaSession).length;
}

function samaptaSessionLabel(record, allRecords) {
  const session = (allRecords || []).filter((row) => String(row.test_date || "").slice(0, 10) === String(record.test_date || "").slice(0, 10));
  if (session.some((row) => readReviewMeta(row.notes, SAMAPTA_REVIEW_RE)?.status === "pending")) return "Pending";
  return isOfficialSamaptaSession(session) ? "Verified" : "Belum Lengkap";
}

function cleanReviewText(value) {
  return String(value || "")
    .replace(/\[\[OJT_FILE_V1:([\s\S]*?)\]\]/g, "")
    .replace(new RegExp(POSTTEST_REVIEW_RE.source, "g"), "")
    .replace(new RegExp(PRACTICE_REVIEW_RE.source, "g"), "")
    .replace(new RegExp(SAMAPTA_REVIEW_RE.source, "g"), "")
    .trim();
}

function emptyProgress() {
  return {
    achievement: 0,
    completedCategories: 0,
    categories: [],
    activityWeeks: 0,
    activityPercent: 0,
    simper: 0,
    simperCompleted: 0,
    simperIssued: false,
  };
}

function emptyWeeklyData() {
  return {
    types: [],
    achievements: [],
    postTests: [],
    practices: [],
    samapta: [],
  };
}

// ======================================================
// ACHIEVEMENT — RUMUS ASAL DIPERTAHANKAN
// ======================================================

function calculateAchievements(records, types, startDate) {
  const codes = new Map(
    types.map((type) => [
      normalizeType(type.name),
      normalizeType(type.code),
    ])
  );

  const verified = records.filter(
    (record) =>
      normalize(record.status) === "verified" &&
      weekOf(record.activity_date, startDate) !== null
  );

  const categories = TARGETS.map((target) => {
    const code = codes.get(normalizeType(target.name));

    const matching = code
      ? verified.filter(
          (record) => normalizeType(record.type_code) === code
        )
      : [];

    let amount = 0;

    if (target.name === "Fisik") {
      amount = matching.reduce((sum, record) => {
        const km = Number(record.distance_km);

        return (
          sum +
          (Number.isFinite(km) && km > 0 ? km : 0)
        );
      }, 0);
    } else {
      amount = matching.length;
    }

    return {
      ...target,
      amount,
      progress: clamp((amount / target.target) * 100),
      completed: amount >= target.target,
    };
  });

  const total = categories.reduce(
    (sum, category) => sum + category.progress,
    0
  );

  return {
    progress: Math.round(total / TARGETS.length),
    completed: categories.filter(
      (category) => category.completed
    ).length,
    categories,
  };
}

function parseSimperMetadata(notes) {
  const text = String(notes || "");
  const start = text.lastIndexOf(META_START);
  const end = text.lastIndexOf(META_END);

  if (start < 0 || end <= start) return null;

  try {
    const data = JSON.parse(
      text.slice(start + META_START.length, end)
    );

    return data &&
      typeof data === "object" &&
      !Array.isArray(data)
      ? data
      : null;
  } catch {
    return null;
  }
}

function calculateSimper(record) {
  if (!record) {
    return { progress: 0, completed: 0, issued: false };
  }

  const meta = parseSimperMetadata(record.notes);

  const steps = [
    record.theory_status === "passed",
    record.practice_status === "passed",
    meta?.orientation_status === "completed",
  ];

  const completed = steps.filter(Boolean).length;

  return {
    progress: Math.round((completed / 3) * 100),
    completed,
    issued: meta?.issuance_status === "issued",
  };
}

function buildProgress(program, data) {
  const achievement = calculateAchievements(
    data.achievements,
    data.types,
    program.start_date
  );

  const selectedSimper =
    data.simper.find(
      (record) => parseSimperMetadata(record.notes)
    ) ||
    data.simper[0] ||
    null;

  const simper = calculateSimper(selectedSimper);
  const weeks = new Set();

  function markWeek(date) {
    const week = weekOf(date, program.start_date);
    if (week !== null) weeks.add(week);
  }

  data.achievements.filter((record) => normalize(record.status) === "verified").forEach((record) =>
    markWeek(record.activity_date)
  );

  data.postTests.filter(isOfficialPostTest).forEach((record) =>
    markWeek(record.test_date)
  );

  data.practices.filter(isOfficialPractice).forEach((record) =>
    markWeek(record.practice_date)
  );

  verifiedSamaptaRows(data.samapta).forEach((record) =>
    markWeek(record.test_date)
  );

  return {
    achievement: achievement.progress,
    completedCategories: achievement.completed,
    categories: achievement.categories,
    activityWeeks: weeks.size,
    activityPercent: Math.round(
      (weeks.size / TOTAL_WEEKS) * 100
    ),
    simper: simper.progress,
    simperCompleted: simper.completed,
    simperIssued: simper.issued,
  };
}

function getStatusInfo(access) {
  return {
    pending: "Menunggu Persetujuan Mentor",
    rejected: "Pengajuan Ditolak",
    approved: "Program OJT Aktif",
    no_program: "Belum Ada Program",
    error: "Terjadi Kesalahan",
  }[access] || "Memuat...";
}

// ======================================================
// PEMULIHAN TAMPILAN
// ======================================================

function viewStorageKey(accountId) {
  return `${VIEW_KEY}:${accountId}`;
}

function readSavedView(accountId) {
  try {
    const raw = sessionStorage.getItem(
      viewStorageKey(accountId)
    );

    const value = raw ? JSON.parse(raw) : null;

    return value && typeof value === "object"
      ? value
      : {};
  } catch {
    return {};
  }
}

function validPage(value) {
  return Object.prototype.hasOwnProperty.call(
    PAGE_TITLES,
    value
  );
}

function validWeek(value) {
  const number = Number(value);

  return (
    Number.isInteger(number) &&
    number >= 1 &&
    number <= TOTAL_WEEKS
  );
}

// ======================================================
// ICON & UI
// ======================================================

function Icon({ name, size = 20 }) {
  const paths = {
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    graduation: <><path d="m2 9 10-5 10 5-10 5-10-5M6 11v6c4 3 8 3 12 0v-6M22 9v7"/></>,
    home: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v12h14V9M9 21v-8h6v8" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 3v4M17 3v4M3 10h18" />
      </>
    ),
    chart: (
      <path d="M3 21h18M6 17v-5M12 17V7M18 17V3" />
    ),
    trophy: (
      <>
        <path d="M7 3h10v7a5 5 0 0 1-10 0V3Z" />
        <path d="M7 5H4v3a4 4 0 0 0 4 4M17 5h3v3a4 4 0 0 1-4 4M12 15v5M8 21h8" />
      </>
    ),
    file: (
      <>
        <path d="M6 2h8l5 5v15H6z" />
        <path d="M14 2v5h5M9 12h7M9 16h7" />
      </>
    ),
    shield: (
      <>
        <path d="m12 2 9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M2 20v-2a7 7 0 0 1 14 0v2M17 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 4 6" />
      </>
    ),
    check: <path d="m4 12 5 5L20 6" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="M5 5l14 14M19 5 5 19" />,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    left: <path d="m15 18-6-6 6-6" />,
    right: <path d="m9 18 6-6-6-6" />,
    refresh: (
      <>
        <path d="M20 11a8 8 0 0 0-14-5L3 9M3 3v6h6M4 13a8 8 0 0 0 14 5l3-3" />
      </>
    ),
    logout: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
      </>
    ),
    compass: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m15 9-2 5-4 1 2-5 4-1Z" />
      </>
    ),
    run: (
      <>
        <circle cx="15" cy="4" r="2" />
        <path d="m7 21 4-6 2-4-4-2-3 3M11 15l6 2 3 4M13 11l4-2 3 1" />
      </>
    ),
    training: (
      <path d="M3 9v6M21 9v6M6 7v10M18 7v10M6 12h12" />
    ),
    message: (
      <path d="M4 4h16v12H9l-5 4V4Z" />
    ),
    warning: (
      <>
        <path d="m12 3 10 18H2L12 3Z" />
        <path d="M12 9v5M12 18h.01" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7h.01" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M5 5l1 1M18 18l1 1M2 12h2M20 12h2M5 19l1-1M18 6l1-1" />
      </>
    ),
    moon: (
      <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z" />
    ),
    water: (
      <path d="M2 8c3-3 5 3 8 0s5 3 8 0 4 0 4 0M2 15c3-3 5 3 8 0s5 3 8 0 4 0 4 0" />
    ),
    medical: (
      <>
        <path d="M4 7h16v14H4zM9 7V4h6v3M12 11v7M8.5 14.5h7" />
      </>
    ),
    tools: (
      <path d="M14 7a5 5 0 0 0-7 7L2 19l3 3 5-5a5 5 0 0 0 7-7M14 7l4-4 3 3-4 4" />
    ),
    rescue: (
      <path d="M3 20h18M5 20V9l6-5 6 5v11M13 11l-3 5h4l-2 4" />
    ),
    rope: (
      <path d="M5 6c2-4 7-4 9 0s-2 7-5 7-5 3-3 6 7 3 9 0M16 5c4-1 6 2 5 5s-4 4-6 3" />
    ),
    vest: (
      <path d="m8 3 4 3 4-3 4 4v14H4V7l4-4ZM8 3v18M16 3v18M4 13h16" />
    ),
    clipboard: (
      <>
        <rect x="5" y="5" width="14" height="16" rx="2" />
        <path d="M9 3h6v5H9zM9 13h6M9 17h5" />
      </>
    ),
    fire: (
      <path d="M12 22c-5 0-8-4-8-9 0-4 3-7 5-10 0 4 3 5 4 8 2-2 3-4 3-6 4 4 5 7 5 10 0 4-4 7-9 7Z" />
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.info}
    </svg>
  );
}

function ProgressBar({ value }) {
  const safe = clamp(value);

  return (
    <div
      className="dp-progress"
      role="progressbar"
      aria-label="Progres pencapaian"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safe}
    >
      <span style={{ width: `${safe}%` }} />
    </div>
  );
}

function WeekSelector({ week, onChange, weeksWithData }) {
  return (
    <div className="dp-week-nav">
      <button
        type="button"
        disabled={week <= 1}
        onClick={() => onChange(week - 1)}
        aria-label="Minggu sebelumnya"
      >
        <Icon name="left" size={17} />
      </button>

      <select
        value={week}
        onChange={(event) =>
          onChange(Number(event.target.value))
        }
        aria-label="Pilih minggu OJT"
      >
        {Array.from(
          { length: TOTAL_WEEKS },
          (_, i) => i + 1
        ).map((number) => (
          <option key={number} value={number}>
            {weekLabel(number)}
            {weeksWithData.has(number)
              ? " · Ada catatan"
              : ""}
          </option>
        ))}
      </select>

      <button
        type="button"
        disabled={week >= TOTAL_WEEKS}
        onClick={() => onChange(week + 1)}
        aria-label="Minggu berikutnya"
      >
        <Icon name="right" size={17} />
      </button>
    </div>
  );
}

function EmptyState({ children }) {
  return <div className="dp-empty">{children}</div>;
}

function Table({ columns, children }) {
  return (
    <div className="dp-table-wrap">
      <table className="dp-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="dp-stat">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}


// ======================================================
// AKSES POST-TEST BERJADWAL (WITA)
// Link dan password tidak disimpan di kode browser.
// Keduanya diberikan oleh Edge Function posttest-access
// hanya pada tanggal ujian dan kepada Peserta aktif.
// ======================================================
function PostTestAccess({ activity, programId, canAccess, simulation = false }) {
  const [dateNow, setDateNow] = useState(todayWITA());
  const [credentials, setCredentials] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const refreshDate = () => setDateNow(todayWITA());
    refreshDate();
    const timer = window.setInterval(refreshDate, 30000);
    window.addEventListener("focus", refreshDate);
    document.addEventListener("visibilitychange", refreshDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshDate);
      document.removeEventListener("visibilitychange", refreshDate);
    };
  }, []);

  // Sembunyikan kredensial jika halaman melewati tengah malam WITA
  // atau pengguna memilih jadwal berbeda.
  useEffect(() => {
    setCredentials(null);
    setMessage("");
  }, [dateNow, activity.start, programId]);

  if (normalizeType(activity.type) !== "posttest") return null;

  const date = activity.start;
  const known = activity.start === activity.end;
  const testMode = simulation && dateNow === "2026-12-06" && ["2026-12-08", "2026-12-10"].includes(date);
  const allowedToday = () => todayWITA() === date || (simulation && todayWITA() === "2026-12-06" && ["2026-12-08", "2026-12-10"].includes(date));

  if (!known) {
    return (
      <p className="dp-posttest-note">
        Jadwal Post-Test tidak valid.
      </p>
    );
  }

  if (dateNow !== date && !testMode) {
    return (
      <p className="dp-posttest-note" role="status">
        {dateNow < date
          ? `Link dan password tersedia pada ${formatDate(date)}, pukul 00.00–23.59 WITA.`
          : "Masa akses link dan password Post-Test telah berakhir."}
      </p>
    );
  }

  if (!canAccess || !programId) {
    return (
      <p className="dp-posttest-note">
        Hanya Peserta OJT aktif yang dapat membuka link dan password.
        Admin Preview tidak membuka akses ujian.
      </p>
    );
  }

  async function showLink() {
    if (busy || !allowedToday() || !canAccess || !programId) return;
    setBusy(true);
    setMessage("");
    setCredentials(null);
    try {
      const { data, error } = await supabase.functions.invoke(
        "posttest-access",
        { body: { date, programId } }
      );
      if (error) {
        let detail = error.message || "Fungsi Post-Test tidak dapat dihubungi.";
        try {
          const responseData = await error.context?.json?.();
          if (responseData?.message) detail = responseData.message;
        } catch {}
        throw new Error(detail);
      }
      if (!allowedToday()) return;
      if (!data?.available) {
        throw new Error(
          data?.message || "Link belum tersedia pada tanggal ini."
        );
      }
      if (!/^https:\/\//.test(data.url || "") || !data.password) {
        throw new Error("Data link atau password Post-Test belum lengkap.");
      }
      setCredentials({
        url: data.url,
        password: String(data.password)
      });
    } catch (err) {
      setMessage(err?.message || "Tidak dapat membuka link Post-Test.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dp-posttest-box dp-no-print">
      <strong>{testMode ? "MODE UJI SIMULASI — jangan kirim jawaban" : "Post-Test tersedia hari ini (WITA)"}</strong>
      <p className="dp-posttest-note">
        Klik tombol berikut untuk memperoleh link dan password.
      </p>
      {!credentials ? (
        <button
          type="button"
          className="dp-button"
          onClick={showLink}
          disabled={busy}
        >
          {busy ? "Memeriksa jadwal..." : "Tampilkan Link & Password"}
        </button>
      ) : (
        <div className="dp-posttest-credentials">
          <a
            className="dp-button"
            href={credentials.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {testMode ? "Buka Google Forms (uji saja)" : "Kerjakan Post-Test"}
          </a>
          <div className="dp-posttest-pass">
            <span>Password ujian:</span>
            <code>{credentials.password}</code>
          </div>
        </div>
      )}
      {message && <p className="dp-posttest-error" role="alert">{message}</p>}
    </div>
  );
}

function DashboardPostTestAgenda({programId, canAccess, simulation = false}) {
  const [dateNow,setDateNow]=useState(todayWITA);
  useEffect(()=>{
    const refresh=()=>setDateNow(todayWITA());
    const timer=window.setInterval(refresh,30000);
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  const agenda=WEEKLY_SCHEDULE.filter(e=>e.type==="Post-Test" && e.start>=dateNow).slice(0,2);
  return agenda.length ? agenda.map(e=>(
    <div key={e.id} className="dp-posttest-box" style={{marginTop:10,padding:12}}>
      <div style={{display:"flex",alignItems:"center",gap:10}}>
        <Icon name="calendar" size={23}/>
        <div><strong>{e.title}</strong><div className="dp-muted">{formatDate(e.start)}</div></div>
      </div>
      {(e.start===dateNow || (simulation && dateNow === "2026-12-06" && ["2026-12-08", "2026-12-10"].includes(e.start))) ? <PostTestAccess activity={e} programId={programId} canAccess={canAccess} simulation={simulation}/> : <button type="button" className="dp-button secondary full" disabled>Belum tersedia · {formatDate(e.start)}</button>}
    </div>
  )) : <EmptyState>Belum ada agenda mendatang.</EmptyState>;
}

function ActivityItem({ activity, programId, canAccessPostTest, simulation = false }) {
  return (
    <div className="dp-activity">
      <span className="dp-activity-icon">
        <Icon name={activity.icon} size={23} />
      </span>

      <div>
        <strong>{activity.title}</strong>

        <small>
          {activity.start === activity.end
            ? formatDate(activity.start)
            : `${formatShort(activity.start)} – ${formatDate(
                activity.end
              )}`}
          {" · "}
          {activity.type}
        </small>

        <details className="dp-schedule-detail">
          <summary>Materi</summary>
          <p>{activity.description}</p>
        </details>
        {/* Tombol/link ujian harus terlihat tanpa membuka detail materi. */}
        <PostTestAccess
          activity={activity}
          programId={programId}
          canAccess={canAccessPostTest}
          simulation={simulation}
        />
      </div>
    </div>
  );
}

function MonthCalendar({onWeek}) { const [month,setMonth]=useState(()=>todayWITA().slice(0,7)); const first=parseDate(month+"-01"); const offset=first.getUTCDay(); const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate(); const shift=n=>setMonth(new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+n,1)).toISOString().slice(0,7)); return <div className="new-calendar"><div className="dp-section-head"><button className="dp-button secondary" onClick={()=>shift(-1)}>‹</button><h2>{first.toLocaleDateString("id-ID",{month:"long",year:"numeric",timeZone:"UTC"})}</h2><button className="dp-button secondary" onClick={()=>shift(1)}>›</button></div><div className="new-cal-grid">{["Min","Sen","Sel","Rab","Kam","Jum","Sab"].map(d=><strong key={d}>{d}</strong>)}{Array.from({length:offset},(_,i)=><span key={`blank${i}`}/>)}{Array.from({length:count},(_,i)=>{const date=month+"-"+String(i+1).padStart(2,"0");const events=WEEKLY_SCHEDULE.filter(e=>e.start<=date&&e.end>=date);const week=globalWeekOf(date);return <button key={date} disabled={!week} className={date===todayWITA()?"today":""} onClick={()=>onWeek(week)}><strong>{i+1}</strong>{events.map(e=><small key={e.id} className={e.type==="Post-Test"?"exam":"practice"}>{e.type}</small>)}</button>})}</div></div> }

function CategoryCards({ categories }) {
  return (
    <div className="dp-category-grid">
      {categories.map((item) => (
        <div className="dp-category" key={item.name}>
          <div className="dp-category-title">
            <Icon name={item.icon} size={21} />
            <strong>{item.name}</strong>
          </div>

          <h3>{Math.round(item.progress)}%</h3>

          <ProgressBar value={item.progress} />

          <small>
            {amountText(item.amount)} / {item.target}
            {item.name === "Fisik"
              ? " km"
              : " kegiatan"}
          </small>
        </div>
      ))}
    </div>
  );
}

// ======================================================
// RIWAYAT ACHIEVEMENT — REVISI DOKUMENTASI
//
// Komponen ini digunakan pada:
// 1. Achievement OJT > Lihat Riwayat
// 2. Monitoring Mingguan > Lihat Detail Data
// 3. Rapor & Evaluasi > Evaluasi Mingguan
//
// Semua tabel menggunakan perbaikan yang sama.
// ======================================================

function AchievementHistory({ records, types }) {
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");

  const [openingId, setOpeningId] = useState(null);
  const [fileError, setFileError] = useState("");

  const typeName = (record) =>
    types.find(
      (type) =>
        normalizeType(type.code) ===
        normalizeType(record.type_code)
    )?.name ||
    record.type_code ||
    "—";

  // ====================================================
  // BUKA BUKTI DOKUMENTASI
  //
  // Tautan Supabase Storage ditandatangani sementara.
  // Tidak menggunakan public URL untuk bucket privat.
  // ====================================================

  async function openAchievementEvidence(item, file) {
    if (!file?.path || openingId !== null) return;

    setOpeningId(item.id);
    setFileError("");

    // Buka tab pada interaksi klik untuk mengurangi
    // risiko pemblokiran popup pada browser mobile.
    const tab = window.open("about:blank", "_blank");

    try {
      const {
        data,
        error: signedError,
      } = await supabase.storage
        .from(ACHIEVEMENT_BUCKET)
        .createSignedUrl(file.path, 600);

      if (signedError) {
        throw signedError;
      }

      const url = data?.signedUrl;

      if (
        !url ||
        !/^https?:\/\//i.test(url)
      ) {
        throw new Error(
          "Tautan dokumentasi tidak tersedia atau tidak valid."
        );
      }

      if (!tab || tab.closed) {
        throw new Error(
          "Browser memblokir tab dokumentasi. " +
          "Izinkan popup untuk membuka bukti."
        );
      }

      tab.location.replace(url);
    } catch (err) {
      if (tab && !tab.closed) {
        tab.close();
      }

      setFileError(
        `Dokumentasi gagal dibuka: ${
          err?.message || "File tidak tersedia."
        }`
      );
    } finally {
      setOpeningId(null);
    }
  }

  const visible = records
    .filter(
      (record) =>
        (category === "all" ||
          normalizeType(record.type_code) ===
            normalizeType(category)) &&
        (status === "all" ||
          normalize(record.status) === status)
    )
    .slice()
    .sort((a, b) =>
      String(b.activity_date || "").localeCompare(
        String(a.activity_date || "")
      )
    );

  return (
    <div className="dp-history">
      <div className="dp-filter-row dp-no-print">
        <select
          value={category}
          onChange={(event) =>
            setCategory(event.target.value)
          }
          aria-label="Filter kategori"
        >
          <option value="all">
            Semua kategori
          </option>

          {types.map((type) => (
            <option
              key={type.code}
              value={type.code}
            >
              {type.name}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(event) =>
            setStatus(event.target.value)
          }
          aria-label="Filter status"
        >
          <option value="all">
            Semua status
          </option>
          <option value="verified">
            Verified
          </option>
          <option value="pending">
            Pending
          </option>
        </select>
      </div>

      {fileError && (
        <div
          className="dp-alert error dp-no-print"
          role="alert"
        >
          {fileError}
        </div>
      )}

      <Table
        columns={[
          "Tanggal",
          "Kategori",
          "Kegiatan",
          "Realisasi",
          "Status",
        ]}
      >
        {visible.length ? (
          visible.map((item) => {
            const name = typeName(item);

            const fisik =
              normalizeType(name) === "fisik" ||
              normalizeType(item.type_code) === "fisik";

            // ==================================================
            // PERBAIKAN UTAMA:
            // Jangan gunakan item.description secara langsung.
            // ==================================================

            const achievementDetail =
              parseAchievementDescription(
                item.description
              );

            const cleanDescription =
              achievementDetail.description;

            const evidenceFile =
              achievementDetail.file;

            return (
              <tr key={item.id}>
                <td className="dp-nowrap">
                  {formatDate(item.activity_date)}
                </td>

                <td>{name}</td>

                <td className="dp-description">
                  <div className="dp-achievement-description">
                    {cleanDescription || "—"}
                  </div>

                  {evidenceFile && (
                    <div className="dp-evidence">
                      <div className="dp-evidence-name">
                        <span aria-hidden="true">📎</span>
                        <span>
                          {evidenceFile.name}
                        </span>
                      </div>

                      <button
                        type="button"
                        className="dp-evidence-button dp-no-print"
                        disabled={openingId !== null}
                        onClick={() =>
                          openAchievementEvidence(
                            item,
                            evidenceFile
                          )
                        }
                        title={`Buka ${evidenceFile.name}`}
                      >
                        {openingId === item.id
                          ? "Membuka..."
                          : "Lihat Bukti"}
                      </button>
                    </div>
                  )}
                </td>

                <td className="dp-nowrap">
                  {fisik
                    ? item.distance_km == null ||
                      item.distance_km === ""
                      ? "—"
                      : `${amountText(
                          item.distance_km
                        )} km`
                    : "1 kegiatan"}
                </td>

                <td>
                  <span
                    className={`dp-badge ${
                      normalize(item.status) ===
                      "verified"
                        ? "verified"
                        : "pending"
                    }`}
                  >
                    {normalize(item.status) ===
                    "verified"
                      ? "Verified"
                      : normalize(item.status) ===
                        "pending"
                      ? "Pending"
                      : item.status || "—"}
                  </span>
                </td>
              </tr>
            );
          })
        ) : (
          <tr>
            <td colSpan={5}>
              Belum ada data sesuai filter.
            </td>
          </tr>
        )}
      </Table>
    </div>
  );
}

function ScoreTable({ records, practice = false }) {
  const sorted = records.slice().sort((a, b) =>
    String(
      practice ? b.practice_date : b.test_date
    ).localeCompare(
      String(
        practice ? a.practice_date : a.test_date
      )
    )
  );

  return (
    <Table
      columns={["Tanggal", "Kegiatan", "Nilai", "Status"]}
    >
      {sorted.length ? (
        sorted.map((item) => (
          <tr key={item.id}>
            <td className="dp-nowrap">
              {formatDate(
                practice
                  ? item.practice_date
                  : item.test_date
              )}
            </td>

            <td className="dp-description">
              {practice
                ? item.practice_name || "Praktik OJT"
                : cleanReviewText(item.notes) || "Post-Test"}
            </td>

            <td>
              <strong>
                {scoreText(item.score)}
              </strong>
            </td>
            <td>
              {practice
                ? (isOfficialPractice(item) ? "Verified" : "Pending")
                : (isOfficialPostTest(item) ? "Verified" : "Pending")}
            </td>
          </tr>
        ))
      ) : (
        <tr>
          <td colSpan={4}>
            Belum ada nilai.
          </td>
        </tr>
      )}
    </Table>
  );
}

// ======================================================
// DASHBOARD
// ======================================================


const CREDENTIAL_TYPES = {
  lisensi: ["SIMPER", "KIMPER", "Permit Gudang Handak"],
  kompetensi: ["KMPD", "KMKOP Driver Sarana / LV", "KMKOP Izin Bekerja di Ketinggian", "KMKOP Izin Bekerja di Dekat Air", "KMKOP KPP Pertama", "KMKOP Dasar K3 Listrik", "KMKOP Land Clearing", "KMKOP Tenaga Teknis CPP / Tunnel", "KMKOP Izin Bekerja Pada Ruang Terbatas", "KMKOP Izin Pengangkatan dan Pengangkutan Material", "KMKOP Izin Bekerja di Dekat Panas"]
};
const credentialAliases = {"KMKOP Ketinggian": "KMKOP Izin Bekerja di Ketinggian", "KMKOP Dekat Air": "KMKOP Izin Bekerja di Dekat Air", "KPP (Peledakan)": "KMKOP KPP Pertama", "KMKOP Dasar Listrik": "KMKOP Dasar K3 Listrik", "Land Clearing": "KMKOP Land Clearing", "Tunnel": "KMKOP Tenaga Teknis CPP / Tunnel", "KMKOP Ruang Terbatas": "KMKOP Izin Bekerja Pada Ruang Terbatas", "IKPM": "KMKOP Izin Pengangkatan dan Pengangkutan Material", "KMKOP Panas": "KMKOP Izin Bekerja di Dekat Panas", "KMKOP Izin Pengangkatan & Pengangkutan Material": "KMKOP Izin Pengangkatan dan Pengangkutan Material"};
const credentialDisplay = value => Object.prototype.hasOwnProperty.call(credentialAliases,value) ? credentialAliases[value] : value;
const CREDENTIAL_BUCKET = "participant-credentials";
const CREDENTIAL_SITES = ["BMO 1", "BMO 2", "BMO 3", "GMO NORTH", "HO", "LMO", "PMO", "SMO", "SRN", "TSP"];
function CredentialForm({kind, program, profile, account, onBack, onDone}) {
  const [type,setType]=useState(""); const [sid,setSid]=useState("");
  const [date,setDate]=useState(""); const [file,setFile]=useState(null);
  const [busy,setBusy]=useState(false); const lock=useRef(false); const [error,setError]=useState("");
  const uploaded=useRef(null);
  const [site,setSite]=useState(()=>{ const initial=(String(program.site||"").trim()||String(profile.site||"").trim()).toUpperCase(); return CREDENTIAL_SITES.includes(initial)?initial:""; });
  async function save(e) {
    e.preventDefault(); if(lock.current) return; lock.current=true; setBusy(true); setError("");
    try {
      if (!CREDENTIAL_TYPES[kind].includes(type)||!sid.trim()||!CREDENTIAL_SITES.includes(site)||!profile.full_name||!parseDate(date)) throw new Error("Lengkapi SID, Site, jenis dan Expired Date yang valid.");
      const {data:auth,error:authError}=await supabase.auth.getUser();
      if(authError||auth?.user?.id!==account.id||program.participant_id!==account.id) throw new Error("Sesi akun tidak valid.");
      let path=null;
      if(file){
        const ext={"image/jpeg":"jpg","image/png":"png","application/pdf":"pdf"}[file.type];
        if(!ext||file.size>5242880||!file.size) throw new Error("Gunakan JPG, PNG atau PDF maksimal 5 MB.");
        if(uploaded.current?.file===file) path=uploaded.current.path;
        else { path=`${account.id}/${program.id}/${crypto.randomUUID()}.${ext}`;
          const {error:uploadError}=await supabase.storage.from(CREDENTIAL_BUCKET).upload(path,file,{upsert:false,contentType:file.type});
          if(uploadError) throw uploadError; uploaded.current={file,path}; }
      }
      const table=kind==="lisensi"?"participant_licenses":"participant_competencies";
      const column=kind==="lisensi"?"license_type":"competency_type";
      const {error:insertError}=await supabase.from(table).insert({program_id:program.id,participant_id:account.id,full_name:profile.full_name,sid:sid.trim(),site,[column]:type,expired_date:date,document_path:path});
      if(insertError) throw insertError;
      onDone();
    } catch(err){setError(err?.message||"Pengajuan gagal disimpan.");} finally{lock.current=false;setBusy(false);}
  }
  return <section className="dp-panel"><h2>Input {kind==="lisensi"?"Lisensi":"Kompetensi"}</h2><form className="dp-self-form achievement-redesign dp-no-print" onSubmit={save}><p>Pengajuan baru menunggu verifikasi Admin atau Mentor.</p><fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:"grid",gap:14,minWidth:0}}>
    <label>Nama Peserta<input readOnly value={profile.full_name||""}/></label>
    <label>SID<input required value={sid} onChange={e=>setSid(e.target.value)} placeholder="Masukkan SID"/></label>
    <label>Site<select required value={site} onChange={e=>setSite(e.target.value)}><option value="">Pilih Site</option>{CREDENTIAL_SITES.map(s=><option key={s} value={s}>{s}</option>)}</select><small>Default mengikuti Site peserta; pilih Site sesuai dokumen asli.</small></label>
    <label>Jenis {kind==="lisensi"?"Lisensi":"Kompetensi"}<select required value={type} onChange={e=>setType(e.target.value)}><option value="">Pilih jenis</option>{CREDENTIAL_TYPES[kind].map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Expired Date<input required type="date" value={date} onChange={e=>setDate(e.target.value)}/><small>Isi tanggal kedaluwarsa sesuai dokumen asli.</small></label>
    <label>Dokumentasi (opsional, maksimal 5 MB)<input type="file" accept="image/jpeg,image/png,application/pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/><small>Unggah foto atau PDF {kind==="lisensi"?"lisensi asli (SIMPER, KIMPER atau Permit Gudang Handak)":"sertifikat kompetensi asli"} sebagai bukti verifikasi.</small></label>
    <div className="achievement-actions"><button type="button" className="dp-button secondary" onClick={onBack}>Kembali</button><button className="dp-button" type="submit">{busy?"Menyimpan...":"Simpan Pengajuan"}</button></div></fieldset>{error&&<div className="dp-alert error" role="alert">{error}</div>}</form></section>;
}
function CredentialOverview({program,canInput,onInput,notice,refreshVersion,initialTab}) {
  const [rows,setRows]=useState([]); const [tab,setTab]=useState(initialTab||"lisensi"); const [loading,setLoading]=useState(true); const [error,setError]=useState(""); 
  useEffect(()=>{let alive=true; setLoading(true);setError("");setRows([]); async function load(){try{
    const results=await Promise.all(["participant_licenses","participant_competencies"].map(table=>supabase.from(table).select("*").eq("program_id",program.id).eq("participant_id",program.participant_id).order("created_at",{ascending:false})));
    for(const r of results) if(r.error) throw r.error;
    if(alive)setRows(results.flatMap((r,i)=>(r.data||[]).map(x=>({...x,kind:i?"kompetensi":"lisensi",type:credentialDisplay(x.license_type||x.competency_type)}))));
  }catch(e){if(alive)setError(e?.message||"Data gagal dimuat.");}finally{if(alive)setLoading(false);}} load();return()=>{alive=false;};},[program.id,program.participant_id,refreshVersion]);
  const days=r=>Math.round((parseDate(r.expired_date)-parseDate(todayWITA()))/86400000);
  const validity=r=>days(r)<0?"Expired":days(r)<=30?"Segera expired":"Aktif";
  const status=r=>({pending:"Pending — Belum Terverifikasi",approved:"Terverifikasi",rejected:"Ditolak"}[r.verification_status]||"Tidak diketahui");
  const visible=rows.filter(r=>tab==="kartu"||tab==="masa"||r.kind===tab);
  async function openDoc(path){const w=window.open("about:blank","_blank");try{if(!w)throw new Error("Izinkan popup browser.");w.opener=null;const {data,error:e}=await supabase.storage.from(CREDENTIAL_BUCKET).createSignedUrl(path,300);if(e||!data?.signedUrl)throw e||new Error("Dokumen tidak tersedia.");w.location.replace(data.signedUrl);}catch(e){w?.close();setError(e?.message||"Dokumen gagal dibuka.");}}
  const metrics=[["Total Lisensi",rows.filter(r=>r.kind==="lisensi").length,"file"],["Total Kompetensi",rows.filter(r=>r.kind==="kompetensi").length,"trophy"],["Terverifikasi",rows.filter(r=>r.verification_status==="approved").length,"shield"],["Mendekati Expired",rows.filter(r=>r.verification_status==="approved"&&validity(r)==="Segera expired").length,"calendar"]];
  return <div className="credential-overview">
  {notice&&<div className="dp-alert" role="status">{notice}</div>}
  <div className="credential-metrics">{metrics.map(([label,value,icon],i)=><article key={label} className={i===3?"credential-warning":""}><Icon name={icon} size={26}/><div><small>{label}</small><strong>{loading||error?"—":value}</strong></div></article>)}</div>
  <nav className="credential-tabs" aria-label="Menu lisensi dan kompetensi">{[["lisensi","Lisensi","file"],["kompetensi","Kompetensi","trophy"],["kartu","Kartu Digital","shield"],["masa","Masa Berlaku & Expired","calendar"]].map(([id,label,icon])=><button key={id} type="button" className={`dp-button ${tab===id?"":"secondary"}`} onClick={()=>setTab(id)} aria-pressed={tab===id}><Icon name={icon} size={18}/>{label}</button>)}</nav>
  <section className="dp-panel credential-panel"><div className="dp-section-head"><div><h2>{({lisensi:"Lisensi",kompetensi:"Kompetensi",kartu:"Kartu Digital",masa:"Masa Berlaku & Expired"})[tab]}</h2><p className="credential-subtitle">{({lisensi:"Kelola pengajuan lisensi kerja.",kompetensi:"Kelola pengajuan sertifikat kompetensi.",kartu:"Pantau kartu dan status verifikasi pengajuan.",masa:"Pantau tanggal kedaluwarsa dokumen terverifikasi."})[tab]}</p></div>{canInput&&CREDENTIAL_TYPES[tab]&&<button className="dp-button" onClick={()=>onInput(tab)}>+ Input {tab==="lisensi"?"Lisensi":"Kompetensi"}</button>}</div>
  {loading?<EmptyState>Memuat data...</EmptyState>:error?<div className="dp-alert error" role="alert">{error}</div>:<>
  {CREDENTIAL_TYPES[tab]&&<div className="new-license-grid credential-types">{CREDENTIAL_TYPES[tab].map(t=><article key={t}><span className="credential-type-icon"><Icon name={tab==="lisensi"?"file":"trophy"} size={25}/></span><div><h3>{t}</h3><small>{rows.filter(r=>r.kind===tab&&r.type===t).length} pengajuan</small></div></article>)}</div>}
  {tab==="masa"&&<div className="dp-category-grid">{["Aktif","Segera expired","Expired"].map(v=><Stat key={v} label={v} value={rows.filter(r=>r.verification_status==="approved"&&validity(r)===v).length}/>)}</div>}
  {!visible.length?<EmptyState>Belum ada pengajuan.</EmptyState>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,280px),1fr))",gap:14,marginTop:16}}>{visible.map(r=><article key={`${r.kind}-${r.id}`} style={{background:"#10352f",color:"#fff",border:"1px solid #bca45a",borderRadius:16,padding:18,overflowWrap:"anywhere"}}><small style={{color:"#f4cc57"}}>OJT MineTrack v2.0 · ERG PT Berau Coal</small><h3 style={{color:"#f4cc57"}}>{r.type}</h3><strong>{status(r)}</strong><p>{r.full_name}<br/>SID: {r.sid}<br/>Site: {r.site}</p><p>Expired: {formatDate(r.expired_date)}<br/>Masa berlaku: {r.verification_status==="approved"?validity(r):"Belum disahkan"}</p>{r.rejection_reason&&<p>Alasan: {r.rejection_reason}</p>}{r.document_path&&<button className="dp-button" onClick={()=>openDoc(r.document_path)}>Lihat Dokumentasi</button>}<small style={{display:"block",marginTop:12}}>Kartu monitoring internal, bukan pengganti izin kerja resmi.</small></article>)}</div>}</>}
  </section></div>;
}

export default function DashboardPeserta() {
  const router = useRouter();

  const [theme, setTheme] = useState("light");

  const [account, setAccount] = useState(null);
  const [profile, setProfile] = useState(null);
  const [program, setProgram] = useState(null);
  const [registration, setRegistration] = useState(null);
  const [participants, setParticipants] = useState([]);

  const [
    selectedParticipantId,
    setSelectedParticipantId,
  ] = useState("");

  const [access, setAccess] = useState("loading");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [openingInput, setOpeningInput] = useState("");
  const [credentialNotice,setCredentialNotice]=useState("");
  const [credentialRefresh,setCredentialRefresh]=useState(0);
  const [credentialReminder,setCredentialReminder]=useState("Memuat masa berlaku…");
  useEffect(()=>{let alive=true;setCredentialReminder("Memuat masa berlaku…");if(!program?.id||!program?.participant_id)return;Promise.all(["participant_licenses","participant_competencies"].map(t=>supabase.from(t).select("expired_date").eq("program_id",program.id).eq("participant_id",program.participant_id).eq("verification_status","approved").lte("expired_date",addDays(todayWITA(),30)))).then(results=>{if(!alive)return;if(results.some(r=>r.error)){setCredentialReminder("Masa berlaku tidak dapat dimuat");return;}const rows=results.flatMap(r=>r.data||[]);const expired=rows.filter(r=>r.expired_date<todayWITA()).length;setCredentialReminder(rows.length?`${rows.length-expired} mendekati expired · ${expired} expired`:"Tidak ada dokumen mendekati expired");}).catch(()=>{if(alive)setCredentialReminder("Masa berlaku tidak dapat dimuat")});return()=>{alive=false};},[program?.id,program?.participant_id,credentialRefresh]);
  const [credentialTab,setCredentialTab]=useState("lisensi");
  const [inputError, setInputError] = useState("");
  const [postTestOnly, setPostTestOnly] = useState(false);

  // Pengajuan manual Post-Test hanya sebagai fallback atas arahan Mentor.
  // Post-Test Google Forms tetap sinkron melalui sistem yang sudah ada.
  const [manualTestDate, setManualTestDate] = useState(todayWITA());
  const [manualTestMaterial, setManualTestMaterial] = useState("");
  const [manualTestScore, setManualTestScore] = useState("");
  const [manualTestNotes, setManualTestNotes] = useState("");
  const [manualTestAuthorized, setManualTestAuthorized] = useState(false);
  // Dokumentasi wajib hanya untuk pengajuan Post-Test manual Peserta.
  const [manualTestFile, setManualTestFile] = useState(null);
  const manualTestFileInputRef = useRef(null);
  const [manualTestSaving, setManualTestSaving] = useState(false);
  const [manualTestError, setManualTestError] = useState("");
  const [manualTestMessage, setManualTestMessage] = useState("");

  // Form pengisian Achievement secara mandiri.
  const [ownCategory, setOwnCategory] = useState("");
  const [ownDate, setOwnDate] = useState(todayWITA());
  const [ownDescription, setOwnDescription] = useState("");
  const [ownDistance, setOwnDistance] = useState("");
  const [ownMeters, setOwnMeters] = useState("0");
  const [ownFile, setOwnFile] = useState(null);
  const [ownSaving, setOwnSaving] = useState(false);
  const [ownMessage, setOwnMessage] = useState("");
  const ownFileInputRef = useRef(null);
  const [error, setError] = useState("");

  const [progress, setProgress] = useState(
    emptyProgress()
  );

  const [weeklyData, setWeeklyData] = useState(
    emptyWeeklyData()
  );

  const [currentWeek, setCurrentWeek] = useState(1);
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [page, setPage] = useState("dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);

  const [resultTab, setResultTab] = useState("posttest");
  const [reportTab, setReportTab] = useState("evaluasi");

  const [monitorDetail, setMonitorDetail] =
    useState(false);

  const [
    achievementHistory,
    setAchievementHistory,
  ] = useState(false);

  const currentWeekRef = useRef(1);
  const requestIdRef = useRef(0);
  const selectedIdRef = useRef("");
  const restoredViewRef = useRef(false);

  const isAdmin = normalize(account?.role) === "admin";

  const hasActiveProgram =
    access === "approved" &&
    Boolean(program?.id) &&
    Boolean(profile);

  const canInputOwnData =
    !isAdmin &&
    isParticipantRole(account?.role) &&
    hasActiveProgram &&
    program?.participant_id === account?.id;

  const ownAvailableTypes = weeklyData.types.filter((type) =>
    TARGETS.some((target) => normalizeType(target.name) === normalizeType(type.name))
  );
  const ownSelectedType =
    ownAvailableTypes.find((type) => type.code === ownCategory) ||
    ownAvailableTypes[0] ||
    null;


  // ====================================================
  // THEME
  // ====================================================

  useEffect(() => {
    const readTheme = () => {
      setTheme(
        document.documentElement.getAttribute(
          "data-theme"
        ) === "dark"
          ? "dark"
          : "light"
      );
    };

    readTheme();

    const observer = new MutationObserver(readTheme);

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => observer.disconnect();
  }, []);

  function toggleTheme() {
    const next =
      theme === "dark" ? "light" : "dark";

    document.documentElement.setAttribute(
      "data-theme",
      next
    );

    document.documentElement.style.colorScheme =
      next;

    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Tema tetap diterapkan.
    }

    setTheme(next);
  }

  // ====================================================
  // MINGGU WITA
  // ====================================================

  useEffect(() => {
    const initial = getCurrentGlobalWeek();

    currentWeekRef.current = initial;
    setCurrentWeek(initial);

    const syncWeek = () => {
      const latest = getCurrentGlobalWeek();

      if (latest !== currentWeekRef.current) {
        currentWeekRef.current = latest;
        setCurrentWeek(latest);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        syncWeek();
      }
    };

    window.addEventListener("focus", syncWeek);

    document.addEventListener(
      "visibilitychange",
      onVisibility
    );

    const interval = window.setInterval(
      syncWeek,
      60000
    );

    return () => {
      window.removeEventListener("focus", syncWeek);

      document.removeEventListener(
        "visibilitychange",
        onVisibility
      );

      window.clearInterval(interval);
    };
  }, []);

  // ====================================================
  // SIMPAN TAMPILAN PER AKUN
  // ====================================================

  useEffect(() => {
    if (
      !account?.id ||
      loading ||
      refreshing ||
      error ||
      !restoredViewRef.current
    ) {
      return;
    }

    try {
      sessionStorage.setItem(
        viewStorageKey(account.id),
        JSON.stringify({
          participantId: isAdmin
            ? selectedParticipantId
            : "",
          page,
          week: selectedWeek,
          resultTab,
          reportTab,
          monitorDetail,
          achievementHistory,
        })
      );
    } catch {
      // Tidak memengaruhi akses atau data.
    }
  }, [
    account?.id,
    isAdmin,
    selectedParticipantId,
    page,
    selectedWeek,
    resultTab,
    reportTab,
    monitorDetail,
    achievementHistory,
    loading,
    refreshing,
    error,
  ]);

  // ====================================================
  // FETCH PESERTA PREVIEW ADMIN
  // ====================================================

  async function fetchParticipantList() {
    const {
      data,
      error: listError,
    } = await supabase
      .from("ojt_programs")
      .select(`
        participant_id,
        site,
        peserta:profiles!ojt_programs_participant_id_fkey(
          id,full_name,department,role
        )
      `)
      .eq("status", "active");

    if (listError) throw listError;

    const unique = new Map();

    (data || []).forEach((item) => {
      if (!item.participant_id) return;

      const peserta = Array.isArray(item.peserta)
        ? item.peserta[0]
        : item.peserta;

      if (
        !peserta ||
        !isParticipantRole(peserta.role)
      ) {
        return;
      }

      if (!unique.has(item.participant_id)) {
        unique.set(item.participant_id, {
          id: item.participant_id,
          full_name:
            peserta.full_name || "Peserta OJT",
          department: peserta.department || "",
          site: item.site || "",
          role: normalize(peserta.role),
        });
      }
    });

    return [...unique.values()].sort((a, b) =>
      a.full_name.localeCompare(b.full_name)
    );
  }

  // ====================================================
  // FETCH DATA
  // ====================================================

  async function fetchProgramProgress(activeProgram) {
    if (!activeProgram?.id) {
      return {
        progress: emptyProgress(),
        weekly: emptyWeeklyData(),
      };
    }

    const id = activeProgram.id;

    const results = await Promise.all([
      supabase
        .from("achievement_types")
        .select("code,name"),

      supabase
        .from("achievement_records")
        .select(
          "id,program_id,type_code,status,activity_date,distance_km,description"
        )
        .eq("program_id", id),

      supabase
        .from("post_test_scores")
        .select(
          "id,program_id,test_date,score,notes"
        )
        .eq("program_id", id),

      supabase
        .from("weekly_practice_scores")
        .select(
          "id,program_id,practice_date,practice_name,score,notes"
        )
        .eq("program_id", id),

      supabase
        .from("samapta_records")
        .select(
          "id,program_id,test_date,test_type,outcome,result_value,score,notes"
        )
        .eq("program_id", id),

      supabase
        .from("simper_records")
        .select(
          "id,program_id,theory_status,practice_status,status,notes"
        )
        .eq("program_id", id),
    ]);

    const labels = [
      "Kategori Achievement",
      "Achievement",
      "Post-Test",
      "Praktik",
      "Samapta",
      "SIMPER",
    ];

    results.forEach((result, index) => {
      if (result.error) {
        throw new Error(
          `${labels[index]}: ${result.error.message}`
        );
      }
    });

    const data = {
      types: results[0].data || [],
      achievements: results[1].data || [],
      postTests: results[2].data || [],
      practices: results[3].data || [],
      samapta: results[4].data || [],
      simper: results[5].data || [],
    };

    return {
      progress: buildProgress(activeProgram, data),
      weekly: {
        types: data.types,
        achievements: data.achievements,
        postTests: data.postTests,
        practices: data.practices,
        samapta: data.samapta,
      },
    };
  }

  // ====================================================
  // PROFIL & APPROVAL — LOGIKA ASAL
  // ====================================================

  async function fetchParticipantDashboard(
    participantId,
    adminPreview = false,
    previewParticipants = []
  ) {
    let currentProfile = null;

    if (adminPreview) {
      const selected = previewParticipants.find(
        (item) =>
          item.id === participantId &&
          isParticipantRole(item.role)
      );

      if (!selected) {
        throw new Error(
          "Peserta tidak tersedia dalam daftar preview."
        );
      }

      currentProfile = {
        id: selected.id,
        full_name: selected.full_name,
        department: selected.department,
        role: selected.role,
      };
    } else {
      const {
        data,
        error: profileError,
      } = await supabase
        .from("profiles")
        .select("id,full_name,department,role")
        .eq("id", participantId)
        .maybeSingle();

      if (profileError) throw profileError;

      if (!data) {
        throw new Error(
          "Profil peserta tidak tersedia."
        );
      }

      if (!isParticipantRole(data.role)) {
        throw new Error(
          "Akun tidak terdaftar sebagai Peserta OJT."
        );
      }

      currentProfile = data;
    }

    const {
      data: activePrograms,
      error: programError,
    } = await supabase
      .from("ojt_programs")
      .select(
        "id,participant_id,start_date,end_date,status,site,legacy_access"
      )
      .eq("participant_id", participantId)
      .eq("status", "active")
      .order("start_date", {
        ascending: false,
      })
      .limit(1);

    if (programError) throw programError;

    const activeProgram =
      activePrograms?.[0] || null;

    if (adminPreview) {
      const bundle = activeProgram
        ? await fetchProgramProgress(activeProgram)
        : {
            progress: emptyProgress(),
            weekly: emptyWeeklyData(),
          };

      return {
        profile: currentProfile,
        registration: null,
        program: activeProgram,
        access: activeProgram
          ? "approved"
          : "no_program",
        progress: bundle.progress,
        weekly: bundle.weekly,
      };
    }

    const {
      data: newRequests,
      error: newError,
    } = await supabase
      .from("ojt_registration_requests")
      .select(
        "id,status,rejection_reason,site,start_date,end_date,created_at"
      )
      .eq("participant_id", participantId)
      .order("created_at", {
        ascending: false,
      });

    if (newError) throw newError;

    const {
      data: oldRequests,
      error: oldError,
    } = await supabase
      .from("participant_registrations")
      .select(
        "id,status,rejection_reason,site,created_at"
      )
      .eq("user_id", participantId)
      .order("created_at", {
        ascending: false,
      })
      .limit(1);

    if (oldError) throw oldError;

    const newList = newRequests || [];
    const oldRegistration =
      oldRequests?.[0] || null;

    const latestNew = newList[0] || null;

    const latestRegistration =
      latestNew && oldRegistration
        ? new Date(latestNew.created_at || 0) >=
          new Date(oldRegistration.created_at || 0)
          ? latestNew
          : oldRegistration
        : latestNew || oldRegistration;

    const hasPendingNew = newList.some(
      (item) =>
        normalize(item.status) === "pending"
    );

    const hasApprovedNew = newList.some(
      (item) =>
        normalize(item.status) === "approved"
    );

    const hasApprovedOld =
      normalize(oldRegistration?.status) ===
      "approved";

    const hasPendingOld =
      normalize(oldRegistration?.status) ===
      "pending";

    const approvedProgram =
      Boolean(activeProgram) &&
      (
        hasApprovedNew ||
        hasApprovedOld ||
        activeProgram.legacy_access === true
      );

    let nextAccess = "no_program";

    if (approvedProgram) {
      nextAccess = "approved";
    } else if (hasPendingNew || hasPendingOld) {
      nextAccess = "pending";
    } else if (
      normalize(latestRegistration?.status) ===
      "rejected"
    ) {
      nextAccess = "rejected";
    }

    const bundle =
      nextAccess === "approved"
        ? await fetchProgramProgress(activeProgram)
        : {
            progress: emptyProgress(),
            weekly: emptyWeeklyData(),
          };

    return {
      profile: currentProfile,
      registration:
        latestRegistration || null,
      program:
        nextAccess === "approved"
          ? activeProgram
          : null,
      access: nextAccess,
      progress: bundle.progress,
      weekly: bundle.weekly,
    };
  }

  function clearDashboard() {
    setProfile(null);
    setProgram(null);
    setRegistration(null);
    setProgress(emptyProgress());
    setWeeklyData(emptyWeeklyData());
    setAccess("loading");
  }

  function applyDashboard(data) {
    setProfile(data.profile);
    setRegistration(data.registration);
    setProgram(data.program);

    setProgress(
      data.progress || emptyProgress()
    );

    setWeeklyData(
      data.weekly || emptyWeeklyData()
    );

    setAccess(data.access);
  }

  // ====================================================
  // LOAD & RESTORE
  // ====================================================

  async function loadDashboard(isRefresh = false) {
    const requestId = ++requestIdRef.current;

    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
      clearDashboard();
    }

    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (
        requestId !== requestIdRef.current
      ) {
        return;
      }

      if (authError || !user) {
        setAccount(null);
        setParticipants([]);
        setSelectedParticipantId("");
        selectedIdRef.current = "";
        clearDashboard();

        router.replace("/login");
        return;
      }

      const {
        data: currentAccount,
        error: accountError,
      } = await supabase
        .from("profiles")
        .select(
          "id,full_name,department,role"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (
        requestId !== requestIdRef.current
      ) {
        return;
      }

      if (accountError) throw accountError;

      if (!currentAccount) {
        throw new Error(
          "Profil akun tidak tersedia."
        );
      }

      const role = normalize(
        currentAccount.role
      );

      if (role === "mentor") {
        setAccount(null);
        clearDashboard();
        router.replace("/");
        return;
      }

      if (
        role !== "admin" &&
        !isParticipantRole(role)
      ) {
        throw new Error(
          "Akun tidak memiliki akses Dashboard Peserta."
        );
      }

      const saved = readSavedView(user.id);

      if (!restoredViewRef.current) {
        const params = new URLSearchParams(
          window.location.search
        );

        const savedPage =
          params.get("page") || saved.page;

        const savedWeek =
          params.get("week") || saved.week;

        setPage(
          validPage(savedPage)
            ? savedPage
            : "dashboard"
        );

        setSelectedWeek(
          validWeek(savedWeek)
            ? Number(savedWeek)
            : getCurrentGlobalWeek()
        );

        setResultTab(
          saved.resultTab === "praktik"
            ? "praktik"
            : "posttest"
        );

        setReportTab(
          saved.reportTab === "rapor"
            ? "rapor"
            : "evaluasi"
        );

        setMonitorDetail(
          saved.monitorDetail === true
        );

        setAchievementHistory(
          saved.achievementHistory === true
        );

        if (role === "admin") {
          const requested =
            params.get("participant") ??
            saved.participantId ??
            "";

          selectedIdRef.current =
            typeof requested === "string"
              ? requested
              : "";
        }

        restoredViewRef.current = true;
      }

      setAccount({
        ...currentAccount,
        role,
        email: user.email || "",
      });

      const latestWeek =
        getCurrentGlobalWeek();

      currentWeekRef.current = latestWeek;
      setCurrentWeek(latestWeek);

      if (role === "admin") {
        const list =
          await fetchParticipantList();

        if (
          requestId !== requestIdRef.current
        ) {
          return;
        }

        setParticipants(list);

        const requestedId =
          selectedIdRef.current;

        const selected = list.find(
          (item) => item.id === requestedId
        );

        // Jangan pindah ke peserta lain otomatis.
        if (!selected) {
          selectedIdRef.current = "";
          setSelectedParticipantId("");
          clearDashboard();
          setAccess("no_program");
          return;
        }

        setSelectedParticipantId(
          selected.id
        );

        const next =
          await fetchParticipantDashboard(
            selected.id,
            true,
            list
          );

        if (
          requestId !== requestIdRef.current
        ) {
          return;
        }

        applyDashboard(next);
      } else {
        setParticipants([]);
        setSelectedParticipantId("");
        selectedIdRef.current = "";

        const next =
          await fetchParticipantDashboard(
            user.id,
            false
          );

        if (
          requestId !== requestIdRef.current
        ) {
          return;
        }

        applyDashboard(next);
      }
    } catch (err) {
      if (
        requestId !== requestIdRef.current
      ) {
        return;
      }

      clearDashboard();

      setError(
        err?.message ||
          "Gagal memuat Dashboard Peserta."
      );

      setAccess("error");
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  useEffect(() => {
    loadDashboard();

    return () => {
      requestIdRef.current += 1;
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ====================================================
  // ADMIN PREVIEW
  // ====================================================

  async function changePreviewParticipant(id) {
    if (
      !isAdmin ||
      loading ||
      refreshing
    ) {
      return;
    }

    const requestId =
      ++requestIdRef.current;

    selectedIdRef.current = id;
    setSelectedParticipantId(id);
    setRefreshing(true);
    setError("");
    setMonitorDetail(false);
    setAchievementHistory(false);
    clearDashboard();

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (
        requestId !== requestIdRef.current
      ) {
        return;
      }

      if (authError || !user) {
        setAccount(null);
        router.replace("/login");
        return;
      }

      if (user.id !== account?.id) {
        throw new Error(
          "Akun login berubah. Silakan muat ulang halaman."
        );
      }

      const {
        data: verifiedAccount,
        error: accountError,
      } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (
        requestId !== requestIdRef.current
      ) {
        return;
      }

      if (accountError) throw accountError;

      if (
        normalize(verifiedAccount?.role) !==
        "admin"
      ) {
        throw new Error(
          "Hanya Admin yang dapat menggunakan tinjauan peserta."
        );
      }

      if (!id) {
        setAccess("no_program");
        return;
      }

      const list =
        await fetchParticipantList();

      if (
        requestId !== requestIdRef.current
      ) {
        return;
      }

      setParticipants(list);

      const selected = list.find(
        (item) =>
          item.id === id &&
          isParticipantRole(item.role)
      );

      if (!selected) {
        throw new Error(
          "Peserta tidak ditemukan."
        );
      }

      const next =
        await fetchParticipantDashboard(
          id,
          true,
          list
        );

      if (
        requestId !== requestIdRef.current
      ) {
        return;
      }

      applyDashboard(next);
    } catch (err) {
      if (
        requestId !== requestIdRef.current
      ) {
        return;
      }

      clearDashboard();

      setError(
        err?.message ||
          "Gagal mengganti peserta tinjauan."
      );

      setAccess("error");
    } finally {
      if (
        requestId === requestIdRef.current
      ) {
        setRefreshing(false);
      }
    }
  }

  // ====================================================
  // LOGOUT & NAVIGATION
  // ====================================================

  async function logout() {
    if (loggingOut) return;

    setLoggingOut(true);
    requestIdRef.current += 1;

    try {
      const {
        error: logoutError,
      } = await supabase.auth.signOut();

      if (logoutError) throw logoutError;

      try {
        if (account?.id) {
          sessionStorage.removeItem(
            viewStorageKey(account.id)
          );
        }
      } catch {}

      setAccount(null);
      setParticipants([]);
      setSelectedParticipantId("");
      selectedIdRef.current = "";
      clearDashboard();

      router.replace("/login");
      router.refresh();
    } catch {
      setError(
        "Gagal keluar. Silakan coba kembali."
      );

      setLoggingOut(false);
    }
  }

  function navigatePage(nextPage) {
    if (!validPage(nextPage)) return;

    // Menu Jadwal biasa menampilkan semua kegiatan, bukan hanya Post-Test.
    setPostTestOnly(false);
    setInputError("");
    if (nextPage !== "input-posttest") {
      setManualTestError("");
      setManualTestMessage("");
    }
    setOpeningInput("");

    if (nextPage === "dashboard") {
      const latest =
        getCurrentGlobalWeek();

      currentWeekRef.current = latest;
      setCurrentWeek(latest);
    }

    setPage(nextPage);
    setMobileMenu(false);

    const url = new URL(
      window.location.href
    );

    url.searchParams.delete("page");
    url.searchParams.delete("week");
    url.searchParams.delete("participant");

    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`
    );

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  // Menu Input Kegiatan Peserta: navigasi tanpa tombol macet "Membuka...".
  // Akses hanya untuk program sendiri. Preview Admin tidak dapat input.
  async function openOwnInput(kind) {
    const item = INPUT_MENUS.find((entry) => entry.id === kind);
    if (!item || !canInputOwnData || openingInput) return;

    setInputError("");
    setMobileMenu(false);

    if (["lisensi","kompetensi"].includes(kind)) {
      setCredentialNotice(""); navigatePage(`input-${kind}`); return;
    }
    if (kind === "achievement") {
      setOwnMessage("");
      navigatePage("input-achievement");
      return;
    }

    if (kind === "posttest") {
      // Pengajuan nilai manual berbeda dari pengerjaan soal di Google Forms.
      // Tombol/link ujian tetap tersedia pada halaman Jadwal Kegiatan.
      setManualTestMessage("");
      setManualTestError("");
      navigatePage("input-posttest");
      return;
    }

    // Hanya Praktik dan Samapta menggunakan rute halaman input terpisah.
    if (!item.route) {
      setInputError("Halaman input untuk menu ini belum dikonfigurasi.");
      return;
    }

    setOpeningInput(kind);
    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();
      const user = authData?.user;
      if (authError || !user || user.id !== account?.id) {
        throw new Error("Sesi akun berubah. Silakan login ulang.");
      }

      // Verifikasi program milik pengguna, tidak memperluas akses database.
      const { data: ownProgram, error: programError } = await supabase
        .from("ojt_programs")
        .select("id")
        .eq("id", program.id)
        .eq("participant_id", user.id)
        .eq("status", "active")
        .maybeSingle();

      if (programError) throw programError;
      if (!ownProgram?.id) {
        throw new Error("Program OJT aktif milik akun ini tidak ditemukan.");
      }

      // Pulihkan tampilan bila peserta kembali ke Dashboard.
      try {
        sessionStorage.setItem(
          viewStorageKey(user.id),
          JSON.stringify({
            participantId: "",
            page,
            week: selectedWeek,
            resultTab,
            reportTab,
            monitorDetail,
            achievementHistory,
          })
        );
      } catch {}

      router.push(item.route(ownProgram.id));
    } catch (err) {
      setInputError(err?.message || "Halaman input gagal dibuka.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      // Next.js router.push tidak memberi Promise navigasi.
      // Jangan biarkan tombol lain terkunci jika tujuan gagal dibuka.
      setOpeningInput("");
    }
  }

  // Pengajuan MANUAL nilai Post-Test tidak mengubah data Google Forms.
  // Materi/tanggal yang sudah tercatat ditolak untuk menghindari duplikasi.
  async function submitManualPostTest(event) {
    event.preventDefault();
    if (!canInputOwnData || !program?.id || manualTestSaving) return;

    setManualTestError("");
    setManualTestMessage("");

    const testDate = String(manualTestDate || "").trim();
    const material = String(manualTestMaterial || "").trim();
    const scoreTextValue = String(manualTestScore || "").trim();
    const numericScore = Number(scoreTextValue);

    if (!manualTestAuthorized) {
      setManualTestError("Centang konfirmasi bahwa penginputan ini diminta Mentor.");
      return;
    }
    if (
      !parseDate(testDate) ||
      globalWeekOf(testDate) === null ||
      weekOf(testDate, program.start_date) === null ||
      (program.end_date && testDate > String(program.end_date).slice(0, 10))
    ) {
      setManualTestError("Tanggal harus berada dalam periode OJT Week 01–25.");
      return;
    }
    if (!POST_TEST_MATERIALS.includes(material)) {
      setManualTestError("Pilih materi Post-Test terlebih dahulu.");
      return;
    }
    if (scoreTextValue === "" || !Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
      setManualTestError("Nilai harus berupa angka 0–100.");
      return;
    }
    if (!manualTestFile) {
      setManualTestError("Dokumentasi Post-Test wajib dilampirkan.");
      return;
    }
    if (
      manualTestFile.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(manualTestFile.type)
    ) {
      setManualTestError("Dokumentasi harus JPG, PNG, WEBP, atau PDF maksimal 5 MB.");
      return;
    }

    setManualTestSaving(true);
    let uploadedPostTestPath = "";
    let postTestRecordCreated = false;
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth?.user || auth.user.id !== account?.id) {
        throw new Error("Sesi login berubah. Silakan login kembali.");
      }
      const { data: authorizedProgram, error: programError } = await supabase
        .from("ojt_programs")
        .select("id,status,participant_id")
        .eq("id", program.id)
        .eq("participant_id", auth.user.id)
        .eq("status", "active")
        .maybeSingle();
      if (programError) throw programError;
      if (!authorizedProgram?.id) {
        throw new Error("Program aktif peserta tidak ditemukan atau tidak diizinkan.");
      }

      // Baca ulang server sebelum insert; cocok dengan pengecekan duplikasi
      // di Edge Function posttest-sync yang membaca baris 'Materi: ...'.
      const { data: previous, error: historyError } = await supabase
        .from("post_test_scores")
        .select("id,notes")
        .eq("program_id", authorizedProgram.id)
        .eq("test_date", testDate);
      if (historyError) throw historyError;
      const duplicate = (previous || []).some((row) => {
        const firstLine = String(row.notes || "").split(/\r?\n/)[0].trim();
        return normalize(firstLine) === normalize(`Materi: ${material}`);
      });
      if (duplicate) {
        throw new Error("Nilai materi dan tanggal ini sudah tercatat. Lihat Hasil Penilaian.");
      }

      // Gunakan bucket dan pola folder yang sama dengan Achievement untuk
      // mempertahankan aturan akses Storage yang sudah dipakai aplikasi.
      const safeFileName = manualTestFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90) || "dokumentasi";
      const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      const filePath = `${authorizedProgram.id}/${auth.user.id}/${uniqueId}-posttest-${safeFileName}`;
      const { error: uploadError } = await supabase.storage
        .from(ACHIEVEMENT_BUCKET)
        .upload(filePath, manualTestFile, {
          upsert: false,
          contentType: manualTestFile.type,
        });
      if (uploadError) {
        throw new Error(`Upload dokumentasi Post-Test gagal: ${uploadError.message}`);
      }
      uploadedPostTestPath = filePath;

      const marker = encodeURIComponent(JSON.stringify({
        status: "pending",
        submittedBy: auth.user.id,
        submittedAt: new Date().toISOString(),
        source: "participant_manual",
      }));
      const noteLines = [
        `Materi: ${material}`,
        "Sumber: Input Manual Peserta (atas arahan Mentor)",
        String(manualTestNotes || "").trim(),
        `[[OJT_FILE_V1:${encodeURIComponent(JSON.stringify({ name: manualTestFile.name, path: uploadedPostTestPath }))}]]`,
        `[[OJT_POSTTEST_REVIEW_V1:${marker}]]`,
      ].filter(Boolean);

      const { data: saved, error: insertError } = await supabase
        .from("post_test_scores")
        .insert({
          program_id: authorizedProgram.id,
          test_date: testDate,
          score: numericScore,
          notes: noteLines.join("\n"),
          created_by: auth.user.id,
        })
        .select("id");
      if (insertError) throw insertError;
      if (!saved?.length) {
        throw new Error("Nilai tidak tersimpan. Periksa izin RLS tabel Post-Test.");
      }
      postTestRecordCreated = true;

      const updated = await fetchProgramProgress(program);
      setProgress(updated.progress);
      setWeeklyData(updated.weekly);
      setManualTestScore("");
      setManualTestNotes("");
      setManualTestFile(null);
      if (manualTestFileInputRef.current) manualTestFileInputRef.current.value = "";
      setManualTestAuthorized(false);
      setManualTestMessage("Nilai dan dokumentasi berhasil diajukan sebagai Pending. Menunggu verifikasi Admin.");
    } catch (err) {
      // Jika nilai gagal disimpan, coba bersihkan unggahan tanpa record.
      // Jangan hapus bukti apabila record Post-Test sudah berhasil dibuat.
      if (uploadedPostTestPath && !postTestRecordCreated) {
        try {
          await supabase.storage.from(ACHIEVEMENT_BUCKET).remove([uploadedPostTestPath]);
        } catch {
          // RLS Storage dapat membatasi penghapusan; error utama tetap ditampilkan.
        }
      }
      const detail = String(err?.message || "Gagal menyimpan Post-Test.");
      setManualTestError(/row.level security|permission denied|403|42501/i.test(detail)
        ? "Akses penyimpanan Post-Test ditolak Supabase (RLS). Minta Admin periksa izin akun."
        : detail);
    } finally {
      setManualTestSaving(false);
    }
  }

  // Simpan ke tabel yang sama agar rekap dan webhook Drive tetap dapat bekerja.
  // Semua hasil input peserta otomatis PENDING, verifikasi tetap dilakukan Mentor.
  async function saveOwnAchievement(event) {
    event.preventDefault();
    if (!canInputOwnData || ownSaving) return;

    setInputError("");
    setOwnMessage("");

    const selectedCode = ownSelectedType?.code || "";
    const selectedType = ownSelectedType;
    const isFisik = normalizeType(selectedType?.name) === "fisik";
    const km = Number(ownDistance);
    const meters = Number(ownMeters);
    const distance = km + meters / 1000;

    if (!selectedType || !TARGETS.some((target) => normalizeType(target.name) === normalizeType(selectedType.name))) {
      setInputError("Kategori Achievement tidak valid.");
      return;
    }
    if (!parseDate(ownDate) || globalWeekOf(ownDate) === null || weekOf(ownDate, program.start_date) === null) {
      setInputError("Tanggal harus berada dalam periode 25 minggu OJT.");
      return;
    }
    if (!ownDescription.trim()) {
      setInputError("Deskripsi kegiatan wajib diisi.");
      return;
    }
    if (isFisik && (ownDistance === "" || !Number.isInteger(km) || km < 0 || !Number.isInteger(meters) || meters < 0 || meters > 999 || distance <= 0 || distance > 100)) {
      setInputError("Jarak Fisik harus lebih dari 0 sampai 100 km.");
      return;
    }
    if (ownFile && (ownFile.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(ownFile.type))) {
      setInputError("Dokumentasi harus JPG, PNG, WEBP, atau PDF dan maksimal 5 MB.");
      return;
    }

    setOwnSaving(true);
    let uploadedPath = "";
    let createdRecord = false;
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user || authData.user.id !== account.id) {
        throw new Error("Sesi peserta tidak valid. Silakan login ulang.");
      }

      const { data: ownProgram, error: ownProgramError } = await supabase
        .from("ojt_programs")
        .select("id")
        .eq("id", program.id)
        .eq("participant_id", authData.user.id)
        .eq("status", "active")
        .maybeSingle();
      if (ownProgramError) throw ownProgramError;
      if (!ownProgram?.id) throw new Error("Program aktif milik peserta tidak ditemukan.");

      let description = ownDescription.trim();
      if (ownFile) {
        const safeFileName = ownFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90) || "dokumentasi";
        const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
        uploadedPath = `${program.id}/${authData.user.id}/${uniqueId}-${safeFileName}`;
        const { error: uploadError } = await supabase.storage
          .from(ACHIEVEMENT_BUCKET)
          .upload(uploadedPath, ownFile, { upsert: false, contentType: ownFile.type });
        if (uploadError) throw new Error(`Gagal upload dokumentasi: ${uploadError.message}`);
        description += `
[[OJT_FILE_V1:${encodeURIComponent(JSON.stringify({ name: ownFile.name, path: uploadedPath }))}]]`;
      }

      const { data: saved, error: insertError } = await supabase
        .from("achievement_records")
        .insert({
          program_id: ownProgram.id,
          type_code: selectedCode,
          activity_date: ownDate,
          description,
          distance_km: isFisik ? Number(distance.toFixed(3)) : null,
          status: "pending",
          verified_by: null,
        })
        .select("id");

      if (insertError || !saved?.length) {
        throw insertError || new Error("Data kegiatan tidak berhasil disimpan.");
      }
      createdRecord = true;

      const refreshed = await fetchProgramProgress(program);
      setProgress(refreshed.progress);
      setWeeklyData(refreshed.weekly);
      setOwnDescription("");
      setOwnDistance("");
      setOwnMeters("0");
      setOwnFile(null);
      if (ownFileInputRef.current) ownFileInputRef.current.value = "";
      setAchievementHistory(true);
      setOwnMessage("Achievement berhasil dikirim dengan status Pending. Menunggu verifikasi Mentor.");
    } catch (err) {
      // Berusaha bersihkan file jika record belum berhasil dibuat.
      // Jika cleanup ditolak oleh policy, file tetap aman pada Storage.
      if (uploadedPath && !createdRecord) {
        try { await supabase.storage.from(ACHIEVEMENT_BUCKET).remove([uploadedPath]); } catch {}
      }
      setInputError(err?.message || "Gagal menyimpan Achievement.");
    } finally {
      setOwnSaving(false);
    }
  }

  function openFeature(path) {
    if (
      !hasActiveProgram ||
      !path
    ) {
      return;
    }

    try {
      sessionStorage.setItem(
        viewStorageKey(account.id),
        JSON.stringify({
          participantId: isAdmin
            ? selectedParticipantId
            : "",
          page,
          week: selectedWeek,
          resultTab,
          reportTab,
          monitorDetail,
          achievementHistory,
        })
      );
    } catch {}

    router.push(path);
  }

  // ====================================================
  // DATA TAMPILAN — KALENDER GLOBAL
  // ====================================================

  function getWeekRecords(weekNumber) {
    const achievements =
      weeklyData.achievements.filter(
        (item) =>
          globalWeekOf(item.activity_date) ===
          weekNumber
      );

    const postTests =
      weeklyData.postTests.filter(
        (item) =>
          globalWeekOf(item.test_date) ===
          weekNumber
      );

    const practices =
      weeklyData.practices.filter(
        (item) =>
          globalWeekOf(item.practice_date) ===
          weekNumber
      );

    const samapta =
      weeklyData.samapta.filter(
        (item) =>
          globalWeekOf(item.test_date) ===
          weekNumber
      );

    return {
      achievements,
      postTests,
      practices,
      samapta,
      total:
        achievements.length +
        postTests.length +
        practices.length +
        samapta.length,
      verifiedAchievements:
        achievements.filter(
          (item) =>
            normalize(item.status) ===
            "verified"
        ).length,
      pendingAchievements:
        achievements.filter(
          (item) =>
            normalize(item.status) ===
            "pending"
        ).length,
      average: averageScores([
        ...postTests.filter(isOfficialPostTest),
        ...practices.filter(isOfficialPractice),
      ]),
    };
  }

  const dashboardWeekInfo =
    getGlobalWeek(currentWeek);

  const selectedWeekInfo =
    getGlobalWeek(selectedWeek);

  const dashboardSchedule =
    WEEKLY_SCHEDULE.filter(
      (item) =>
        item.week === currentWeek
    );

  const selectedSchedule =
    WEEKLY_SCHEDULE.filter(
      (item) =>
        item.week === selectedWeek
    );

  const visibleSchedule = postTestOnly
    ? selectedSchedule.filter((item) => normalizeType(item.type) === "posttest")
    : selectedSchedule;

  const dashboardWeekly =
    getWeekRecords(currentWeek);

  const selectedWeekly =
    getWeekRecords(selectedWeek);

  const weeksWithData = new Set();

  if (hasActiveProgram) {
    const mark = (date) => {
      const number = globalWeekOf(date);

      if (number !== null) {
        weeksWithData.add(number);
      }
    };

    weeklyData.achievements.filter((item) => normalize(item.status) === "verified").forEach(
      (item) => mark(item.activity_date)
    );

    weeklyData.postTests.filter(isOfficialPostTest).forEach(
      (item) => mark(item.test_date)
    );

    weeklyData.practices.filter(isOfficialPractice).forEach(
      (item) => mark(item.practice_date)
    );

    verifiedSamaptaRows(weeklyData.samapta).forEach(
      (item) => mark(item.test_date)
    );
  }

  const categories = progress.categories.length
    ? progress.categories
    : TARGETS.map((item) => ({
        ...item,
        amount: 0,
        progress: 0,
        completed: false,
      }));

  const weeklyAchievement =
    calculateAchievements(
      selectedWeekly.achievements,
      weeklyData.types,
      program?.start_date
    );

  const weeklyCategories =
    weeklyAchievement.categories.map(
      (item) => {
        const type = weeklyData.types.find(
          (entry) =>
            normalizeType(entry.name) ===
            normalizeType(item.name)
        );

        const matching = type
          ? selectedWeekly.achievements.filter(
              (record) =>
                normalizeType(
                  record.type_code
                ) ===
                normalizeType(type.code)
            )
          : [];

        return {
          ...item,
          total: matching.length,
          verified: matching.filter(
            (record) =>
              normalize(record.status) ===
              "verified"
          ).length,
          pending: matching.filter(
            (record) =>
              normalize(record.status) ===
              "pending"
          ).length,
        };
      }
    );

  // Achievement OJT — periode global 25 Week, khusus Week pilihan.
  // Statistik hanya menampilkan data milik program Peserta yang sedang dibuka.
  // Tidak mengubah fungsi hitung Achievement lama di halaman lain.
  const achievementPeriodRecords = (weeklyData.achievements || []).filter((record) => {
    const date = String(record.activity_date || "").slice(0, 10);
    return Boolean(
      selectedWeekInfo?.start &&
      selectedWeekInfo?.end &&
      parseDate(date) &&
      globalWeekOf(date) !== null &&
      date >= selectedWeekInfo.start &&
      date <= selectedWeekInfo.end &&
      (!program?.start_date || date >= String(program.start_date).slice(0, 10)) &&
      (!program?.end_date || date <= String(program.end_date).slice(0, 10))
    );
  });
  const achievementPeriod = calculateAchievements(
    achievementPeriodRecords,
    weeklyData.types,
    program?.start_date
  );
  const achievementVerified = achievementPeriodRecords.filter(
    (record) => normalize(record.status) === "verified"
  );
  const achievementPending = achievementPeriodRecords.filter(
    (record) => normalize(record.status) === "pending"
  );
  // Persentase dua desimal sebagaimana ringkasan Detail Peserta Mentor.
  const achievementPercent = Number((
    achievementPeriod.categories.reduce((sum, item) => sum + item.progress, 0) /
    TARGETS.length
  ).toFixed(2));
  const achievementPeriodCategories = achievementPeriod.categories.map((item) => {
    const type = weeklyData.types.find(
      (entry) => normalizeType(entry.name) === normalizeType(item.name)
    );
    const verifiedCount = type
      ? achievementVerified.filter((record) => normalizeType(record.type_code) === normalizeType(type.code)).length
      : 0;
    return { ...item, verifiedCount };
  });

  const allScores = [
    ...weeklyData.postTests.filter(isOfficialPostTest),
    ...weeklyData.practices.filter(isOfficialPractice),
  ];

  const overallScore =
    averageScores(allScores);

  const participantName =
    profile?.full_name ||
    (
      isAdmin
        ? "Pilih peserta"
        : account?.full_name
    ) ||
    "Peserta OJT";

  const showContent =
    !loading &&
    !refreshing &&
    !error &&
    hasActiveProgram;

  // ====================================================
  // MONITORING DALAM DASHBOARD
  // ====================================================

  function renderWeeklyReport() {
    return (
      <section className="dp-panel">
        <div className="dp-section-head">
          <h2>Monitoring Mingguan</h2>

          <WeekSelector
            week={selectedWeek}
            onChange={setSelectedWeek}
            weeksWithData={weeksWithData}
          />
        </div>

        <div className="dp-week-info">
          <strong>
            {weekLabel(selectedWeek)}
          </strong>

          <span>
            {formatDate(selectedWeekInfo?.start)}
            {" – "}
            {formatDate(selectedWeekInfo?.end)}
          </span>
        </div>

        <div className="dp-stat-grid four">
          <Stat
            label="Achievement"
            value={
              selectedWeekly.achievements.length
            }
          />

          <Stat
            label="Post-Test · Rata-rata"
            value={scoreText(
              averageScores(
                selectedWeekly.postTests.filter(isOfficialPostTest)
              )
            )}
          />

          <Stat
            label="Praktik · Rata-rata"
            value={scoreText(
              averageScores(
                selectedWeekly.practices.filter(isOfficialPractice)
              )
            )}
          />

          <Stat
            label="Sesi Samapta Verified"
            value={countOfficialSamaptaSessions(selectedWeekly.samapta)}
          />
        </div>

        <Table
          columns={[
            "Kategori",
            "Realisasi / Target",
            "Verified",
            "Pending",
            "Progres",
          ]}
        >
          {weeklyCategories.map((item) => (
            <tr key={item.name}>
              <td>
                <strong>
                  {item.name}
                </strong>
              </td>

              <td>
                {amountText(item.amount)} /{" "}
                {item.target}
                {item.name === "Fisik"
                  ? " km"
                  : " kegiatan"}
              </td>

              <td>{item.verified}</td>
              <td>{item.pending}</td>

              <td className="dp-progress-cell">
                {Math.round(item.progress)}%

                <ProgressBar
                  value={item.progress}
                />
              </td>
            </tr>
          ))}
        </Table>

        <div className="dp-inline-summary">
          <span>
            Total:{" "}
            <strong>
              {selectedWeekly.achievements.length}
            </strong>
          </span>

          <span>
            Verified:{" "}
            <strong>
              {selectedWeekly.verifiedAchievements}
            </strong>
          </span>

          <span>
            Pending:{" "}
            <strong>
              {selectedWeekly.pendingAchievements}
            </strong>
          </span>
        </div>

        <div className="dp-buttons dp-no-print">
          <button
            type="button"
            className="dp-button"
            aria-expanded={monitorDetail}
            onClick={() =>
              setMonitorDetail(
                (old) => !old
              )
            }
          >
            {monitorDetail
              ? "Tutup Detail"
              : "Lihat Detail Data"}
          </button>

          <button
            type="button"
            className="dp-button secondary"
            onClick={() =>
              window.print()
            }
          >
            Cetak / Simpan PDF
          </button>
        </div>

        {monitorDetail && (
          <div className="dp-detail-stack">
            <section>
              <h3>
                Riwayat Achievement
              </h3>

              <AchievementHistory
                key={`weekly-${program.id}-${selectedWeek}`}
                records={
                  selectedWeekly.achievements
                }
                types={
                  weeklyData.types
                }
              />
            </section>

            <section>
              <h3>Post-Test</h3>

              <ScoreTable
                records={
                  selectedWeekly.postTests
                }
              />
            </section>

            <section>
              <h3>Praktik</h3>

              <ScoreTable
                records={
                  selectedWeekly.practices
                }
                practice
              />
            </section>

            <section>
              <h3>Samapta</h3>

              <Table
                columns={[
                  "Tanggal",
                  "Periode",
                  "Jenis Tes",
                  "Hasil",
                  "Nilai",
                  "Status Verifikasi",
                ]}
              >
                {selectedWeekly.samapta.length
                  ? selectedWeekly.samapta.map(
                      (item) => (
                        <tr key={item.id}>
                          <td className="dp-nowrap">
                            {formatDate(
                              item.test_date
                            )}
                          </td>

                          <td>
                            {item.test_type || "—"}
                          </td>

                          <td>
                            {item.outcome || "—"}
                          </td>

                          <td>
                            {scoreText(
                              item.result_value
                            )}
                          </td>

                          <td>
                            {scoreText(
                              item.score
                            )}
                          </td>
                          <td>
                            {samaptaSessionLabel(item, selectedWeekly.samapta)}
                          </td>
                        </tr>
                      )
                    )
                  : (
                    <tr>
                      <td colSpan={6}>
                        Belum ada hasil Samapta.
                      </td>
                    </tr>
                  )}
              </Table>
            </section>
          </div>
        )}
      </section>
    );
  }

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="dp-app">
      <style>{dashboardCSS}</style>

      <div className="dp-mobile-bar dp-no-print"><strong>OJT <span>MineTrack</span></strong><button type="button" className="dp-mobile-trigger" onClick={()=>setMobileMenu(v=>!v)} aria-label="Menu navigasi" aria-expanded={mobileMenu}><Icon name={mobileMenu?"close":"menu"}/></button></div>
      <div className="dp-layout">
        <aside
          className={`dp-sidebar ${
            mobileMenu ? "open" : ""
          }`}
        >
          <div className="dp-sidebar-brand">
            

            <strong>
              OJT <span>MineTrack</span>{" "}
              <small>v2.0</small>
            </strong>

            <p>
              Emergency Response Group
              <br />
              PT Berau Coal
            </p>
          </div>

          {[["UTAMA",MENUS.slice(0,3)],["PENGEMBANGAN OJT",MENUS.slice(3)]].map(([label,items])=><div className="final-nav-group" key={label}><small className="dp-menu-label">{label}</small><nav>{items.filter(item=>item.id!=="input-kegiatan"||canInputOwnData).map(item=>{const active=page===item.id||(item.id==="input-kegiatan"&&["input-achievement","input-posttest","input-lisensi","input-kompetensi"].includes(page))||(item.id==="monitoring"&&page==="achievement")||(item.id==="hasil"&&page==="rapor");return <button type="button" key={item.id} className={`dp-menu ${active?"active":""}`} aria-current={active?"page":undefined} onClick={()=>navigatePage(item.id==="monitoring"?"achievement":item.id)}><Icon name={item.icon}/><span>{item.label}</span></button>})}</nav></div>)}
          <div className="dp-sidebar-bottom"><small className="dp-menu-label">PENGATURAN AKUN</small>
            <button
              type="button"
              className={`dp-menu ${
                page === "profil"
                  ? "active"
                  : ""
              }`}
              onClick={() =>
                navigatePage("profil")
              }
            >
              <Icon name="user" />
              Profil Akun
            </button>

            <button type="button" className="dp-menu" onClick={toggleTheme}><Icon name={theme==="dark"?"sun":"moon"}/><span>{theme==="dark"?"Mode Terang":"Mode Gelap"}</span></button>
            <button
              type="button"
              className="dp-menu"
              disabled={loggingOut}
              onClick={logout}
            >
              <Icon name="logout" />

              {loggingOut
                ? "Sedang keluar..."
                : "Keluar Akun"}
            </button>
          </div><div className="final-sidebar-footer"><strong>ERG</strong><span>Emergency Response Group</span></div>
        </aside>

        {mobileMenu && (
          <button
            type="button"
            className="dp-overlay"
            onClick={() =>
              setMobileMenu(false)
            }
            aria-label="Tutup menu"
          />
        )}

        <main className="dp-main">
          {inputError && (
            <div className="dp-alert error dp-no-print" role="alert">
              {inputError}
            </div>
          )}
          <header className="final-header dp-no-print"><div className="final-header-title"><Icon name={MENUS.find(m=>m.id===page)?.icon||"chart"} size={28}/><div><h1>{PAGE_TITLES[page]}</h1><small>Emergency Response Group · PT Berau Coal</small></div></div><div className="final-header-right"><button
                type="button"
                className="dp-small-button dp-header-refresh" aria-label="Refresh data" title="Refresh data"
                disabled={
                  loading ||
                  refreshing
                }
                onClick={() => { setCredentialRefresh(n=>n+1); loadDashboard(true); }}
              >
                <Icon
                  name="refresh"
                  size={17}
                />
                <span>Refresh</span>
              </button><button type="button" className="dp-small-button" aria-label="Notifikasi dan pengingat" onClick={()=>navigatePage("dashboard")}><Icon name="bell"/></button><button type="button" className="final-profile" onClick={()=>navigatePage("profil")}><span className="dp-avatar">{initials(account?.full_name)}</span><span><strong>{account?.full_name||"Pengguna"}</strong><small>{isAdmin?"Administrator":"Peserta OJT"}</small></span></button></div></header>
          {page !== "dashboard" && <div className="dp-page-heading dp-no-print final-actions">
            <div className="dp-buttons">
              {page !== "dashboard" && (
                <button
                  type="button"
                  className="dp-small-button"
                  onClick={() =>
                    navigatePage(
                      "dashboard"
                    )
                  }
                >
                  <Icon
                    name="left"
                    size={16}
                  />
                  <span>Dashboard</span>
                </button>
              )}


            </div>
          </div>}

          {loading && (
            <div
              className="dp-alert"
              role="status"
            >
              Memuat Dashboard Peserta...
            </div>
          )}

          {refreshing && (
            <div
              className="dp-alert"
              role="status"
            >
              Memperbarui data...
            </div>
          )}

          {error && (
            <div
              className="dp-alert error"
              role="alert"
            >
              {error}
            </div>
          )}

          {isAdmin && (
            <section className="dp-admin-preview dp-no-print">
              <label htmlFor="dp-preview">
                <Icon
                  name="shield"
                  size={18}
                />
                Tinjauan Peserta
              </label>

              <select
                id="dp-preview"
                value={
                  selectedParticipantId
                }
                disabled={
                  loading ||
                  refreshing
                }
                onChange={(event) =>
                  changePreviewParticipant(
                    event.target.value
                  )
                }
              >
                <option value="">
                  Pilih peserta
                </option>

                {participants.map(
                  (item) => (
                    <option
                      key={item.id}
                      value={item.id}
                    >
                      {item.full_name}
                      {item.site
                        ? ` — ${item.site}`
                        : ""}
                    </option>
                  )
                )}
              </select>

              <button
                type="button"
                className="dp-small-button"
                onClick={() =>
                  router.push("/")
                }
              >
                Dashboard Admin
              </button>
            </section>
          )}

          {!loading &&
            !refreshing &&
            !error &&
            !hasActiveProgram && (
              <section className="dp-panel">
                {isAdmin &&
                !profile ? (
                  <EmptyState>
                    {participants.length
                      ? "Pilih peserta untuk melihat data OJT."
                      : "Belum ada peserta dengan program aktif."}
                  </EmptyState>
                ) : (
                  <>
                    <h2>
                      {getStatusInfo(
                        access
                      )}
                    </h2>

                    {access ===
                      "pending" && (
                      <p className="dp-muted">
                        {registration?.site ||
                          "—"}
                        {" · "}
                        {formatDate(
                          registration?.start_date
                        )}
                        {" – "}
                        {formatDate(
                          registration?.end_date
                        )}
                      </p>
                    )}

                    {access ===
                      "rejected" && (
                      <>
                        <p>
                          {registration
                            ?.rejection_reason ||
                            "Alasan belum tersedia."}
                        </p>

                        {!isAdmin && (
                          <button
                            type="button"
                            className="dp-button"
                            onClick={() =>
                              router.push(
                                "/pengajuan-peserta"
                              )
                            }
                          >
                            Perbaiki Pengajuan
                          </button>
                        )}
                      </>
                    )}

                    {access ===
                      "no_program" && (
                      <p className="dp-muted">
                        Belum ada program OJT aktif.
                      </p>
                    )}
                  </>
                )}
              </section>
            )}

          {showContent && (
            <>
              <div className="dp-print-heading">
                <h1>
                  OJT MineTrack ·{" "}
                  {PAGE_TITLES[page]}
                </h1>

                <p>
                  {participantName}
                  {" · "}
                  {program.site || "—"}
                </p>
              </div>

              {/* ======================================
                  DASHBOARD
                  ====================================== */}

              {page === "dashboard" && (
                <>
                  <section
                    className="dp-hero"
                    style={{
                      backgroundImage: `linear-gradient(100deg,rgba(0,55,42,.97),rgba(0,87,57,.87),rgba(0,70,56,.45)),url("${BACKGROUND_IMAGE}")`,
                    }}
                  >
                    <small>
                      EMERGENCY RESPONSE GROUP ·
                      PT BERAU COAL
                    </small>

                    <h2>
                      {participantName}
                    </h2>

                    <p>
                      {profile.department ||
                        "—"}
                      {" · "}
                      {program.site ||
                        "—"}
                    </p>

                    <span>
                      {weekLabel(
                        currentWeek
                      )}
                      {" · "}
                      {formatDate(
                        dashboardWeekInfo?.start
                      )}
                      {" – "}
                      {formatDate(
                        dashboardWeekInfo?.end
                      )}
                    </span>
                  </section>

                  <div className="new-kpis">
                    {[["calendar","Periode OJT",`${formatShort(program.start_date)} – ${formatDate(program.end_date)}`],["calendar","Minggu Berjalan",`${currentWeek} / ${TOTAL_WEEKS}`],["chart","Progres OJT",`${progress.activityPercent}%`],["shield","Status Program","Aktif"]].map(([icon,label,value])=><article className="new-kpi" key={label}><i><Icon name={icon} size={28}/></i><div><small>{label}</small><strong>{value}</strong></div></article>)}
                  </div>
                  <div className="new-overview">
                    <section className="dp-panel"><h2>Progres Program OJT</h2><div className="new-ring" style={{"--pct":`${clamp(progress.activityPercent)}%`}}><div><strong>{progress.activityPercent}%</strong><small>Progres OJT</small></div></div><p className="dp-muted">{progress.activityWeeks} dari {TOTAL_WEEKS} minggu tercatat</p><div className="new-legend"><span>● Terverifikasi: {weeklyData.achievements.filter(r=>normalize(r.status)==="verified").length}</span><span>● Pending: {weeklyData.achievements.filter(r=>normalize(r.status)==="pending").length}</span></div></section>
                    <section className="dp-panel"><h2>Target Achievement Program</h2>{categories.map(c=><div className="new-target" key={c.name}><div><Icon name={c.icon}/><strong>{c.name}</strong><span>{amountText(c.amount)} / {c.target}</span></div><ProgressBar value={c.progress}/></div>)}<button className="dp-button full" onClick={()=>navigatePage("achievement")}>Lihat Detail</button></section>
                    <section className="dp-panel final-agenda">
                      <h2><Icon name="calendar"/> Agenda Mendatang</h2>
                      <p className="dp-muted">Jadwal kegiatan OJT berikutnya</p>
                      <WeeklySchedulePoster week={currentWeek} allowNavigation />
                      <DashboardPostTestAgenda programId={program?.id} canAccess={canInputOwnData} simulation={canInputOwnData && account?.id === "a3d5a0aa-a3a6-4900-bddd-4591fd5e8b2f" && program?.id === "4c070b60-ca77-49dd-8056-cd251a4664a4"}/>
                      <button className="dp-button full" onClick={()=>navigatePage("jadwal")}>Lihat Kalender Kegiatan</button>
                    </section>
                    <section className="dp-panel"><h2><Icon name="bell"/> Notifikasi & Pengingat</h2><p className="dp-muted">Informasi penting untuk Anda</p>{[["check","Verifikasi Kegiatan",`${weeklyData.achievements.filter(r=>normalize(r.status)==="pending").length} achievement menunggu verifikasi`,"achievement"],["shield","Lisensi & Kompetensi",credentialReminder,"simper"],["chart","Target Mingguan","Pantau pencapaian target minggu ini","monitoring"],["file","Penilaian & Evaluasi","Lihat hasil penilaian Anda","hasil"]].map(([icon,label,detail,target])=><button className="final-notice" key={label} onClick={()=>navigatePage(target)}><Icon name={icon}/><span><strong>{label}</strong><small>{detail}</small></span><Icon name="right"/></button>)}</section>
                  </div>
                </>
              )}

              {/* ======================================
                  JADWAL KEGIATAN
                  ====================================== */}

              {page === "jadwal" && (
                <section className="dp-panel">
                  <div className="dp-section-head">
                    <h2>
                      Jadwal Kegiatan
                    </h2>

                    <WeekSelector
                      week={
                        selectedWeek
                      }
                      onChange={
                        setSelectedWeek
                      }
                      weeksWithData={
                        weeksWithData
                      }
                    />
                  </div>

                  <MonthCalendar onWeek={setSelectedWeek}/>
                  <div className="dp-week-info">
                    <strong>
                      {weekLabel(
                        selectedWeek
                      )}
                    </strong>

                    <span>
                      {formatDate(
                        selectedWeekInfo?.start
                      )}
                      {" – "}
                      {formatDate(
                        selectedWeekInfo?.end
                      )}
                    </span>
                  </div>

                  {!postTestOnly && <WeeklySchedulePoster week={selectedWeek} />}

                  {postTestOnly && (
                    <div className="dp-posttest-box dp-no-print" role="status">
                      <strong>Jadwal Post-Test · {weekLabel(selectedWeek)}</strong>
                      <p className="dp-posttest-note">
                        Pilih ujian sesuai jadwal Selasa/Kamis. Link Google Forms
                        tersedia pada tanggal ujian untuk peserta aktif (WITA).
                        Nilai dikirim oleh integrasi Google Forms dan menunggu
                        verifikasi Admin.
                      </p>
                      <button
                        type="button"
                        className="dp-button secondary"
                        onClick={() => setPostTestOnly(false)}
                      >
                        Tampilkan Semua Jadwal
                      </button>
                    </div>
                  )}

                  {visibleSchedule.length ? (
                    visibleSchedule.map(
                      (item) => (
                        <ActivityItem
                          key={item.id}
                          activity={item}
                          programId={program?.id}
                          canAccessPostTest={canInputOwnData}
                          simulation={canInputOwnData && account?.id === "a3d5a0aa-a3a6-4900-bddd-4591fd5e8b2f" && program?.id === "4c070b60-ca77-49dd-8056-cd251a4664a4"}
                        />
                      )
                    )
                  ) : (
                    <EmptyState>
                      {postTestOnly
                        ? "Belum ada jadwal Post-Test untuk minggu ini."
                        : "Belum ada jadwal untuk minggu ini."}
                    </EmptyState>
                  )}
                </section>
              )}

              {/* ======================================
                  MONITORING
                  ====================================== */}

              {["monitoring","achievement"].includes(page) && <><div className="new-tabs">{[["achievement","Achievement OJT"],["monitoring","Monitoring Mingguan"]].map(([id,label])=><button key={id} className={page===id?"selected":""} onClick={()=>navigatePage(id)}>{label}</button>)}</div>{page==="monitoring" && <section className="dp-panel"><h2>Realisasi vs Target Mingguan</h2><div className="new-bars">{weeklyCategories.map(c=><div key={c.name}><div className="new-bar-pair"><i style={{height:`${100*c.amount/Math.max(c.amount,c.target,1)}%`}} title={`Realisasi ${c.amount}`}/><i style={{height:`${100*c.target/Math.max(c.amount,c.target,1)}%`}} title={`Target ${c.target}`}/></div><strong>{c.name}</strong><small>{amountText(c.amount)} / {c.target}</small></div>)}</div><p className="dp-muted">Hijau: realisasi terverifikasi · Emas: target. Skala per kategori.</p></section>}</>}
              {page === "monitoring" &&
                renderWeeklyReport()}

              {/* ======================================
                  ACHIEVEMENT OJT — MONITORING SAJA
                  Referensi: ringkasan capaian Detail Peserta Mentor
                  ====================================== */}

              {page === "achievement" && (
                <section className="dp-panel">
                  <div className="dp-section-head">
                    <div>
                      <h2>Monitoring Achievement OJT</h2>
                      <p className="dp-ach-subtitle">
                        Capaian program dan status verifikasi kegiatan peserta.
                      </p>
                    </div>
                    <WeekSelector
                      week={selectedWeek}
                      onChange={setSelectedWeek}
                      weeksWithData={weeksWithData}
                    />
                  </div>

                  <div className="dp-ach-overview">
                    <div className="dp-ach-period">
                      <div>
                        <span className="dp-ach-eyebrow">Capaian Achievement</span>
                        <h3>{weekLabel(selectedWeek)}</h3>
                        <small>{formatDate(selectedWeekInfo?.start)} – {formatDate(selectedWeekInfo?.end)}</small>
                      </div>
                      <span className="dp-ach-note">Capaian Week terpilih</span>
                    </div>
                    <div className="dp-ach-overview-metrics">
                      <div className="dp-ach-donut" style={{ "--dp-ach-value": `${achievementPercent}%` }}
                        role="img" aria-label={`Rata-rata capaian ${achievementPercent}%`}>
                        <div className="dp-ach-donut-label">
                          <strong>{amountText(achievementPercent)}%</strong>
                          <small>Rata-rata Capaian</small>
                        </div>
                      </div>
                      <div className="dp-ach-kpi verified">
                        <Icon name="check" size={24} />
                        <strong>{achievementVerified.length}</strong>
                        <span>Terverifikasi</span>
                      </div>
                      <div className="dp-ach-kpi pending">
                        <Icon name="calendar" size={24} />
                        <strong>{achievementPending.length}</strong>
                        <span>Menunggu</span>
                      </div>
                      <div className="dp-ach-kpi categories">
                        <Icon name="chart" size={24} />
                        <strong>{achievementPeriod.completed}/{TARGETS.length}</strong>
                        <span>Kategori Tercapai</span>
                      </div>
                    </div>
                  </div>

                  <p className="dp-ach-subtitle">Realisasi terverifikasi {formatDate(selectedWeekInfo?.start)} – {formatDate(selectedWeekInfo?.end)}.</p>
                  <div className="dp-ach-six-grid">
                    {achievementPeriodCategories.map((item) => (
                      <div className="dp-ach-cat" key={item.name}>
                        <div className="dp-ach-cat-head">
                          <span className="dp-ach-cat-icon"><Icon name={item.icon} size={19} /></span>
                          <strong>{item.name}</strong>
                        </div>
                        <h3>{Math.round(item.progress)}%</h3>
                        <ProgressBar value={item.progress} />
                        <dl>
                          <div><dt>Realisasi</dt><dd>{amountText(item.amount)} {item.name === "Fisik" ? "km" : "kegiatan"}</dd></div>
                          <div><dt>Target</dt><dd>{item.target} {item.name === "Fisik" ? "km" : "kegiatan"}</dd></div>
                          <div><dt>Kegiatan</dt><dd>{item.verifiedCount}</dd></div>
                        </dl>
                      </div>
                    ))}
                  </div>
                  <p className="dp-ach-subtitle">
                    Hanya kegiatan Verified yang dihitung. Realisasi asli tidak dibatasi,
                    sedangkan persentase tiap kategori maksimal 100%.
                  </p>

                  <div className="dp-buttons dp-no-print">
                    {canInputOwnData && (
                      <button
                        type="button"
                        className="dp-button"
                        onClick={() => openOwnInput("achievement")}
                        disabled={Boolean(openingInput)}
                      >
                        <Icon name="trophy" size={17} />
                        Input Achievement
                      </button>
                    )}
                    <button
                      type="button"
                      className="dp-button secondary"
                      onClick={() => setAchievementHistory((old) => !old)}
                      aria-expanded={achievementHistory}
                    >
                      {achievementHistory ? "Tutup Riwayat" : "Lihat Riwayat"}
                    </button>
                    <button
                      type="button"
                      className="dp-button secondary"
                      onClick={() => navigatePage("monitoring")}
                    >
                      Rekap Mingguan
                    </button>
                  </div>

                  {achievementHistory && (
                    <div className="dp-detail-stack">
                      <AchievementHistory
                        key={`achievement-${program.id}-${selectedWeek}`}
                        records={achievementPeriodRecords}
                        types={weeklyData.types}
                      />
                    </div>
                  )}
                </section>
              )}

              {/* ======================================
                  SATU MENU INPUT KEGIATAN: SEMUA JENIS INPUT
                  ====================================== */}
              {page === "input-kegiatan" && (
                <section className="dp-panel">
                  <div className="dp-section-head">
                    <div>
                      <h2>Input Kegiatan Saya</h2>
                      <p className="dp-ach-subtitle">
                        Pilih jenis input. Nilai Post-Test dari Google Forms tidak perlu diinput ulang.
                      </p>
                    </div>
                  </div>
                  {canInputOwnData ? (
                    <div className="final-input-groups"><p className="dp-muted">Achievement: {weeklyData.achievements.filter(r=>normalize(r.status)==="verified").length} terverifikasi · {weeklyData.achievements.filter(r=>normalize(r.status)==="pending").length} menunggu</p>{[["Aktivitas & Penilaian",INPUT_MENUS.slice(0,4)],["Lisensi & Kompetensi",INPUT_MENUS.slice(4)]].map(([label,items])=><section key={label}><h3>{label}</h3><div className="new-input-grid dp-no-print">{items.map(item=>{const desc={achievement:"Catat kegiatan fisik, training, sosialisasi, coaching, orientasi dan hazard.",posttest:"Input manual nilai sesuai arahan Mentor. Google Forms tidak perlu diulang.",praktik:"Catat hasil praktik dan evaluasi keterampilan.",samapta:"Catat hasil tes kesamaptaan jasmani.",lisensi:"SIMPER, KIMPER dan Permit Gudang Handak.",kompetensi:"Catat sembilan jenis kompetensi peserta."};return <article className="new-input" key={item.id}><i><Icon name={item.icon} size={26}/></i><h2>{item.label}</h2><p>{desc[item.id]}</p><button className="dp-button full" disabled={Boolean(openingInput)} onClick={()=>openOwnInput(item.id)}>Input Sekarang <Icon name="arrow"/></button></article>})}</div></section>)}</div>
                  ) : (
                    <EmptyState>Input kegiatan hanya untuk akun peserta dengan program aktif.</EmptyState>
                  )}
                </section>
              )}

              {/* ======================================
                  INPUT ACHIEVEMENT — FORM ASLI DIPINDAH UTUH
                  Tidak mengubah proses upload, insert, atau verifikasi.
                  ====================================== */}

              {page === "input-achievement" && (
                <section className="dp-panel">
                  <div className="dp-section-head">
                    <div>
                      <h2>Input Achievement Saya</h2>
                      <p className="dp-ach-subtitle">Isi kegiatan baru dan unggah bukti dokumentasi.</p>
                    </div>
                    <button type="button" className="dp-button secondary dp-no-print"
                      onClick={() => navigatePage("achievement")}>
                      Lihat Achievement OJT
                    </button>
                  </div>
                  {canInputOwnData && (
                    <form className="dp-self-form achievement-redesign dp-no-print" onSubmit={saveOwnAchievement}>
                      <h3>Input Achievement Saya</h3>
                      <p>Isi kegiatan sendiri. Data baru berstatus Pending hingga diverifikasi Mentor.</p>
                      <div className="achievement-categories" role="group" aria-label="Kategori kegiatan">
                        {ownAvailableTypes.map(type => <button type="button" key={type.code} aria-pressed={ownSelectedType?.code === type.code} className={ownSelectedType?.code === type.code ? "chosen" : ""} onClick={()=>setOwnCategory(type.code)}><Icon name="trophy" size={22}/>{type.name}</button>)}
                      </div>
                      <label>Tanggal Pelaksanaan<input type="date" required value={ownDate} onChange={event=>setOwnDate(event.target.value)}/></label>
                      {normalizeType(ownSelectedType?.name) === "fisik" && (
                        <div className="achievement-distance">
                          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:12}}>
                            <label>Jarak Fisik (km)
                              <input type="number" min="0" max="100" step="1" required value={ownDistance} onChange={(event) => setOwnDistance(event.target.value)} placeholder="Contoh: 3" />
                            </label>
                            <label>Tambahan Jarak (0–999 m)
                              <input type="number" min="0" max="999" step="1" value={ownMeters} onChange={(event) => setOwnMeters(event.target.value)} placeholder="Contoh: 250" />
                            </label>
                          </div>
                          <div className="achievement-total"><span>Total Jarak</span><strong>{(Number(ownDistance || 0) + Number(ownMeters || 0) / 1000).toLocaleString("id-ID",{minimumFractionDigits:3,maximumFractionDigits:3})} km</strong></div>
                        </div>
                      )}
                      <label>
                        Deskripsi Kegiatan
                        <textarea required rows={3} value={ownDescription} onChange={(event) => setOwnDescription(event.target.value)} placeholder="Jelaskan kegiatan yang telah dilakukan..." />
                      </label>
                      <label>
                        Foto / Dokumen Pendukung (maksimal 5 MB)
                        <input ref={ownFileInputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setOwnFile(event.target.files?.[0] || null)} />
                      </label>
                      <div className="achievement-actions"><button type="button" className="dp-button secondary" onClick={()=>navigatePage("input-kegiatan")} disabled={ownSaving}>Kembali</button><button type="submit" className="dp-button" disabled={ownSaving}>
                        {ownSaving ? "Menyimpan..." : "Kirim Achievement Saya"}
                      </button></div>
                      {ownMessage && <div className="dp-alert" role="status">{ownMessage}</div>}
                    </form>
                  )}
                </section>
              )}

              {/* ======================================
                  INPUT POST-TEST MANUAL — OPSIONAL ATAS ARAHAN MENTOR
                  Link ujian tetap berada di Jadwal Kegiatan.
                  ====================================== */}
              {page === "input-posttest" && (
                <section className="dp-panel">
                  <div className="dp-section-head">
                    <div>
                      <h2>Input Post-Test Saya</h2>
                      <p className="dp-ach-subtitle">
                        Gunakan formulir ini hanya jika Mentor meminta input manual.
                        Nilai dari Google Forms yang sudah tersinkron tidak perlu diinput ulang.
                        Jika baru selesai ujian, tunggu sinkronisasi sebelum mengajukan nilai manual.
                      </p>
                    </div>
                  </div>
                  <div className="dp-buttons dp-no-print">
                    <button type="button" className="dp-button secondary"
                      onClick={() => navigatePage("jadwal")}>
                      <Icon name="calendar" size={16} /> Kerjakan Soal di Jadwal Kegiatan
                    </button>
                    <button type="button" className="dp-button secondary"
                      onClick={() => { setResultTab("posttest"); navigatePage("hasil"); }}>
                      Lihat Hasil Post-Test
                    </button>
                  </div>
                  {canInputOwnData ? (
                    <form className="dp-self-form dp-no-print" onSubmit={submitManualPostTest}>
                      <h3>Pengajuan Nilai Post-Test</h3>
                      <p>
                        Pengajuan manual tidak langsung menjadi nilai resmi.
                        Status Pending sampai diverifikasi Admin.
                      </p>
                      <div className="dp-self-grid">
                        <label>
                          Tanggal Pelaksanaan
                          <input type="date" value={manualTestDate} required
                            onChange={(event) => setManualTestDate(event.target.value)} />
                        </label>
                        <label>
                          Materi Post-Test
                          <select value={manualTestMaterial} required
                            onChange={(event) => setManualTestMaterial(event.target.value)}>
                            <option value="">-- Pilih Materi --</option>
                            {POST_TEST_MATERIALS.map((material) => (
                              <option key={material} value={material}>{material}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <label>
                        Nilai Post-Test (0–100)
                        <input type="number" min="0" max="100" step="0.01" required
                          placeholder="Contoh: 85" value={manualTestScore}
                          onChange={(event) => setManualTestScore(event.target.value)} />
                      </label>
                      <label>
                        Catatan (opsional)
                        <textarea rows={3} value={manualTestNotes}
                          placeholder="Catatan pengajuan dari Mentor..."
                          onChange={(event) => setManualTestNotes(event.target.value)} />
                      </label>
                      <label>
                        Dokumentasi Post-Test (wajib, maksimal 5 MB)
                        <input
                          ref={manualTestFileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          required
                          disabled={manualTestSaving}
                          onChange={(event) => setManualTestFile(event.target.files?.[0] || null)}
                        />
                        <small>JPG, PNG, WEBP, atau PDF; wajib untuk input nilai manual.</small>
                      </label>
                      <label className="dp-manual-consent">
                        <input type="checkbox" checked={manualTestAuthorized}
                          onChange={(event) => setManualTestAuthorized(event.target.checked)} />
                        <span>Saya mengisi nilai secara manual atas arahan Mentor dan memastikan belum ada nilai untuk materi serta tanggal yang sama.</span>
                      </label>
                      <button type="submit" className="dp-button"
                        disabled={manualTestSaving}>
                        {manualTestSaving ? "Mengirim..." : "Kirim Nilai untuk Verifikasi Admin"}
                      </button>
                      {manualTestError && <div className="dp-alert error" role="alert">{manualTestError}</div>}
                      {manualTestMessage && <div className="dp-alert" role="status">{manualTestMessage}</div>}
                    </form>
                  ) : (
                    <EmptyState>Pengajuan manual hanya tersedia untuk Peserta OJT aktif.</EmptyState>
                  )}
                </section>
              )}

              {/* ======================================
                  HASIL POST-TEST & PRAKTIK
                  ====================================== */}

              {["hasil","rapor"].includes(page) && <div className="new-tabs"><button className={page==="hasil"&&resultTab==="posttest"?"selected":""} onClick={()=>{setResultTab("posttest");navigatePage("hasil")}}>Hasil Post-Test</button><button className={page==="hasil"&&resultTab==="praktik"?"selected":""} onClick={()=>{setResultTab("praktik");navigatePage("hasil")}}>Hasil Praktik</button><button className={page==="rapor"?"selected":""} onClick={()=>navigatePage("rapor")}>Rapor & Evaluasi</button></div>}
              {page === "hasil" && (
                <section className="dp-panel">
                  <div className="dp-section-head">
                    <h2>
                      Hasil Penilaian
                    </h2>

                    <div className="dp-tabs">
                      <button
                        type="button"
                        className={
                          resultTab === "posttest"
                            ? "selected"
                            : ""
                        }
                        onClick={() =>
                          setResultTab(
                            "posttest"
                          )
                        }
                      >
                        Post-Test
                      </button>

                      <button
                        type="button"
                        className={
                          resultTab === "praktik"
                            ? "selected"
                            : ""
                        }
                        onClick={() =>
                          setResultTab(
                            "praktik"
                          )
                        }
                      >
                        Praktik
                      </button>
                    </div>
                  </div>

                  <p className="dp-muted">Input nilai melalui menu Input Kegiatan.</p>

                  <div className="dp-stat-grid two">
                    <Stat
                      label="Rata-rata Seluruh Nilai"
                      value={scoreText(
                        overallScore
                      )}
                    />

                    <Stat
                      label="Penilaian Tercatat"
                      value={
                        allScores.length
                      }
                    />
                  </div>

                  <ScoreTable
                    records={
                      resultTab ===
                      "posttest"
                        ? weeklyData.postTests
                        : weeklyData.practices
                    }
                    practice={
                      resultTab ===
                      "praktik"
                    }
                  />
                </section>
              )}

              {/* ======================================
                  SIMPER
                  ====================================== */}

              {["input-lisensi","input-kompetensi"].includes(page) && (canInputOwnData ? <CredentialForm key={`${program.id}-${page}`} kind={page.slice(6)} program={program} profile={profile} account={account} onBack={()=>navigatePage("input-kegiatan")} onDone={()=>{setCredentialTab(page.slice(6));setCredentialNotice("Pengajuan berhasil disimpan. Menunggu verifikasi.");navigatePage("simper");}}/> : <EmptyState>Input hanya untuk peserta aktif.</EmptyState>)}
              {page === "simper" && <CredentialOverview key={program.id} program={program} canInput={canInputOwnData} onInput={openOwnInput} notice={credentialNotice} refreshVersion={credentialRefresh} initialTab={credentialTab}/>}

              {page === "simper" && (
                <div className="credential-bottom"><section className="dp-panel">
                  <div className="dp-section-head">
                    <h2>
                      Status SIMPER
                    </h2>

                    <strong className="dp-total">
                      {progress.simper}%
                    </strong>
                  </div>

                  <ProgressBar
                    value={
                      progress.simper
                    }
                  />

                  <div className="dp-profile-rows">
                    <div>
                      <span>
                        Persyaratan Terpenuhi
                      </span>

                      <strong>
                        {progress.simperCompleted}
                        /3
                      </strong>
                    </div>

                    <div>
                      <span>
                        Penerbitan
                      </span>

                      <strong>
                        {progress.simperIssued
                          ? "Sudah Terbit"
                          : "Belum Terbit"}
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="dp-button full"
                    onClick={() =>
                      openFeature(
                        `/simper/${program.id}`
                      )
                    }
                  >
                    Detail SIMPER

                    <Icon
                      name="arrow"
                      size={16}
                    />
                  </button>
                </section><section className="dp-panel credential-info"><h2>Informasi</h2><p><Icon name="shield" size={19}/> Gunakan dokumen lisensi atau sertifikat asli sebagai bukti.</p><p><Icon name="calendar" size={19}/> Isi Expired Date sesuai tanggal pada dokumen asli.</p><p><Icon name="file" size={19}/> Pantau hasil verifikasi melalui Kartu Digital.</p></section></div>
              )}

              {/* ======================================
                  RAPOR & EVALUASI
                  ====================================== */}

              {page === "rapor" && (
                <>
                  <div className="dp-tabs dp-report-tabs dp-no-print">
                    <button
                      type="button"
                      className={
                        reportTab ===
                        "evaluasi"
                          ? "selected"
                          : ""
                      }
                      onClick={() =>
                        setReportTab(
                          "evaluasi"
                        )
                      }
                    >
                      Evaluasi Mingguan
                    </button>

                    <button
                      type="button"
                      className={
                        reportTab ===
                        "rapor"
                          ? "selected"
                          : ""
                      }
                      onClick={() =>
                        setReportTab(
                          "rapor"
                        )
                      }
                    >
                      Rapor OJT
                    </button>
                  </div>

                  {reportTab ===
                  "evaluasi" ? (
                    renderWeeklyReport()
                  ) : (
                    <section className="dp-panel">
                      <h2>
                        Rapor OJT
                      </h2>

                      <div className="dp-stat-grid four">
                        <Stat
                          label="Achievement"
                          value={`${progress.achievement}%`}
                        />

                        <Stat
                          label="Minggu Beraktivitas"
                          value={`${progress.activityWeeks}/25`}
                        />

                        <Stat
                          label="SIMPER"
                          value={`${progress.simper}%`}
                        />

                        <Stat
                          label="Rata-rata Nilai"
                          value={scoreText(
                            overallScore
                          )}
                        />
                      </div>

                      <button
                        type="button"
                        className="dp-button full"
                        onClick={() =>
                          openFeature(
                            `/laporan/${program.id}`
                          )
                        }
                      >
                        Buka Rapor OJT

                        <Icon
                          name="arrow"
                          size={16}
                        />
                      </button>
                    </section>
                  )}

                  <div className="dp-buttons dp-no-print">
                    <button
                      type="button"
                      className="dp-button secondary"
                      onClick={() =>
                        openFeature(
                          `/analisis/${program.id}`
                        )
                      }
                    >
                      Grafik Perkembangan
                    </button>

                    <button
                      type="button"
                      className="dp-button secondary"
                      onClick={() =>
                        openFeature(
                          `/evaluasi/${program.id}`
                        )
                      }
                    >
                      Evaluasi Kesiapan
                    </button>
                  </div>
                </>
              )}

              {/* ======================================
                  PROFIL
                  ====================================== */}

              {page === "profil" && (
                <section className="dp-panel">
                  <div className="dp-profile-heading">
                    <span className="dp-avatar large">
                      {initials(
                        participantName
                      )}
                    </span>

                    <div>
                      <h2>
                        {participantName}
                      </h2>

                      <p className="dp-muted">
                        {isAdmin
                          ? "Tinjauan Peserta"
                          : "Peserta OJT"}
                      </p>
                    </div>
                  </div>

                  <div className="dp-profile-rows">
                    {[
                      [
                        "Departemen",
                        profile.department || "—",
                      ],
                      [
                        "Site Penempatan",
                        program.site || "—",
                      ],
                      [
                        "Periode OJT",
                        `${formatDate(
                          program.start_date
                        )} – ${formatDate(
                          program.end_date
                        )}`,
                      ],
                      [
                        "Status Program",
                        getStatusInfo(
                          access
                        ),
                      ],
                      [
                        "Email Akun Login",
                        isAdmin
                          ? "Tidak ditampilkan dalam preview"
                          : account?.email || "—",
                      ],
                    ].map(
                      ([label, value]) => (
                        <div key={label}>
                          <span>
                            {label}
                          </span>

                          <strong>
                            {value}
                          </strong>
                        </div>
                      )
                    )}
                  </div>
                </section>
              )}
            </>
          )}

          <footer className="dp-footer">
            OJT MineTrack v2.0 · Emergency Response Group · PT Berau Coal
          </footer>
        </main>
      </div>
    </div>
  );
}

// ======================================================
// CSS
// Prefix dp- menghindari benturan dengan halaman detail.
// ======================================================

const dashboardCSS = `
.achievement-redesign{padding:24px;gap:20px;border:1px solid #b89a48}.achievement-categories{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.achievement-categories button{display:flex;align-items:center;gap:10px;padding:14px;border:1px solid var(--dp-border);border-radius:10px;background:var(--dp-surface);color:var(--dp-text);font-weight:700;text-align:left}.achievement-categories button svg{color:#d7ad45}.achievement-categories button.chosen{background:#08794f;color:white;border-color:#56e6a1}.achievement-distance{display:grid;gap:16px;padding:18px;border:1px solid #b89a48;border-radius:12px}.achievement-total{display:flex;align-items:center;justify-content:space-between;gap:12px;background:var(--dp-surface);padding:16px;border-radius:10px}.achievement-total strong{font-size:26px;color:var(--dp-accent)}.achievement-actions{display:flex;justify-content:flex-end;gap:12px;flex-wrap:wrap}.achievement-redesign input[type=file]{padding:20px;border-style:dashed}.achievement-redesign textarea{min-height:100px}@media(max-width:650px){.achievement-categories{grid-template-columns:repeat(2,minmax(0,1fr))}.achievement-redesign{padding:14px}}

  .dp-app {
    color-scheme: light;
    --dp-bg: #f2f7fb;
    --dp-surface: #ffffff;
    --dp-soft: #f5faf7;
    --dp-text: #14283a;
    --dp-muted: #5d7281;
    --dp-border: #dce7eb;
    --dp-accent: #087947;
    --dp-tint: #e7f8ef;
    --dp-green: #07572d;
    --dp-topbar: #003e35;
    --dp-shadow: 0 5px 20px rgba(20,59,58,.05);
    --dp-error-bg: #fff0f0;
    --dp-error-border: #efbfc4;
    --dp-error-text: #a02635;
    --dp-orange-bg: #fff1df;
    --dp-orange-text: #915500;
  }

  html[data-theme="dark"] .dp-app {
    color-scheme: dark;
    --dp-bg: #0d171b;
    --dp-surface: #17272b;
    --dp-soft: #203438;
    --dp-text: #edf8f4;
    --dp-muted: #a5bbb8;
    --dp-border: #30484b;
    --dp-accent: #83edb8;
    --dp-tint: #203b35;
    --dp-green: #8ff0bb;
    --dp-topbar: #081f1d;
    --dp-shadow: 0 5px 20px rgba(0,0,0,.18);
    --dp-error-bg: #42242c;
    --dp-error-border: #7a414c;
    --dp-error-text: #ffc3cb;
    --dp-orange-bg: #49371f;
    --dp-orange-text: #ffd6a2;
  }

  .dp-app,
  .dp-app * {
    box-sizing: border-box;
  }

  .dp-app {
    min-height: 100vh;
    background: var(--dp-bg);
    color: var(--dp-text);
    font-family: Arial, Helvetica, sans-serif;
    line-height: 1.5;
  }

  /* Achievement OJT dipisahkan dari form Input Achievement. */
  .dp-ach-subtitle { margin: 5px 0 14px; color: var(--dp-muted); font-size: 12px; line-height: 1.6; }
  .dp-ach-overview { background: var(--dp-tint); border: 1px solid var(--dp-border); border-radius: 13px; padding: 16px; margin: 12px 0 16px; }
  .dp-ach-period { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
  .dp-ach-eyebrow { font-size: 11px; color: var(--dp-accent); font-weight: 800; }
  .dp-ach-period h3 { margin: 3px 0; font-size: 22px; color: var(--dp-text); }
  .dp-ach-period small, .dp-ach-note { color: var(--dp-muted); font-size: 11px; }
  .dp-ach-overview-metrics { display: grid; grid-template-columns: 166px repeat(3,minmax(0,1fr)); gap: 12px; align-items: stretch; }
  .dp-ach-donut { width: 150px; height: 150px; max-width: 100%; border-radius: 50%; background: conic-gradient(#16bd83 0 var(--dp-ach-value), var(--dp-border) var(--dp-ach-value) 100%); display: grid; place-items: center; position: relative; margin: auto; }
  .dp-ach-donut::before { content: ""; position: absolute; inset: 13px; border-radius: 50%; background: var(--dp-surface); }
  .dp-ach-donut-label { position: relative; z-index: 1; text-align: center; }
  .dp-ach-donut-label strong { display: block; color: var(--dp-text); font-size: 25px; }
  .dp-ach-donut-label small { display: block; max-width: 90px; color: var(--dp-muted); font-size: 10px; line-height: 1.3; margin: auto; }
  .dp-ach-kpi { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 6px; border-radius: 12px; min-height: 144px; padding: 13px; text-align: center; }
  .dp-ach-kpi.verified { background: #146a4e; color: #effff8; }
  .dp-ach-kpi.pending { background: #6c4e1f; color: #ffefd3; }
  .dp-ach-kpi.categories { background: #214967; color: #e8f6ff; }
  .dp-ach-kpi strong { font-size: 25px; line-height: 1.15; }
  .dp-ach-kpi span { font-size: 11px; line-height: 1.35; }
  .dp-ach-six-grid { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: 10px; margin: 12px 0; }
  .dp-ach-cat { min-width: 0; border: 1px solid var(--dp-border); border-radius: 12px; padding: 13px; background: var(--dp-soft); }
  .dp-ach-cat-head { display: flex; align-items: center; gap: 8px; min-height: 40px; }
  .dp-ach-cat-icon { display: grid; place-items: center; flex-shrink: 0; width: 31px; height: 31px; border-radius: 8px; color: var(--dp-accent); background: var(--dp-tint); }
  .dp-ach-cat-head strong { font-size: 11px; overflow-wrap: anywhere; }
  .dp-ach-cat h3 { margin: 9px 0 5px; font-size: 23px; color: var(--dp-text); }
  .dp-ach-cat dl { margin: 13px 0 0; display: grid; gap: 6px; }
  .dp-ach-cat dl div { display: flex; justify-content: space-between; gap: 4px; font-size: 10px; }
  .dp-ach-cat dt { color: var(--dp-muted); }
  .dp-ach-cat dd { margin: 0; text-align: right; font-weight: 800; color: var(--dp-text); }
  @media (max-width: 1320px) { .dp-ach-six-grid { grid-template-columns: repeat(3,minmax(0,1fr)); } }
  @media (max-width: 700px) { .dp-ach-overview-metrics { grid-template-columns: repeat(3,minmax(0,1fr)); } .dp-ach-donut { grid-column: 1 / -1; } .dp-ach-kpi { min-height: 115px; } .dp-ach-six-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } }
  @media (max-width: 410px) { .dp-ach-kpi { padding: 9px 5px; } .dp-ach-kpi strong { font-size: 21px; } .dp-ach-kpi span { font-size: 10px; } }

  .dp-self-form { display: flex; flex-direction: column; gap: 12px; margin: 16px 0 20px; background: var(--dp-soft); border: 1px solid var(--dp-border); border-radius: 12px; padding: 16px; }
  .dp-self-form h3 { margin: 0; }
  .dp-self-form p { margin: 0; color: var(--dp-muted); font-size: 12px; }
  .dp-self-form label { display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: bold; }
  .dp-self-form input, .dp-self-form textarea, .dp-self-form select { width: 100%; border: 1px solid var(--dp-border); background: var(--dp-surface); color: var(--dp-text); border-radius: 8px; padding: 10px 12px; font: inherit; }
  .dp-self-form input[type="file"] { font-size: 12px; }
  .dp-self-form .dp-manual-consent { display:flex; flex-direction:row; align-items:flex-start; gap:10px; line-height:1.5; font-weight:normal; }
  .dp-self-form .dp-manual-consent input[type="checkbox"] { width:16px; min-width:16px; height:16px; margin:2px 0 0; padding:0; }
  .dp-self-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; }
  @media (max-width: 600px) { .dp-self-grid { grid-template-columns: 1fr; } }
  .dp-input-panel { margin-bottom: 18px; }
  .dp-input-subtitle { margin: 5px 0 0; color: var(--dp-muted); font-size: 12px; }
  .dp-input-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .dp-input-card { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--dp-soft); color: var(--dp-text); border: 1px solid var(--dp-border); border-radius: 12px; min-height: 72px; padding: 12px; font-weight: 700; text-align: left; }
  .dp-input-card:hover:not(:disabled) { border-color: var(--dp-accent); background: var(--dp-tint); }
  .dp-input-card > span { flex: 1; }
  .dp-input-shortcut { margin: 16px 0; }
  @media (max-width: 1000px) { .dp-input-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 520px) { .dp-input-grid { grid-template-columns: 1fr; } }

  .dp-app button,
  .dp-app select {
    font-family: inherit;
  }

  .dp-app button {
    cursor: pointer;
    touch-action: manipulation;
  }

  .dp-app button:disabled {
    opacity: .55;
    cursor: not-allowed;
  }

  .dp-app button:focus-visible,
  .dp-app select:focus-visible,
  .dp-app summary:focus-visible {
    outline: 3px solid #48bca2;
    outline-offset: 3px;
  }

  .dp-app select {
    background: var(--dp-surface);
    color: var(--dp-text);
    border: 1px solid var(--dp-border);
    border-radius: 9px;
    padding: 10px;
    min-height: 40px;
    font-size: 12px;
  }

  .dp-app select option {
    background: var(--dp-surface);
    color: var(--dp-text);
  }

  .dp-app h2,
  .dp-app h3 {
    color: var(--dp-text);
  }

  .dp-topbar {
    position: sticky;
    top: 0;
    z-index: 60;
    min-height: 64px;
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 12px 24px;
    background: var(--dp-topbar);
    color: #ffffff;
  }

  .dp-brand {
    border: 0;
    background: transparent;
    color: #ffffff;
    font-size: 20px;
    font-weight: 900;
    white-space: nowrap;
  }

  .dp-brand span {
    color: #59dfa0;
  }

  .dp-brand small {
    font-size: 10px;
    color: #d7eee3;
  }

  .dp-top-description {
    border-left: 1px solid #ffffff44;
    padding-left: 17px;
    font-size: 12px;
    color: #cfe8de;
  }

  .dp-user {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .dp-user > div {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .dp-user strong,
  .dp-user small {
    display: block;
  }

  .dp-user strong {
    font-size: 12px;
  }

  .dp-user small {
    font-size: 10px;
    color: #cce9d9;
    margin-top: 3px;
  }

  .dp-avatar {
    width: 37px;
    height: 37px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: #d8f6e6;
    color: #075b43;
    font-weight: 900;
  }

  .dp-avatar.large {
    width: 60px;
    height: 60px;
    font-size: 22px;
  }

  .dp-mobile-trigger {
    display: none;
  }

  .dp-layout {
    display: flex;
    min-height: calc(100vh - 64px);
  }

  .dp-sidebar {
    position: sticky;
    top: 64px;
    align-self: flex-start;
    width: 250px;
    height: calc(100vh - 64px);
    flex-shrink: 0;
    overflow-y: auto;
    background: linear-gradient(
      165deg,
      #004d3f,
      #00352f 55%,
      #002a27
    );
    color: #ffffff;
    padding: 24px 14px;
    z-index: 50;
  }

  html[data-theme="dark"] .dp-sidebar {
    background: linear-gradient(
      165deg,
      #092c28,
      #081f1d 55%,
      #061614
    );
  }

  .dp-sidebar-brand {
    text-align: center;
    padding: 0 6px 22px;
    border-bottom: 1px solid #ffffff29;
  }

  .dp-sidebar-brand > div {
    font-size: 42px;
  }

  .dp-sidebar-brand > strong {
    font-size: 21px;
    white-space: nowrap;
  }

  .dp-sidebar-brand > strong span {
    color: #f4d45e;
  }

  .dp-sidebar-brand > strong small {
    font-size: 9px;
  }

  .dp-sidebar-brand p {
    font-size: 11px;
    color: #c9e9dd;
  }

  .dp-menu-label {
    display: block;
    margin: 24px 12px 12px;
    color: #b9d8cc;
    font-size: 10px;
    letter-spacing: 1px;
    font-weight: 800;
  }

  .dp-sidebar nav {
    display: grid;
    gap: 6px;
  }

  .dp-menu {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 44px;
    padding: 11px 12px;
    border: 0;
    border-radius: 9px;
    background: transparent;
    color: #f1fff9;
    text-align: left;
    font-size: 12px;
    font-weight: 700;
  }

  .dp-menu svg {
    flex-shrink: 0;
  }

  .dp-menu.active {
    background: #078b59;
  }

  .dp-sidebar-bottom {
    border-top: 1px solid #ffffff2d;
    margin-top: 25px;
    padding-top: 16px;
  }

  .dp-overlay {
    display: none;
  }

  .dp-main {
    min-width: 0;
    flex: 1;
    width: 100%;
    max-width: 1600px;
    margin: 0 auto;
    padding: 23px;
  }

  .dp-page-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 18px;
  }

  .dp-page-heading > div:first-child {
    min-width: 0;
  }

  .dp-page-heading h1 {
    margin: 0;
    color: var(--dp-text);
    font-size: 26px;
    line-height: 1.3;
  }

  .dp-page-heading p {
    margin: 6px 0 0;
    color: var(--dp-muted);
    font-size: 12px;
    overflow-wrap: anywhere;
  }

  .dp-buttons {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 9px;
  }

  .dp-small-button,
  .dp-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 40px;
    border: 1px solid var(--dp-border);
    border-radius: 9px;
    background: var(--dp-surface);
    color: var(--dp-accent);
    padding: 10px 13px;
    font-size: 12px;
    font-weight: 800;
  }

  .dp-small-button {
    font-size: 11px;
  }

  .dp-button {
    background: #078653;
    color: #ffffff;
    border-color: #078653;
  }

  .dp-button.secondary {
    background: var(--dp-tint);
    color: var(--dp-accent);
    border-color: var(--dp-border);
  }

  .dp-button.full {
    width: 100%;
    margin-top: 16px;
  }

  .dp-admin-preview {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    padding: 14px;
    margin-bottom: 18px;
    border: 1px solid var(--dp-border);
    border-radius: 12px;
    background: var(--dp-tint);
  }

  .dp-admin-preview label {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--dp-green);
    font-size: 12px;
    font-weight: 800;
  }

  .dp-admin-preview select {
    flex: 1;
    min-width: 180px;
    max-width: 100%;
  }

  .dp-alert {
    padding: 14px;
    margin-bottom: 15px;
    border: 1px solid var(--dp-border);
    border-radius: 10px;
    background: var(--dp-tint);
    color: var(--dp-green);
    font-size: 12px;
  }

  .dp-alert.error {
    background: var(--dp-error-bg);
    border-color: var(--dp-error-border);
    color: var(--dp-error-text);
    overflow-wrap: anywhere;
  }

  .dp-panel {
    min-width: 0;
    padding: 21px;
    margin-bottom: 17px;
    border: 1px solid var(--dp-border);
    border-radius: 14px;
    background: var(--dp-surface);
    box-shadow: var(--dp-shadow);
  }

  .dp-panel > h2 {
    margin: 0 0 15px;
    font-size: 20px;
  }

  .dp-section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;
  }

  .dp-section-head h2 {
    margin: 0;
    font-size: 19px;
  }

  .dp-hero {
    padding: 26px;
    margin-bottom: 17px;
    border-radius: 14px;
    background-size: cover;
    background-position: center;
    color: #ffffff;
  }

  .dp-hero > small {
    color: #f1cf77;
    font-size: 10px;
    font-weight: 800;
  }

  .dp-hero h2 {
    color: #ffffff;
    font-size: 27px;
    margin: 12px 0 6px;
    overflow-wrap: anywhere;
  }

  .dp-hero p {
    color: #d6ece1;
    font-size: 13px;
    margin: 0 0 14px;
  }

  .dp-hero > span {
    color: #e0f4e8;
    font-size: 12px;
  }

  .dp-stat-grid {
    display: grid;
    grid-template-columns:
      repeat(3,minmax(0,1fr));
    gap: 12px;
    margin: 0 0 17px;
  }

  .dp-stat-grid.two {
    grid-template-columns:
      repeat(2,minmax(0,1fr));
  }

  .dp-stat-grid.four {
    grid-template-columns:
      repeat(4,minmax(0,1fr));
  }

  .dp-stat {
    min-width: 0;
    padding: 16px;
    background: var(--dp-soft);
    border: 1px solid var(--dp-border);
    border-radius: 11px;
  }

  .dp-stat small {
    display: block;
    color: var(--dp-muted);
    font-size: 11px;
  }

  .dp-stat strong {
    display: block;
    margin-top: 8px;
    color: var(--dp-green);
    font-size: 23px;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .dp-columns {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 17px;
  }

  .dp-week-nav {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .dp-week-nav button {
    min-width: 36px;
    height: 40px;
    display: grid;
    place-items: center;
    border: 1px solid var(--dp-border);
    border-radius: 8px;
    background: var(--dp-surface);
    color: var(--dp-accent);
  }

  .dp-week-nav select {
    max-width: 210px;
    font-weight: 700;
  }

  .dp-week-info {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 14px;
    margin-bottom: 15px;
    border-radius: 10px;
    background: var(--dp-tint);
  }

  .dp-week-info strong {
    color: var(--dp-green);
    font-size: 18px;
  }

  .dp-week-info span {
    color: var(--dp-muted);
    font-size: 12px;
  }

  .dp-progress {
    width: 100%;
    height: 8px;
    margin-top: 8px;
    overflow: hidden;
    border-radius: 20px;
    background: var(--dp-border);
  }

  .dp-progress > span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: #0b9c64;
  }

  html[data-theme="dark"] .dp-progress > span {
    background: #43d499;
  }

  .dp-progress-cell {
    min-width: 110px;
  }

  .dp-category-grid {
    display: grid;
    grid-template-columns:
      repeat(3,minmax(0,1fr));
    gap: 10px;
    margin: 16px 0;
  }

  .dp-category {
    min-width: 0;
    padding: 14px;
    border: 1px solid var(--dp-border);
    border-radius: 11px;
  }

  .dp-category-title {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--dp-accent);
  }

  .dp-category-title svg {
    flex-shrink: 0;
  }

  .dp-category-title strong {
    font-size: 11px;
    color: var(--dp-text);
  }

  .dp-category h3 {
    color: var(--dp-green);
    font-size: 25px;
    margin: 10px 0;
  }

  .dp-category > small {
    display: block;
    color: var(--dp-muted);
    margin-top: 9px;
    font-size: 10px;
  }

  .dp-total {
    color: var(--dp-green);
    font-size: 29px;
  }

  .dp-subheading {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    margin-top: 20px;
  }

  .dp-subheading h3 {
    font-size: 14px;
    margin: 0;
  }

  .dp-text-button {
    padding: 6px;
    border: 0;
    background: transparent;
    color: var(--dp-accent);
    font-size: 12px;
    font-weight: 800;
  }

  .dp-activity {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    border-bottom: 1px solid var(--dp-border);
    padding: 15px 0;
  }

  .dp-activity:last-of-type {
    border-bottom: 0;
  }

  .dp-activity-icon {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 40px;
    height: 40px;
    background: var(--dp-tint);
    color: var(--dp-accent);
    border-radius: 10px;
  }

  .dp-activity > div {
    min-width: 0;
  }

  .dp-activity strong {
    display: block;
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .dp-activity small {
    display: block;
    color: var(--dp-muted);
    font-size: 11px;
    margin-top: 5px;
  }

  .dp-posttest-box {
    margin-top: 11px;
    padding: 13px;
    background: var(--dp-tint);
    border: 1px solid var(--dp-border);
    border-radius: 10px;
  }
  .dp-posttest-box > strong { font-size: 12px; }
  .dp-posttest-note {
    color: var(--dp-muted);
    font-size: 11px;
    line-height: 1.6;
    margin: 8px 0;
  }
  .dp-posttest-credentials {
    display: flex;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 10px;
  }
  .dp-posttest-pass {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 12px;
  }
  .dp-posttest-pass code {
    background: var(--dp-surface);
    border: 1px solid var(--dp-border);
    color: var(--dp-text);
    border-radius: 7px;
    padding: 10px;
    user-select: text;
    overflow-wrap: anywhere;
  }
  .dp-posttest-error {
    font-size: 11px;
    color: #c83e49;
  }

  .dp-schedule-detail {
    margin-top: 6px;
    font-size: 11px;
    color: var(--dp-muted);
  }

  .dp-schedule-detail summary {
    width: fit-content;
    cursor: pointer;
    color: var(--dp-accent);
  }

  .dp-schedule-detail p {
    margin: 7px 0 0;
    line-height: 1.7;
  }

  .dp-table-wrap {
    width: 100%;
    overflow-x: auto;
  }

  .dp-table {
    width: 100%;
    min-width: 540px;
    border-collapse: collapse;
    font-size: 12px;
  }

  .dp-table th,
  .dp-table td {
    padding: 12px 10px;
    border-bottom: 1px solid var(--dp-border);
    text-align: left;
    vertical-align: middle;
    color: var(--dp-text);
  }

  .dp-table th {
    background: var(--dp-soft);
    color: var(--dp-muted);
    font-size: 11px;
  }

  .dp-table .dp-description {
    min-width: 160px;
    max-width: 380px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .dp-nowrap {
    white-space: nowrap;
  }

  /* ====================================================
     PERBAIKAN DOKUMENTASI ACHIEVEMENT
     Mengikuti warna Light / Dark Mode global.
     ==================================================== */

  .dp-achievement-description {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.65;
  }

  .dp-evidence {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    margin-top: 10px;
    padding: 10px;
    border: 1px solid var(--dp-border);
    border-radius: 9px;
    background: var(--dp-soft);
    white-space: normal;
  }

  .dp-evidence-name {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    width: 100%;
    color: var(--dp-muted);
    font-size: 11px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .dp-evidence-name span:last-child {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .dp-evidence-button {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    min-height: 32px;
    padding: 7px 11px;
    border: 1px solid var(--dp-border);
    border-radius: 7px;
    background: var(--dp-tint);
    color: var(--dp-accent);
    font-size: 11px;
    font-weight: 800;
    white-space: nowrap;
  }

  .dp-evidence-button:hover:not(:disabled) {
    border-color: var(--dp-accent);
  }

  .dp-evidence-button:disabled {
    opacity: .55;
  }

  /* ====================================================
     LANJUTAN CSS ASLI
     ==================================================== */

  .dp-inline-summary {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    padding: 15px 0;
    color: var(--dp-muted);
    font-size: 12px;
  }

  .dp-inline-summary strong {
    color: var(--dp-text);
  }

  .dp-detail-stack {
    display: grid;
    gap: 25px;
    border-top: 1px solid var(--dp-border);
    margin-top: 20px;
    padding-top: 20px;
  }

  .dp-detail-stack h3 {
    font-size: 15px;
    margin: 0 0 12px;
  }

  .dp-filter-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }

  .dp-filter-row select {
    min-width: 140px;
  }

  .dp-badge {
    display: inline-block;
    padding: 5px 8px;
    border-radius: 7px;
    font-size: 10px;
    font-weight: 800;
  }

  .dp-badge.verified {
    background: var(--dp-tint);
    color: var(--dp-green);
  }

  .dp-badge.pending {
    background: var(--dp-orange-bg);
    color: var(--dp-orange-text);
  }

  .dp-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    background: var(--dp-soft);
    border-radius: 9px;
    padding: 4px;
  }

  .dp-tabs button {
    border: 0;
    border-radius: 7px;
    padding: 10px 12px;
    background: transparent;
    color: var(--dp-muted);
    font-size: 11px;
    font-weight: 800;
  }

  .dp-tabs button.selected {
    background: #078653;
    color: #ffffff;
  }

  .dp-report-tabs {
    width: fit-content;
    margin-bottom: 16px;
  }

  .dp-profile-heading {
    display: flex;
    align-items: center;
    gap: 15px;
    padding-bottom: 15px;
  }

  .dp-profile-heading h2 {
    margin: 0;
    font-size: 21px;
    overflow-wrap: anywhere;
  }

  .dp-profile-heading p {
    margin: 5px 0 0;
  }

  .dp-profile-rows > div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 15px 0;
    border-bottom: 1px solid var(--dp-border);
    font-size: 12px;
  }

  .dp-profile-rows span {
    color: var(--dp-muted);
  }

  .dp-profile-rows strong {
    text-align: right;
    overflow-wrap: anywhere;
  }

  .dp-empty {
    text-align: center;
    padding: 28px 12px;
    color: var(--dp-muted);
    font-size: 12px;
  }

  .dp-muted {
    color: var(--dp-muted);
    font-size: 12px;
  }

  .dp-footer {
    padding: 22px 0;
    margin-top: 22px;
    border-top: 1px solid var(--dp-border);
    text-align: center;
    color: var(--dp-muted);
    font-size: 10px;
  }

  .dp-print-heading {
    display: none;
  }

  @media (hover:hover) {
    .dp-menu:hover:not(.active) {
      background: #ffffff15;
    }

    .dp-small-button:hover {
      background: var(--dp-tint);
    }

    .dp-button:hover {
      filter: brightness(.95);
    }
  }

  @media (max-width:1200px) {
    .dp-sidebar {
      width: 230px;
    }

    .dp-main {
      padding: 17px;
    }

    .dp-columns {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width:850px) {
    .dp-top-description {
      display: none;
    }

    .dp-category-grid {
      grid-template-columns:
        repeat(2,minmax(0,1fr));
    }

    .dp-stat-grid.four {
      grid-template-columns:
        repeat(2,minmax(0,1fr));
    }

    .dp-admin-preview select {
      flex-basis: 100%;
    }

    .dp-page-heading {
      flex-wrap: wrap;
    }
  }

  @media (max-width:700px) {
    .dp-topbar {
      min-height: 64px;
      gap: 8px;
      padding: 10px 12px;
    }

    .dp-brand {
      font-size: 17px;
    }

    .dp-mobile-trigger {
      display: grid;
      place-items: center;
      padding: 5px;
      border: 0;
      background: transparent;
      color: #ffffff;
    }

    .dp-user {
      gap: 7px;
      max-width: 45%;
    }

    .dp-user strong {
      font-size: 10px;
    }

    .dp-user small {
      font-size: 9px;
    }

    .dp-avatar {
      width: 30px;
      height: 30px;
      font-size: 11px;
    }

    .dp-sidebar {
      position: fixed;
      top: 64px;
      bottom: 0;
      left: 0;
      height: calc(100vh - 64px);
      width: 270px;
      transform: translateX(-105%);
      transition: transform .2s ease;
      z-index: 55;
    }

    .dp-sidebar.open {
      transform: translateX(0);
    }

    .dp-overlay {
      display: block;
      position: fixed;
      inset: 64px 0 0;
      width: 100%;
      z-index: 54;
      border: 0;
      background: #001b1780;
    }

    .dp-main {
      padding: 12px;
    }

    .dp-page-heading h1 {
      font-size: 21px;
    }

    .dp-page-heading > .dp-buttons {
      margin-left: auto;
    }

    .dp-small-button {
      padding: 9px;
    }

    .dp-panel {
      padding: 15px;
      border-radius: 12px;
    }

    .dp-section-head h2 {
      font-size: 17px;
    }

    .dp-section-head {
      align-items: stretch;
    }

    .dp-week-nav {
      width: 100%;
    }

    .dp-week-nav select {
      max-width: none;
      flex: 1;
      min-width: 0;
    }

    .dp-stat-grid {
      grid-template-columns:
        repeat(2,minmax(0,1fr));
      gap: 8px;
    }

    .dp-stat {
      padding: 12px;
    }

    .dp-stat strong {
      font-size: 20px;
    }

    .dp-hero {
      padding: 20px;
    }

    .dp-hero h2 {
      font-size: 23px;
    }

    .dp-category {
      padding: 12px;
    }

    .dp-admin-preview {
      gap: 10px;
    }

    .dp-admin-preview select {
      min-width: 0;
      width: 100%;
    }

    .dp-profile-rows > div {
      flex-wrap: wrap;
    }

    .dp-profile-rows strong {
      text-align: left;
    }
  }

  @media (max-width:390px) {
    .dp-user {
      max-width: 42%;
    }

    .dp-user .dp-avatar {
      display: none;
    }

    .dp-brand small {
      display: none;
    }

    .dp-category-title {
      align-items: flex-start;
    }

    .dp-category-title strong {
      font-size: 10px;
    }

    .dp-small-button span {
      display: none;
    }
  }

  @media (prefers-reduced-motion:reduce) {
    .dp-sidebar {
      transition: none;
    }
  }

  @media print {
    @page {
      size: A4 landscape;
      margin: 10mm;
    }

    html,
    body {
      background: #ffffff !important;
    }

    .dp-app,
    html[data-theme="dark"] .dp-app {
      color-scheme: light;
      --dp-bg: #ffffff;
      --dp-surface: #ffffff;
      --dp-soft: #f3f6f4;
      --dp-text: #172b24;
      --dp-muted: #52685d;
      --dp-border: #ccd8d1;
      --dp-accent: #087947;
      --dp-tint: #e7f8ef;
      --dp-green: #07572d;
      --dp-orange-bg: #fff1df;
      --dp-orange-text: #915500;
      --dp-shadow: none;
      min-height: 0;
    }

    .dp-topbar,
    .dp-sidebar,
    .dp-overlay,
    .dp-no-print,
    .dp-footer,
    .dp-week-nav,
    .dp-button,
    .dp-text-button {
      display: none !important;
    }

    .dp-layout {
      display: block;
      min-height: 0;
    }

    .dp-main {
      padding: 0;
      max-width: none;
    }

    .dp-print-heading {
      display: block;
      margin-bottom: 15px;
    }

    .dp-print-heading h1 {
      font-size: 20px;
      margin: 0 0 6px;
    }

    .dp-print-heading p {
      font-size: 12px;
      margin: 0;
    }

    .dp-panel {
      box-shadow: none;
    }

    .dp-table-wrap {
      overflow: visible;
    }

    .dp-table {
      min-width: 0;
    }

    .dp-table th,
    .dp-table td {
      padding: 8px;
      font-size: 10px;
    }

    .dp-table thead {
      display: table-header-group;
    }

    .dp-table tr {
      break-inside: avoid;
    }

    .dp-stat-grid.four {
      grid-template-columns:
        repeat(4,minmax(0,1fr));
    }

    .dp-category-grid {
      grid-template-columns:
        repeat(3,minmax(0,1fr));
    }

    .dp-stat,
    .dp-category {
      break-inside: avoid;
    }

    .dp-progress,
    .dp-badge,
    .dp-week-info {
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }

    /* Dokumentasi ditampilkan sebagai nama file
       tanpa tombol pada hasil cetak PDF. */

    .dp-evidence {
      background: #f3f6f4;
      border-color: #ccd8d1;
      break-inside: avoid;
    }

    .dp-evidence-name {
      color: #52685d;
      font-size: 9px;
    }

    .dp-evidence-button {
      display: none !important;
    }
  }

@media screen {
html[data-theme="dark"] .dp-app{--dp-bg:#041b19;--dp-surface:#10352f;--dp-soft:#0b2a26;--dp-border:#28554a;--dp-text:#f1fff8;--dp-muted:#b4d2c5;--dp-accent:#56e6a1;--dp-tint:#123f33;--dp-topbar:#061f1b;--dp-shadow:none}
html[data-theme="dark"] .dp-sidebar{background:#092d28}.dp-menu{font-size:14px;min-height:54px}.dp-menu.active{background:#009e60;color:white}.dp-menu.active svg{color:#fff}.dp-sidebar-brand{padding-top:14px}.dp-main{padding:24px}.dp-panel{border-radius:14px;padding:22px}.dp-panel h2{font-size:18px}.dp-hero{min-height:155px;border:1px solid #b89a48;margin-bottom:18px}.dp-progress{height:9px}.dp-progress span{background:#24c985}.new-kpis,.new-quick{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:18px 0}.new-kpi{display:flex;gap:14px;align-items:center;background:var(--dp-surface);border:1px solid var(--dp-border);border-radius:13px;padding:20px;min-height:112px}.new-kpi i,.new-input i{color:#e6b94d;background:#a58a2522;border-radius:12px;padding:12px;display:grid;place-items:center}.new-kpi small,.new-kpi strong{display:block}.new-kpi strong{font-size:23px;line-height:1.25}.new-overview{display:grid;grid-template-columns:1fr 1.5fr 1fr;gap:14px;margin-bottom:18px}.new-overview .dp-panel{margin:0;min-width:0}.new-ring{width:166px;height:166px;border-radius:50%;background:conic-gradient(#24c985 var(--pct),var(--dp-border) 0);display:grid;place-items:center;margin:24px auto}.new-ring>div{width:132px;height:132px;background:var(--dp-surface);border-radius:50%;display:grid;place-content:center;text-align:center}.new-ring strong{font-size:36px;color:var(--dp-accent)}.new-legend{display:grid;gap:8px;font-size:13px}.new-legend span:first-child{color:var(--dp-accent)}.new-legend span:last-child{color:#d7a83d}.new-target{margin:14px 0}.new-target>div:first-child{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:13px}.new-target span{margin-left:auto}.new-target svg{color:var(--dp-accent)}.new-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 18px}.new-tabs button{padding:13px 20px;border:1px solid var(--dp-border);border-radius:8px;background:var(--dp-surface);color:var(--dp-text);font-weight:700}.new-tabs .selected{background:#009e60;color:white}.new-input-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.new-input{position:relative;overflow:hidden;border:1px solid var(--dp-border);background:var(--dp-soft);border-radius:16px;padding:28px;min-height:250px;display:flex;flex-direction:column;align-items:flex-start}.new-input:after{content:"";position:absolute;right:0;top:0;border-top:48px solid #d7ad45;border-left:48px solid transparent}.new-input p{color:var(--dp-muted);flex:1}.new-input h2{font-size:23px;margin:14px 0 0}.new-input .dp-button{background:#009e60;color:white}.new-license-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.new-license-grid article{padding:22px;border:1px solid var(--dp-border);border-radius:12px;background:var(--dp-soft)}.new-license-grid svg{color:#d7ad45}.new-license-grid small{color:var(--dp-muted)}.new-bars{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;text-align:center}.new-bars strong,.new-bars small{display:block;font-size:12px}.new-bar-pair{height:150px;display:flex;align-items:flex-end;justify-content:center;gap:6px;border-bottom:1px solid var(--dp-border);margin-bottom:10px}.new-bar-pair i{width:26%;background:#24c985;border-radius:5px 5px 0 0}.new-bar-pair i+i{background:#d7ad45}.new-calendar{margin:18px 0}.new-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.new-cal-grid>strong{text-align:center}.new-cal-grid button{min-height:78px;background:var(--dp-soft);border:1px solid var(--dp-border);color:var(--dp-text);border-radius:7px;text-align:left;padding:8px;display:flex;flex-direction:column;gap:4px}.new-cal-grid button.today{border:2px solid #d7ad45}.new-cal-grid small{font-size:10px;background:#08794f;color:white;padding:2px 5px;border-radius:4px}.new-cal-grid small.exam{background:#80601e}
@media(max-width:1100px){.new-overview{grid-template-columns:1fr 1fr}.new-overview>section:last-child{grid-column:1/-1}.new-kpis,.new-quick{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:650px){.dp-main{padding:12px}.new-overview,.new-input-grid{grid-template-columns:1fr}.new-license-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.new-kpi{padding:10px;gap:8px}.new-kpi strong{font-size:16px}.new-kpi i{padding:6px}.new-cal-grid button{padding:3px;min-height:60px}.new-cal-grid small{font-size:8px;padding:1px}.new-bars{gap:3px}.new-bars strong{font-size:9px}.dp-panel{padding:15px}}
}

@media screen {
.dp-app{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;font-size:14px;line-height:1.55;-webkit-font-smoothing:antialiased}.dp-app h1,.dp-app h2,.dp-app h3{letter-spacing:-.025em;line-height:1.3;font-weight:700;overflow-wrap:break-word}.dp-page-heading h1{font-size:clamp(21px,2.5vw,29px)}.dp-page-heading p{font-size:13px}.dp-menu{font-size:14px;font-weight:600;line-height:1.4;min-height:48px;gap:12px}.dp-menu svg{flex-shrink:0}.dp-menu span{min-width:0}.dp-panel h2,.dp-section-head h2{font-size:19px}.dp-panel p{line-height:1.6}.dp-button,.dp-small-button{font-size:13px;font-weight:650;line-height:1.35}.dp-self-form label{font-size:13px;font-weight:600}.dp-self-form small{font-size:12px;line-height:1.5;color:var(--dp-muted);font-weight:400}.dp-app input,.dp-app select,.dp-app textarea{font-family:inherit}.dp-app th,.dp-app td{line-height:1.45}.new-input h2{font-size:21px}.new-input p{font-size:14px}.new-kpi small{font-size:12px;line-height:1.4}.credential-overview{display:grid;gap:16px;margin-bottom:16px}.credential-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.credential-metrics article{display:flex;align-items:center;gap:10px;min-width:0;padding:14px;border:1px solid var(--dp-border);background:var(--dp-surface);border-radius:12px}.credential-metrics svg{flex-shrink:0;color:var(--dp-accent)}.credential-metrics small{display:block;font-size:12px;line-height:1.35;color:var(--dp-muted)}.credential-metrics strong{display:block;font-size:26px;line-height:1.25;font-variant-numeric:tabular-nums}.credential-metrics .credential-warning{border-color:#b89a48}.credential-warning svg{color:#c59a36}.credential-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;background:var(--dp-surface);border:1px solid var(--dp-border);border-radius:12px;padding:10px}.credential-tabs button{min-width:0;white-space:normal;padding:10px 7px}.credential-tabs svg{flex-shrink:0}.credential-panel{margin:0}.credential-subtitle{margin:4px 0 0;color:var(--dp-muted);font-size:13px}.credential-types article{display:flex;align-items:center;gap:12px;padding:15px;min-height:92px;min-width:0}.credential-types article>div{min-width:0}.credential-types h3{font-size:15px;margin:0 0 5px}.credential-types small{font-size:12px}.credential-type-icon{display:grid;place-items:center;background:#a58a2522;border-radius:10px;width:43px;height:43px;flex-shrink:0}.credential-bottom{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:14px}.credential-bottom .dp-panel{min-width:0}.credential-info p{display:flex;align-items:flex-start;gap:9px;color:var(--dp-muted);font-size:13px;margin:12px 0}.credential-info svg{flex-shrink:0;color:var(--dp-accent);margin-top:2px}
@media(max-width:1200px){.credential-metrics,.credential-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}.credential-types article{padding:12px;gap:8px}.credential-type-icon{width:34px;height:34px}.credential-bottom{grid-template-columns:1fr}}
@media(max-width:650px){.credential-types{grid-template-columns:1fr}.credential-metrics article{padding:10px;gap:7px}.credential-metrics svg{width:20px}.credential-metrics strong{font-size:22px}.credential-tabs button{font-size:12px}.credential-panel .dp-section-head{align-items:flex-start}.dp-panel h2,.dp-section-head h2{font-size:17px}.dp-button,.dp-small-button{font-size:12px}.dp-page-heading h1{font-size:22px}}
}

@media screen {
.dp-layout{min-height:100vh}.dp-sidebar,html[data-theme="dark"] .dp-sidebar{top:0;height:100dvh;background-image:linear-gradient(180deg,#082e29 0%,#082e29 56%,rgba(5,48,39,.84) 76%,rgba(4,35,30,.48) 100%),url("/background-erg.png.PNG");background-size:cover,auto 45%;background-position:center,bottom center;background-repeat:no-repeat;display:flex;flex-direction:column;border-right:1px solid #47756755}.dp-sidebar-brand{padding:12px 0 18px}.dp-sidebar .dp-menu-label{margin:14px 10px 7px}.final-nav-group+.final-nav-group{border-top:1px solid #ffffff26;margin-top:12px}.dp-sidebar-bottom{margin-top:14px;padding-top:0}.dp-menu{min-height:43px;padding:9px 11px}.dp-menu:hover{background:#ffffff12}.dp-menu.active{background:linear-gradient(100deg,#008954,#00a76a)}.final-sidebar-footer{margin-top:auto;padding:30px 10px 8px;display:flex;align-items:center;gap:10px;color:#fff}.final-sidebar-footer strong{font-size:27px;font-style:italic;color:#f4cc57}.final-sidebar-footer span{font-size:11px;max-width:105px}.final-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:0 0 16px;border-bottom:1px solid var(--dp-border);margin-bottom:12px}.final-header-title,.final-header-right,.final-profile{display:flex;align-items:center;gap:10px;min-width:0}.final-header-title>svg{color:#c6a044;flex-shrink:0}.final-header h1{font-size:clamp(20px,2.2vw,29px);margin:0}.final-header small{display:block;color:var(--dp-muted);font-size:11px}.final-profile{background:none;border:0;color:var(--dp-text);text-align:left;cursor:pointer}.final-profile strong{font-size:13px;overflow-wrap:anywhere}.final-actions{justify-content:flex-end;margin-bottom:14px}.new-overview{grid-template-columns:repeat(2,minmax(0,1fr))}.new-overview>section:last-child{grid-column:auto}.new-overview h2{display:flex;align-items:center;gap:8px}.new-overview h2 svg{color:#c6a044;flex-shrink:0}.final-notice{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:12px;margin:8px 0;background:var(--dp-soft);border:1px solid var(--dp-border);border-radius:10px;color:var(--dp-text);cursor:pointer}.final-notice>svg{flex-shrink:0;color:var(--dp-accent)}.final-notice span{flex:1;min-width:0}.final-notice small{display:block;color:var(--dp-muted);font-size:12px}.final-agenda .dp-button{margin-top:12px}.new-input{min-height:185px;padding:16px;border-top:2px solid #b89a48}.new-input:after{display:none}.new-input h2{font-size:17px}.new-input p{font-size:13px}.new-input i{padding:8px}.final-input-groups>section{margin-top:20px}.final-input-groups h3{font-size:16px;margin-bottom:12px}.new-input-grid{gap:12px}.new-kpi{padding:13px;min-height:88px}.new-kpi strong{font-size:clamp(14px,1.5vw,21px)}.new-kpi i{padding:8px}.dp-panel h2{font-size:18px}.dp-app button:focus-visible{outline:2px solid #d7ad45;outline-offset:2px}
@media(min-width:1350px){.final-input-groups>section:first-of-type .new-input-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:900px){.new-overview{grid-template-columns:1fr}.final-header-title>svg{display:none}.final-header-title small{display:none}}
@media(max-width:700px){.dp-sidebar,html[data-theme="dark"] .dp-sidebar{top:0;height:100dvh}.dp-overlay{inset:0}.final-header{position:sticky;top:0;z-index:53;background:var(--dp-bg);padding:10px 0}.final-header .dp-mobile-trigger{color:var(--dp-text)}.final-header h1{font-size:17px}.final-header-right{gap:4px}.final-profile{gap:5px}.final-profile strong{font-size:11px}.final-profile small{font-size:10px}.final-header-right .dp-small-button{padding:7px}.final-header-title{gap:5px}.new-input-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.new-input{padding:12px;min-height:185px}.new-input h2{font-size:15px}.new-input .dp-button{padding:8px;font-size:11px}.new-input .dp-button svg{width:14px}.new-input p{font-size:12px}}
@media(max-width:360px){.new-input-grid{grid-template-columns:1fr}.final-profile>span:last-child{display:none}}
}

@media screen {
.dp-sidebar .dp-menu-label{color:#e5c46c;}
.dp-sidebar .dp-sidebar-brand{border-bottom-color:#e5c46c55;}
.dp-sidebar .final-sidebar-footer{border-bottom:2px solid #e5c46c;}
.dp-sidebar,html[data-theme="dark"] .dp-sidebar{background-image:linear-gradient(135deg,transparent 0 12px,#c6a044 12px 15px,transparent 15px 21px,#e5c46c 21px 24px,transparent 24px),linear-gradient(180deg,#082e29 0%,#082e29 56%,rgba(5,48,39,.84) 76%,rgba(4,35,30,.48) 100%),url("/background-erg.png.PNG");background-size:52px 52px,cover,auto 45%;background-position:top left,center,bottom center;background-repeat:no-repeat;}
.dp-header-refresh{flex-shrink:0;white-space:nowrap;}
@media(max-width:900px){.dp-header-refresh span{display:none;}}
}

/* ERG glass dashboard — screen only; print layout remains unchanged. */
@media screen {
.dp-app {
 --dp-glass: rgba(255,255,255,.84);
 --dp-glass-soft: rgba(245,250,247,.76);
 --dp-glass-header: rgba(248,252,250,.90);
 --dp-border: rgba(203,220,215,.90);
 background-image: linear-gradient(rgba(245,249,248,.62),rgba(245,249,248,.68)),url("/background-erg.png.PNG");
 background-size: cover; background-position: center; background-repeat: no-repeat; background-attachment: fixed;
}
html[data-theme="dark"] .dp-app {
 --dp-glass: rgba(10,46,40,.86);
 --dp-glass-soft: rgba(7,38,33,.77);
 --dp-glass-header: rgba(6,34,30,.92);
 --dp-border: rgba(91,150,133,.45);
 background-image: linear-gradient(rgba(3,24,22,.60),rgba(3,24,22,.72)),url("/background-erg.png.PNG");
}
.dp-app .dp-main { background: transparent; }
.dp-app .dp-panel,.dp-app .new-kpi,.dp-app .credential-metrics article,.dp-app .credential-tabs {
 background: var(--dp-glass); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
 box-shadow: 0 5px 18px rgba(0,25,20,.09);
}
.dp-app .new-license-grid article,.dp-app .new-input {background:var(--dp-glass-soft);}
.dp-app .final-header,.dp-app .dp-footer {background:var(--dp-glass-header);border:1px solid var(--dp-border);border-radius:12px;padding:14px 16px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);}
.dp-app .dp-sidebar,html[data-theme="dark"] .dp-app .dp-sidebar {background-color:#082e29;}
@media(max-width:700px){.dp-app{background-attachment:scroll;background-size:cover;background-position:center top;}.dp-app .final-header{padding:9px 8px;}.dp-app .dp-panel,.dp-app .new-kpi,.dp-app .credential-metrics article,.dp-app .credential-tabs{backdrop-filter:none;-webkit-backdrop-filter:none;}}
}

/* Shared ERG canvas and responsive navigation, screen only. */
.dp-mobile-bar { display:none; }
@media screen {
  .dp-app { position:relative; isolation:isolate; background:transparent !important; min-height:100dvh; }
  .dp-app::before { content:""; position:fixed; inset:0; z-index:-1; pointer-events:none; background:linear-gradient(rgba(242,247,245,.82),rgba(242,247,245,.82)),url("/background-erg.png.PNG") center / cover no-repeat; }
  html[data-theme="dark"] .dp-app::before { background:linear-gradient(rgba(5,32,28,.74),rgba(5,32,28,.74)),url("/background-erg.png.PNG") center / cover no-repeat; }
  .dp-app .dp-sidebar,html[data-theme="dark"] .dp-app .dp-sidebar { background:rgba(5,42,36,.88) !important; }
  html[data-theme="dark"] .dp-app .dp-sidebar { background:rgba(5,42,36,.38) !important; }
  .dp-app .dp-hero { background:rgba(5,42,35,.88) !important; }
  html[data-theme="dark"] .dp-app .dp-hero { background:rgba(5,42,35,.35) !important; }
  .dp-app .final-header,.dp-app .dp-footer { background:transparent; backdrop-filter:none; -webkit-backdrop-filter:none; }
  @media (orientation:portrait) and (max-width:1200px) {
    .dp-app::before { background-position:42% center; }
    .dp-app .dp-sidebar,html[data-theme="dark"] .dp-app .dp-sidebar { background:linear-gradient(180deg,rgba(5,42,36,.98),rgba(5,42,36,.94) 55%,rgba(5,42,36,.68)) !important; }
  }
  @media (max-width:760px) {
    .dp-mobile-bar { display:flex; align-items:center; justify-content:space-between; position:sticky; top:0; z-index:53; background:#08382f; color:white; padding:12px 16px; min-height:56px; }
    .dp-mobile-bar strong { font-size:20px; } .dp-mobile-bar strong span { color:#56e6a1; }
    .dp-mobile-bar .dp-mobile-trigger { display:grid; place-items:center; width:44px; height:44px; background:transparent; border:0; color:white; }
    .dp-layout { min-height:calc(100dvh - 68px); }
    .dp-app .dp-sidebar,html[data-theme="dark"] .dp-app .dp-sidebar { position:fixed; inset:0 auto 0 0; height:100dvh; width:min(70vw,320px); overflow-y:auto; overscroll-behavior:contain; transform:translateX(-105%); transition:transform .2s ease; z-index:55; background:#082e29 !important; }
    .dp-app .dp-sidebar.open, html[data-theme="dark"] .dp-app .dp-sidebar.open { transform:translateX(0); }
    .dp-app .dp-overlay { display:block; position:fixed; inset:0; width:100%; z-index:54; background:#001b1799; border:0; }
    .dp-app .final-header { position:static; flex-wrap:wrap; }
    .dp-app .dp-main { padding:12px; }
  }
}
`;
