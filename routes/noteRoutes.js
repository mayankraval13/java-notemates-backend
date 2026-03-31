const express = require("express");
const router = express.Router();
const {
  createNote,
  getAllNotes,
  getNoteById,
  incrementDownload,
  toggleLike,
  deleteNote,
} = require("../controllers/noteController");
const protect = require("../middleware/auth");

router.route("/").get(getAllNotes).post(protect, createNote);
router.route("/:id").get(getNoteById).delete(protect, deleteNote);
router.patch("/:id/download", incrementDownload);
router.patch("/:id/like", protect, toggleLike);

module.exports = router;
