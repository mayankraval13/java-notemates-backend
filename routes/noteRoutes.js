const express = require("express");
const router = express.Router();
const {
  createNote,
  getAllNotes,
  getNoteById,
  previewPdf,
  downloadPdf,
  incrementDownload,
  toggleLike,
  deleteNote,
} = require("../controllers/noteController");
const protect = require("../middleware/auth");
const { uploadPdfFlexible } = require("../middleware/uploadPdf");

router.get("/:id/preview", protect, previewPdf);
router.get("/:id/download", protect, downloadPdf);

router.route("/").get(getAllNotes).post(protect, uploadPdfFlexible, createNote);
router.route("/:id").get(getNoteById).delete(protect, deleteNote);
router.patch("/:id/download", incrementDownload);
router.patch("/:id/like", protect, toggleLike);

module.exports = router;
