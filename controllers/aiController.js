const fs = require("node:fs");
const axios = require("axios");
const prisma = require("../config/db");
const pdfParse = require("pdf-parse");
const { resolveStoredPdfPath } = require("../utils/noteFile");

async function getTextForAi(note) {
  if (note.content && String(note.content).trim()) {
    return String(note.content).trim();
  }
  const abs = resolveStoredPdfPath(note);
  if (!abs) return "";
  try {
    const buffer = fs.readFileSync(abs);
    const parsed = await pdfParse(buffer);
    return (parsed.text || "").trim();
  } catch {
    return "";
  }
}

// @desc    Ask AI a question based on a specific PDF note (uses extracted text)
// @route   POST /api/ai/ask
exports.askAI = async (req, res, next) => {
  try {
    const { noteId, question } = req.body;

    if (!noteId || !question) {
      return res.status(400).json({
        success: false,
        message: "Please provide both noteId and question",
      });
    }

    const note = await prisma.note.findUnique({ where: { id: noteId } });
    if (!note) {
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }

    const text = await getTextForAi(note);
    if (!text) {
      return res.status(400).json({
        success: false,
        message:
          "Could not read text from this PDF. It may be empty, scanned images only, or encrypted.",
      });
    }

    const systemPrompt = `You are a helpful study assistant. Answer questions ONLY based on the following PDF note text (extracted). If the answer cannot be found in the text, say "The answer is not available in this note."\n\n--- PDF TEXT ---\nTitle: ${note.title}\nSubject: ${note.subject}\n\n${text}\n--- END ---`;

    const response = await axios.post(
      "https://api.openai.com/v1/chat/completions",
      {
        model: "gpt-3.5-turbo",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: String(question).trim() },
        ],
        max_tokens: 1024,
        temperature: 0.4,
      },
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
      }
    );

    const answer = response.data.choices[0].message.content;

    res.status(200).json({
      success: true,
      data: {
        noteId: note.id,
        noteTitle: note.title,
        question: String(question).trim(),
        answer,
      },
    });
  } catch (error) {
    if (error.response && error.response.data) {
      return res.status(error.response.status || 500).json({
        success: false,
        message: "OpenAI API error",
        error: error.response.data,
      });
    }
    next(error);
  }
};
