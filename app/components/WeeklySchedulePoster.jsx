"use client";

import { useState } from "react";

// Jadwal resmi berdasarkan poster OJT Week 16-25.
const POSTER_WEEKS = [
  { week: 16, start: "2026-12-27", end: "2027-01-02", tue: "2026-12-29", thu: "2026-12-31", first: "HAR (High Angle Rescue)", second: "FIRE (Fire Fighting)", practice: "TOG (Technical & Operational Gear)" },
  { week: 17, start: "2027-01-03", end: "2027-01-09", tue: "2027-01-05", thu: "2027-01-07", first: "HAZMAT (Hazardous Materials)", second: "CSR (Confined Space Rescue)", practice: "MEDICAL - Balut Bidai" },
  { week: 18, start: "2027-01-10", end: "2027-01-16", tue: "2027-01-12", thu: "2027-01-14", first: "Navigasi", second: "Water Incident", practice: "MEDICAL - Control Bleeding" },
  { week: 19, start: "2027-01-17", end: "2027-01-23", tue: "2027-01-19", thu: "2027-01-21", first: "Medical", second: "CSSR (Confined Space Search & Rescue)", practice: "MEDICAL - Oksigenisasi" },
  { week: 20, start: "2027-01-24", end: "2027-01-30", tue: "2027-01-26", thu: "2027-01-28", first: "Size Up", second: "RAR (Road Accident Rescue)", practice: "MEDICAL - KED (Seated Patient)" },
  { week: 21, start: "2027-01-31", end: "2027-02-06", tue: "2027-02-02", thu: "2027-02-04", first: "HAR (High Angle Rescue)", second: "FIRE (Fire Fighting)", practice: "Ekstrikasi" },
  { week: 22, start: "2027-02-07", end: "2027-02-13", tue: "2027-02-09", thu: "2027-02-11", first: "HAZMAT (Hazardous Materials)", second: "CSR (Confined Space Rescue)", practice: "CPR (Cardio Pulmonary Resuscitation)" },
  { week: 23, start: "2027-02-14", end: "2027-02-20", tue: "2027-02-16", thu: "2027-02-18", first: "Navigasi", second: "Water Rescue", practice: "MEDICAL - Patient Assessment" },
  { week: 24, start: "2027-02-21", end: "2027-02-27", tue: "2027-02-23", thu: "2027-02-25", first: "Medical", second: "CSSR (Confined Space Search & Rescue)", practice: "Spinal Immobilization" },
  { week: 25, start: "2027-02-28", end: "2027-03-06", tue: "2027-03-02", thu: "2027-03-04", first: "Size Up", second: "RAR (Road Accident Rescue)", practice: "Simpul" },
];

export const FUTURE_WEEKLY_SCHEDULE = POSTER_WEEKS.flatMap((w) => [
  { id: `w${w.week}-post-tue`, week: w.week, start: w.tue, end: w.tue, type: "Post-Test", icon: "clipboard", title: `Post Test Materi ${w.first}`, description: `Materi: ${w.first}. Pelaksanaan mengikuti arahan Mentor.` },
  { id: `w${w.week}-post-thu`, week: w.week, start: w.thu, end: w.thu, type: "Post-Test", icon: "clipboard", title: `Post Test Materi ${w.second}`, description: `Materi: ${w.second}. Pelaksanaan mengikuti arahan Mentor.` },
  { id: `w${w.week}-practice`, week: w.week, start: w.start, end: w.end, type: "Praktik", icon: "tools", title: `Praktik ${w.practice}`, description: `Praktik OJT: ${w.practice}. Pelaksanaan sesuai roster dan arahan Mentor.` },
]);

function displayDate(date) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("id-ID", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
  });
}

export default function WeeklySchedulePoster({ week, allowNavigation = false }) {
  const [browsedWeek, setBrowsedWeek] = useState(null);
  const [failedSrc, setFailedSrc] = useState(null);
  const defaultWeek = Number(week);
  const displayedWeek = allowNavigation
    ? (browsedWeek ?? Math.max(16, Math.min(25, defaultWeek || 16)))
    : defaultWeek;
  const schedule = POSTER_WEEKS.find((w) => w.week === displayedWeek);

  if (!schedule) return null;

  const src = `/jadwal-ojt/week-${displayedWeek}.webp`;
  const buttonStyle = {
    background: "transparent", color: "inherit", border: "1px solid currentColor",
    borderRadius: 8, minWidth: 44, minHeight: 36, padding: "6px 12px",
    font: "inherit", cursor: "pointer",
  };

  return (
    <figure style={{ margin: "12px 0 18px", width: "100%", minWidth: 0 }}>
      {allowNavigation && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
          <button type="button" aria-label="Minggu sebelumnya"
            onClick={() => setBrowsedWeek(displayedWeek - 1)}
            disabled={displayedWeek <= 16}
            style={{ ...buttonStyle, opacity: displayedWeek <= 16 ? 0.4 : 1 }}>
            ‹
          </button>
          <strong>Week {displayedWeek}</strong>
          <button type="button" aria-label="Minggu berikutnya"
            onClick={() => setBrowsedWeek(displayedWeek + 1)}
            disabled={displayedWeek >= 25}
            style={{ ...buttonStyle, opacity: displayedWeek >= 25 ? 0.4 : 1 }}>
            ›
          </button>
        </div>
      )}
      {failedSrc !== src ? (
        <a href={src} target="_blank" rel="noopener noreferrer"
          aria-label={`Buka poster jadwal Week ${displayedWeek} ukuran penuh`}
          style={{ display: "block", width: "100%" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src}
            alt={`Jadwal OJT Week ${displayedWeek}: Post-Test ${schedule.first}, Post-Test ${schedule.second}, Praktik ${schedule.practice}`}
            decoding="async"
            onError={() => setFailedSrc(src)}
            style={{ display: "block", width: "100%", height: "auto", borderRadius: 10, objectFit: "contain" }} />
        </a>
      ) : (
        <div role="status" style={{ padding: 12, border: "1px solid currentColor", borderRadius: 10 }}>
          <strong>Jadwal Week {displayedWeek}</strong>
          <p>Poster belum dapat dimuat. Berikut jadwal kegiatan:</p>
          <ul style={{ paddingLeft: 20, lineHeight: 1.6 }}>
            <li>{displayDate(schedule.tue)}: Post Test {schedule.first}</li>
            <li>{displayDate(schedule.thu)}: Post Test {schedule.second}</li>
            <li>Praktik: {schedule.practice}</li>
          </ul>
        </div>
      )}
      <figcaption style={{ marginTop: 7, fontSize: 12, lineHeight: 1.5, opacity: 0.85 }}>
        {displayDate(schedule.start)} - {displayDate(schedule.end)}
        {failedSrc !== src && " · Ketuk gambar untuk memperbesar."}
      </figcaption>
    </figure>
  );
}
