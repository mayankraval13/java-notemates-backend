const fs = require("node:fs");
const path = require("node:path");

function resolveStoredPdfPath(note) {
  if (!note?.fileUrl) return null;
  const rel = note.fileUrl.replace(/\\/g, "/");
  if (!rel.endsWith(".pdf") || rel.includes("..")) return null;
  const full = path.join(process.cwd(), rel);
  const uploadsRoot = path.join(process.cwd(), "uploads");
  const normalized = path.normalize(full);
  if (!normalized.startsWith(uploadsRoot)) return null;
  return fs.existsSync(normalized) ? normalized : null;
}

module.exports = { resolveStoredPdfPath };
