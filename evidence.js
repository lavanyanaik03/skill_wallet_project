// Paste your Worker URL here after deploying
const API_URL = "https://truthlens-api.truthlens-lavanya.workers.dev";

const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const link = url => /^https:\/\//.test(url) ? `href="${esc(url)}" target="_blank" rel="noopener noreferrer"` : "";

async function readExif(file) {
  try {
    const { default: exifr } = await import("https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/lite.esm.mjs");
    const t = await exifr.parse(file);
    if (!t) return "No EXIF found (common after sharing; not evidence of manipulation)";
    return [t.Make, t.Model, t.Software && `software: ${t.Software}`, t.DateTimeOriginal && `taken: ${t.DateTimeOriginal.toLocaleString()}`]
      .filter(Boolean).join(", ") || "EXIF present, no camera or date fields";
  } catch { return "EXIF could not be read"; }
}

export async function gatherEvidence(file, token) {
  const exif = await readExif(file);
  try {
    if (!API_URL) throw new Error("Evidence server not configured");
    const body = new FormData();
    body.append("image", file);
    const res = await fetch(API_URL, { method: "POST", body,
      headers: { "X-Firebase-AppCheck": await token() }, signal: AbortSignal.timeout(30000) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return { exif, ...data };
  } catch (e) {
    return { exif, ai: { error: e.message }, search: { error: e.message } };
  }
}

// Verdict comes from fixed rules, never from Gemini
export function renderEvidence(ev) {
  if (!ev) return "";
  const score = ev.ai?.score;
  const isAI = typeof score === "number" && score >= 0.85;
  const [label, colour] = isAI ? ["AI-GENERATED", "#a12622"] : ["UNVERIFIED", "#666666"];
  const reason = isAI ? "The AI detector gave a high score. This is strong evidence, not proof."
    : "The available checks cannot establish that this image is authentic. A low AI score or a web match is not proof.";
  const pages = ev.search?.pages || [];
  return `<div class="result-evidence">
    <h3>Image authenticity</h3>
    <p><strong style="background:${colour};color:#fff;padding:6px 14px">${label}</strong></p>
    <p>${reason}</p>
    <p>AI detector (Sightengine) score: ${typeof score === "number" ? Math.round(score * 100) + " / 100" : "unavailable (" + esc(ev.ai?.error) + ")"}</p>
    <p>EXIF: ${esc(ev.exif)}</p>
    <h3>Pages with matching images</h3>
    ${ev.search?.error ? `<p>Search unavailable: ${esc(ev.search.error)}</p>`
      : pages.length ? `<ul>${pages.map(p => `<li><a ${link(p.url)}>${esc(p.title)}</a> (${esc(p.match)} match)<br>
          Date: ${esc(p.published || "not stated")} · Author: ${esc(p.author || "not stated")}</li>`).join("")}</ul>`
      : "<p>No matching pages found. This does not show the image is new or fake.</p>"}
    <p>A matching page is not necessarily the original source. Page authors are not necessarily the photographer.</p>
  </div>`;
}
