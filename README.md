# NoteMates — Note Sharing App Backend

A REST API backend for a note sharing platform with AI-powered Q&A using OpenAI.

## Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** PostgreSQL
- **ORM:** Prisma
- **Auth:** JWT + bcrypt
- **AI:** OpenAI API (GPT-3.5 Turbo)

## Project Structure

```
├── config/
│   └── db.js                  # Prisma client singleton
├── controllers/
│   ├── authController.js       # Register, Login, Get Profile
│   ├── noteController.js       # CRUD, Like, Download
│   └── aiController.js         # AI Q&A on note content
├── middleware/
│   ├── auth.js                 # JWT authentication guard
│   └── errorHandler.js         # Global error handler (Prisma errors)
├── prisma/
│   └── schema.prisma           # Database schema (User, Note, Like)
├── routes/
│   ├── authRoutes.js
│   ├── noteRoutes.js
│   └── aiRoutes.js
├── generated/                  # Auto-generated Prisma client (gitignored)
├── .env.example
├── prisma.config.ts
├── server.js                   # Entry point
└── package.json
```

## Database Schema

```
User
  ├── id          UUID (PK)
  ├── name        VARCHAR(50)
  ├── email       VARCHAR(255) UNIQUE
  ├── password    TEXT (hashed)
  ├── createdAt   TIMESTAMP
  └── updatedAt   TIMESTAMP

Note
  ├── id            UUID (PK)
  ├── title         VARCHAR(200)
  ├── subject       VARCHAR(100)
  ├── content       TEXT
  ├── fileUrl       TEXT
  ├── downloads     INT (default 0)
  ├── uploadedById  UUID (FK → User)
  ├── createdAt     TIMESTAMP
  └── updatedAt     TIMESTAMP

Like (join table)
  ├── id        UUID (PK)
  ├── userId    UUID (FK → User)
  ├── noteId    UUID (FK → Note)
  ├── createdAt TIMESTAMP
  └── UNIQUE(userId, noteId)
```

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env` file** (copy from `.env.example`):
   ```
   PORT=5000
   DATABASE_URL=postgresql://username:password@localhost:5432/notemates
   JWT_SECRET=your_super_secret_jwt_key_here
   JWT_EXPIRE=7d
   OPENAI_API_KEY=sk-your-openai-api-key-here
   ```

3. **Create the PostgreSQL database:**
   ```bash
   createdb notemates
   ```

4. **Run Prisma migrations:**
   ```bash
   npm run prisma:migrate
   ```
   This creates all tables and generates the Prisma client.

5. **Start the server:**
   ```bash
   npm run dev    # development (with nodemon)
   npm start      # production
   ```

## NPM Scripts

| Script              | Description                          |
|---------------------|--------------------------------------|
| `npm start`         | Start the server                     |
| `npm run dev`       | Start with nodemon (hot reload)      |
| `npm run prisma:generate` | Regenerate Prisma client       |
| `npm run prisma:migrate`  | Run database migrations        |
| `npm run prisma:studio`   | Open Prisma Studio (GUI)       |

## API Endpoints

### Auth
| Method | Endpoint             | Auth | Description         |
|--------|----------------------|------|---------------------|
| POST   | `/api/auth/register` | No   | Register new user   |
| POST   | `/api/auth/login`    | No   | Login user          |
| GET    | `/api/auth/me`       | Yes  | Get current profile |

### Notes
| Method | Endpoint                    | Auth | Description               |
|--------|-----------------------------|------|---------------------------|
| POST   | `/api/notes`                | Yes  | Upload a new note         |
| GET    | `/api/notes`                | No   | Get all notes (paginated) |
| GET    | `/api/notes/:id`            | No   | Get single note           |
| DELETE | `/api/notes/:id`            | Yes  | Delete own note           |
| PATCH  | `/api/notes/:id/download`   | No   | Increment download count  |
| PATCH  | `/api/notes/:id/like`       | Yes  | Toggle like on a note     |

**Query parameters for GET `/api/notes`:**
- `page` — page number (default: 1)
- `limit` — results per page (default: 10)
- `subject` — filter by subject (case-insensitive)
- `search` — search by title (case-insensitive)

### AI
| Method | Endpoint       | Auth | Description                       |
|--------|----------------|------|-----------------------------------|
| POST   | `/api/ai/ask`  | Yes  | Ask AI about a specific note      |

**Request body:**
```json
{
  "noteId": "a1b2c3d4-...",
  "question": "Summarize this note"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "noteId": "a1b2c3d4-...",
    "noteTitle": "Physics Chapter 5",
    "question": "Summarize this note",
    "answer": "This note covers..."
  }
}
```

## Example Requests

### Register
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"John","email":"john@example.com","password":"123456"}'
```

### Upload Note
```bash
curl -X POST http://localhost:5000/api/notes \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"title":"Physics Ch5","subject":"Physics","content":"Newton laws..."}'
```

### Ask AI
```bash
curl -X POST http://localhost:5000/api/ai/ask \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"noteId":"<note_uuid>","question":"What are Newton laws?"}'
```
