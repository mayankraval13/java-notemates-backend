const axios = require("axios");
const prisma = require("../config/db");

// @desc    Ask AI a question based on a specific note's content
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

    if (!note.content || note.content.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "This note has no text content to analyze",
      });
    }

    const systemPrompt = `You are a helpful study assistant. Answer questions ONLY based on the following note content. If the answer cannot be found in the note, say "The answer is not available in this note."\n\n--- NOTE ---\nTitle: ${note.title}\nSubject: ${note.subject}\nContent:\n${note.content}\n--- END NOTE ---`;

    const response = await axios.post(
      "https://api.openai.com/v1/chat/completions",
      {
        model: "gpt-3.5-turbo",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: question },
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
        question,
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
