const jwt = require("jsonwebtoken");
const prisma = require("../config/db");

const protect = async (req, res, next) => {
  try {
    let token;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        code: "NO_TOKEN",
        message: "Not authorized — no token provided",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded?.id ?? decoded?.sub;

    if (!userId) {
      return res.status(401).json({
        success: false,
        code: "TOKEN_PAYLOAD_INVALID",
        message: "Not authorized — no user id in token",
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: String(userId) },
      select: { id: true, name: true, email: true },
    });

    if (!user) {
      // Valid signature but no row: e.g. DB was reset, user deleted, or token from another environment.
      return res.status(401).json({
        success: false,
        code: "USER_NOT_FOUND",
        message:
          "Session is no longer valid. Please sign in again (your account may have been reset after a database change).",
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      code: "INVALID_TOKEN",
      message: "Not authorized — invalid token",
    });
  }
};

module.exports = protect;
