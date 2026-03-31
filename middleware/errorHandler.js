const { Prisma } = require("@prisma/client");

const errorHandler = (err, req, res, _next) => {
  console.error(err.stack);

  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal Server Error";

  // Prisma validation error (missing required fields, type errors)
  if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    message = "Invalid data provided — check required fields and types";
  }

  // Prisma known request error (constraint violations, not found, etc.)
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case "P2002": {
        const fields = err.meta?.target?.join(", ") || "unknown";
        statusCode = 400;
        message = `Duplicate value for field: ${fields}`;
        break;
      }
      case "P2025":
        statusCode = 404;
        message = "Record not found";
        break;
      case "P2003":
        statusCode = 400;
        message = "Related record not found — foreign key constraint failed";
        break;
      default:
        statusCode = 400;
        message = err.message;
    }
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
};

module.exports = errorHandler;
