const fs = require("node:fs");
const path = require("node:path");
const prisma = require("../config/db");
const pdfParse = require("pdf-parse");
const { UPLOAD_SUBDIR } = require("../middleware/uploadPdf");
const { resolveStoredPdfPath } = require("../utils/noteFile");

function attachPdfPaths(note) {
  if (!note) return note;
  const { previewPath, downloadPath } = pdfPathsForId(note.id);
  return { ...note, previewPath, downloadPath };
}

function pdfPathsForId(id) {
  return {
    previewPath: `/api/notes/${id}/preview`,
    downloadPath: `/api/notes/${id}/download`,
  };
}

// @desc    Upload a PDF note (multipart: title, subject, file)
// @route   POST /api/notes
exports.createNote = async (req, res, next) => {
  try {
    // Multipart can repeat fields; coerce to a single string for Prisma @db.VarChar
    const rawTitle = req.body?.title;
    const rawSubject = req.body?.subject;
    let title =
      rawTitle != null
        ? String(Array.isArray(rawTitle) ? rawTitle[0] : rawTitle).trim()
        : "";
    let subject =
      rawSubject != null
        ? String(Array.isArray(rawSubject) ? rawSubject[0] : rawSubject).trim()
        : "";
    title = title.slice(0, 200);
    subject = subject.slice(0, 100);

    if (!title || !subject) {
      return res.status(400).json({
        success: false,
        message: "Please provide title and subject",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message:
          "No PDF file received. Use multipart/form-data with text fields title and subject, and a PDF part named file, pdf, document, or upload.",
      });
    }

    const originalFileName = req.file.originalname || "note.pdf";
    const relativePath = path
      .join(UPLOAD_SUBDIR, req.file.filename)
      .split(path.sep)
      .join("/");

    const tempPath = req.file.path;

    let extractedText = "";
    try {
      const buffer = fs.readFileSync(tempPath);
      const parsed = await pdfParse(buffer);
      extractedText = (parsed.text || "").trim();
    } catch (e) {
      console.warn("PDF text extraction failed:", e.message);
    }

    let created;
    try {
      // Use `include` on create (not narrow `select` + relation) to avoid Prisma validation issues; no _count on create.
      created = await prisma.note.create({
        data: {
          title,
          subject,
          content: extractedText,
          fileUrl: relativePath,
          originalFileName,
          uploadedById: req.user.id,
        },
        include: {
          uploadedBy: { select: { id: true, name: true, email: true } },
        },
      });
    } catch (dbErr) {
      if (tempPath && fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch (_) {
          /* ignore */
        }
      }
      throw dbErr;
    }

    const { content: _omitContent, ...note } = created;

    res.status(201).json({
      success: true,
      message: "PDF note uploaded successfully",
      data: {
        ...attachPdfPaths(note),
        likeCount: 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all notes (with pagination)
// @route   GET /api/notes
exports.getAllNotes = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const where = {};
    if (req.query.subject) {
      where.subject = { contains: req.query.subject, mode: "insensitive" };
    }
    if (req.query.search) {
      where.OR = [
        { title: { contains: req.query.search, mode: "insensitive" } },
        { content: { contains: req.query.search, mode: "insensitive" } },
      ];
    }

    const [notes, total] = await Promise.all([
      prisma.note.findMany({
        where,
        select: {
          id: true,
          title: true,
          subject: true,
          fileUrl: true,
          originalFileName: true,
          downloads: true,
          createdAt: true,
          updatedAt: true,
          uploadedById: true,
          uploadedBy: { select: { id: true, name: true, email: true } },
          _count: { select: { likes: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.note.count({ where }),
    ]);

    const data = notes.map((note) => ({
      ...attachPdfPaths(note),
      likeCount: note._count.likes,
    }));

    res.status(200).json({
      success: true,
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single note by ID
// @route   GET /api/notes/:id
exports.getNoteById = async (req, res, next) => {
  try {
    const note = await prisma.note.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        title: true,
        subject: true,
        fileUrl: true,
        originalFileName: true,
        downloads: true,
        createdAt: true,
        updatedAt: true,
        uploadedById: true,
        uploadedBy: { select: { id: true, name: true, email: true } },
        _count: { select: { likes: true } },
      },
    });

    if (!note) {
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }

    res.status(200).json({
      success: true,
      data: {
        ...attachPdfPaths(note),
        likeCount: note._count.likes,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Stream PDF for in-app preview (inline; does not increment downloads)
// @route   GET /api/notes/:id/preview
exports.previewPdf = async (req, res, next) => {
  try {
    const note = await prisma.note.findUnique({ where: { id: req.params.id } });
    if (!note) {
      return res.status(404).json({ success: false, message: "Note not found" });
    }
    const abs = resolveStoredPdfPath(note);
    if (!abs) {
      return res.status(404).json({ success: false, message: "PDF file not available" });
    }

    const filename = note.originalFileName || `${note.title || "note"}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(filename)}"`);
    res.setHeader("Cache-Control", "private, max-age=3600");

    const stream = fs.createReadStream(abs);
    stream.on("error", next);
    stream.pipe(res);
  } catch (error) {
    next(error);
  }
};

// @desc    Download PDF (attachment) and increment download count
// @route   GET /api/notes/:id/download
exports.downloadPdf = async (req, res, next) => {
  try {
    const note = await prisma.note.findUnique({ where: { id: req.params.id } });
    if (!note) {
      return res.status(404).json({ success: false, message: "Note not found" });
    }
    const abs = resolveStoredPdfPath(note);
    if (!abs) {
      return res.status(404).json({ success: false, message: "PDF file not available" });
    }

    await prisma.note.update({
      where: { id: req.params.id },
      data: { downloads: { increment: 1 } },
    });

    const filename = note.originalFileName || `${note.title || "note"}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);

    const stream = fs.createReadStream(abs);
    stream.on("error", next);
    stream.pipe(res);
  } catch (error) {
    next(error);
  }
};

// @desc    Increment download count only (legacy)
// @route   PATCH /api/notes/:id/download
exports.incrementDownload = async (req, res, next) => {
  try {
    const note = await prisma.note.update({
      where: { id: req.params.id },
      data: { downloads: { increment: 1 } },
    });

    res.status(200).json({
      success: true,
      message: "Download count incremented",
      data: { downloads: note.downloads },
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }
    next(error);
  }
};

// @desc    Like / unlike a note (toggle)
// @route   PATCH /api/notes/:id/like
exports.toggleLike = async (req, res, next) => {
  try {
    const noteId = req.params.id;
    const userId = req.user.id;

    const note = await prisma.note.findUnique({ where: { id: noteId } });
    if (!note) {
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }

    const existingLike = await prisma.like.findUnique({
      where: { userId_noteId: { userId, noteId } },
    });

    if (existingLike) {
      await prisma.like.delete({ where: { id: existingLike.id } });
    } else {
      await prisma.like.create({ data: { userId, noteId } });
    }

    const likeCount = await prisma.like.count({ where: { noteId } });

    res.status(200).json({
      success: true,
      message: existingLike ? "Note unliked" : "Note liked",
      data: {
        likeCount,
        liked: !existingLike,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a note (only by uploader) and remove file from disk
// @route   DELETE /api/notes/:id
exports.deleteNote = async (req, res, next) => {
  try {
    const note = await prisma.note.findUnique({
      where: { id: req.params.id },
    });

    if (!note) {
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }

    if (note.uploadedById !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to delete this note",
      });
    }

    const abs = resolveStoredPdfPath(note);
    if (abs) {
      try {
        fs.unlinkSync(abs);
      } catch (e) {
        console.warn("Could not delete PDF file:", e.message);
      }
    }

    await prisma.note.delete({ where: { id: req.params.id } });

    res.status(200).json({
      success: true,
      message: "Note deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
