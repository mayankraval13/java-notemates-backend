const path = require("node:path");
const fs = require("node:fs");
const multer = require("multer");

const UPLOAD_SUBDIR = path.join("uploads", "pdfs");
const absUploadDir = path.join(process.cwd(), UPLOAD_SUBDIR);

if (!fs.existsSync(absUploadDir)) {
  fs.mkdirSync(absUploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, absUploadDir),
  filename: (_req, file, cb) => {
    const safe = `${Date.now()}-${Math.random().toString(16).slice(2)}.pdf`;
    cb(null, safe);
  },
});

function fileFilter(_req, file, cb) {
  const name = (file.originalname || "").toLowerCase();
  const okName = name.endsWith(".pdf");
  const okMime =
    file.mimetype === "application/pdf" ||
    file.mimetype === "application/x-pdf" ||
    (file.mimetype === "application/octet-stream" && okName);
  if (okMime || okName) {
    cb(null, true);
  } else {
    cb(new Error("Only PDF files are allowed"));
  }
}

const multerInstance = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 4 },
  fileFilter,
});

/** Prefer part name "file"; also accept "pdf", "document", "upload" (common Android / Retrofit variants). */
function uploadPdfFlexible(req, res, next) {
  multerInstance.any()(req, res, (err) => {
    if (err) return next(err);
    const files = req.files || [];
    const preferred = ["file", "pdf", "document", "upload"];
    let picked = null;
    for (const field of preferred) {
      picked = files.find((f) => f.fieldname === field);
      if (picked) break;
    }
    if (!picked) {
      picked =
        files.find((f) => f.mimetype === "application/pdf") ||
        files.find((f) => (f.originalname || "").toLowerCase().endsWith(".pdf"));
    }
    req.file = picked;
    next();
  });
}

module.exports = {
  uploadPdf: multerInstance,
  uploadPdfFlexible,
  UPLOAD_SUBDIR,
  absUploadDir,
};
