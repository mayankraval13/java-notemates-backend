const prisma = require("../config/db");

// @desc    Upload a new note
// @route   POST /api/notes
exports.createNote = async (req, res, next) => {
  try {
    const { title, subject, content, fileUrl } = req.body;

    const note = await prisma.note.create({
      data: {
        title,
        subject,
        content: content || "",
        fileUrl: fileUrl || "",
        uploadedById: req.user.id,
      },
      include: {
        uploadedBy: { select: { id: true, name: true, email: true } },
        _count: { select: { likes: true } },
      },
    });

    res.status(201).json({
      success: true,
      message: "Note uploaded successfully",
      data: { ...note, likeCount: note._count.likes },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all notes (with pagination)
// @route   GET /api/notes?page=1&limit=10&subject=Math&search=physics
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
      where.title = { contains: req.query.search, mode: "insensitive" };
    }

    const [notes, total] = await Promise.all([
      prisma.note.findMany({
        where,
        include: {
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
      ...note,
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
      include: {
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
      data: { ...note, likeCount: note._count.likes },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Increment download count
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

// @desc    Delete a note (only by uploader)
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

    await prisma.note.delete({ where: { id: req.params.id } });

    res.status(200).json({
      success: true,
      message: "Note deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
