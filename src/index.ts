
import { mkdirSync } from 'node:fs'
import { Database } from 'bun:sqlite'
import { Hono, type Context } from 'hono'
import { cors } from 'hono/cors'
import {randomUUID} from 'node:crypto'
import bcrypt from 'bcryptjs'
import {getCookie, setCookie, deleteCookie} from 'hono/cookie'

type Note = {
  id: number
  body: string
  created_at: string
}

type Message = {
  role: 'user' | 'assistant'
  content: string
}

type Chat = {
  id: number
  title: string
  messages: string
  created_at: string
  updated_at: string
}

type UserRow = {
  id: number
  email: string
  password_hash: string
}

const SESSION_COOKIE = 'session_id'
const IS_SECURE = process.env.NODE_ENV === 'production'

mkdirSync('data', { recursive: true })

const app = new Hono()
const db = new Database('data/app.db')

// Enable CORS globally
app.use('*', cors({
  origin: ['http://localhost:8080', 'http://localhost:3010'],
  allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type'],
  credentials: true,
}))

db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT 'New chat',
    messages TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`)

function getSessionUser(c: Context): { id: number; email: string } | null {
  const sessionId = getCookie(c, SESSION_COOKIE)
  if (!sessionId) {
    return null
  }
  const row = db
    .query(
      `SELECT users.id AS id, users.email AS email
       FROM sessions
       JOIN users ON users.id = sessions.user_id
       WHERE sessions.id = ?`,
    )
    .get(sessionId) as { id: number; email: string } | undefined
  return row ?? null
}

/** Notes CRUD (and similar) require a valid session cookie. */
function requireAuth(c: Context): { id: number; email: string } | Response {
  const user = getSessionUser(c)
  if (!user) {
    return c.json(
      {
        error: 'unauthenticated',
        message: 'Sign in required. Open /login.html, then retry with credentials included.',
      },
      401,
    )
  }
  return user
}

app.get('/health', (c) => c.json({ ok: true }))

// Get all notes, newest first
app.get('/api/notes', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) return auth

  const rows = db.query(
    'SELECT id, body, created_at FROM notes ORDER BY created_at DESC, id DESC'
  ).all() as Note[]

  return c.json({ notes: rows, user: auth })
})

// Create a note
app.post('/api/notes', async (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) return auth

  const body = await c.req.json<{ body?: string }>()

  if (!body.body || body.body.trim().length === 0) {
    return c.json({ error: 'Note body is required' }, 400)
  }

  const result = db.query(
    'INSERT INTO notes (body) VALUES (?)'
  ).run(body.body.trim())

  return c.json({ id: Number(result.lastInsertRowid) }, 201)
})

// Delete a note by ID
app.delete('/api/notes/:id', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) return auth

  const id = Number(c.req.param('id'))

  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ error: 'Invalid note ID' }, 400)
  }

  const result = db.query(
    'DELETE FROM notes WHERE id = ?'
  ).run(id)

  if (result.changes === 0) {
    return c.json({ error: 'Note not found' }, 404)
  }

  return c.json({ success: true })
})

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://ollama:11434"
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "gemma3:270m"

app.get("/api/ollama-status", async (c) => {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`)
    if (!response.ok) {
      return c.json({ ok: false, error: `Ollama returned ${response.status}` }, 503)
    }
    const payload = (await response.json()) as { models?: Array<{ name?: string }> }
    const models = (payload.models ?? [])
      .map((model) => model.name ?? "")
      .filter((name) => name.length > 0)
    return c.json({ ok: true, ollamaUrl: OLLAMA_URL, models })
  } catch (error) {
    return c.json({ ok: false, error: String(error) }, 503)
  }
})


// List all saved chats
app.get('/api/chats', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) return auth

  const chats = db.query(`
    SELECT id, title, updated_at
    FROM chats
    ORDER BY updated_at DESC, id DESC
  `).all()

  return c.json({ chats, user: auth })
})

// Create a new chat
app.post('/api/chats', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) return auth

  const result = db.query(
    'INSERT INTO chats DEFAULT VALUES'
  ).run()

  return c.json({
    id: Number(result.lastInsertRowid),
    user: auth
  }, 201)
})


// Load a chat by ID
app.get('/api/chats/:id', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) return auth

  const id = Number(c.req.param('id'))

  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ error: 'Invalid chat ID' }, 400)
  }

  const chat = db.query(
    'SELECT * FROM chats WHERE id = ?'
  ).get(id) as Chat | null

  if (!chat) {
    return c.json({ error: 'Chat not found' }, 404)
  }

  return c.json({
    ...chat,
    messages: JSON.parse(chat.messages)
  })
})



// Send a message and save the conversation
app.post('/api/chat', async (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) return auth

  const body = await c.req.json<{
    chatId?: number
    message?: string
  }>().catch(() => null)

  const chatId = body?.chatId
  const message = body?.message

  if (
    typeof chatId !== 'number' ||
    !Number.isInteger(chatId) ||
    chatId <= 0
  ) {
    return c.json({ error: 'Invalid chat ID' }, 400)
  }

  if (typeof message !== 'string' || !message.trim()) {
    return c.json({ error: 'Message is required' }, 400)
  }

  // Load the selected conversation
  const chat = db.query(
    'SELECT * FROM chats WHERE id = ?'
  ).get(chatId) as Chat | null

  if (!chat) {
    return c.json({ error: 'Chat not found' }, 404)
  }

  // Load previous messages from SQLite
  const messages: Message[] = JSON.parse(chat.messages)

  // Add the new user message
  messages.push({
    role: 'user',
    content: message.trim()
  })

  try {
    // Send the full conversation to Ollama
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages,
        stream: false
      })
    })

    if (!response.ok) {
      return c.json({
        error: `Ollama returned ${response.status}`
      }, 502)
    }

    const payload = await response.json() as {
      message?: { content?: string }
      error?: string
    }

    if (payload.error) {
      return c.json({ error: payload.error }, 502)
    }

    const reply = payload.message?.content?.trim()

    if (!reply) {
      return c.json({
        error: 'Empty reply from Ollama'
      }, 502)
    }

    // Add Ollama's reply
    messages.push({
      role: 'assistant',
      content: reply
    })

    // Use the first message as the chat title
    const title = chat.title === 'New chat'
      ? message.trim().slice(0, 50)
      : chat.title

    // Save the updated conversation
    db.query(`
      UPDATE chats
      SET title = ?,
          messages = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(title, JSON.stringify(messages), chatId)

    return c.json({
      chatId,
      reply,
      messages,
      source: 'ollama',
      model: OLLAMA_MODEL
    })

  } catch {
    return c.json({
      error: 'Unable to complete chat request'
    }, 503)
  }
})


// Serve the /login page

app.post('/api/login', async (c) => {

  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string
    password?: string
  }

  const email = (body.email ?? '').trim().toLowerCase()
  const password = body.password ?? ''

  if (!email || !password) {
    return c.json({ error: 'email and password are required' }, 400)
  }

  const user = db.query('SELECT id, email, password_hash FROM users WHERE email = ?').get(email) as
    | UserRow
    | undefined
  if (!user) {
    return c.json({ error: 'invalid email or password' }, 401)
  }

  const matches = await bcrypt.compare(password, user.password_hash)
  if (!matches) {
    return c.json({ error: 'invalid email or password' }, 401)
  }

  const sessionId = randomUUID()
  db.query('INSERT INTO sessions (id, user_id) VALUES (?, ?)').run(sessionId, user.id)

  setCookie(c, SESSION_COOKIE, sessionId, {
    httpOnly: true,
    path: '/',
    sameSite: 'Lax',
    secure: IS_SECURE,
  })

  return c.json({ ok: true, email: user.email })
})

app.post('/api/register', async (c) => {
  const body = (await c.req.json().catch(() =>({}))) as {
    email ?: string
    password ?: string  
  }
  

  const email = (body.email ?? ''). trim(). toLowerCase()
  const password = body. password ?? ''

  if(!email || !password) {
    return c.json({error: 'email and password fields are required'}, 400)
  }

  if(password.length < 8) {
    return c.json({error: 'password must be at least 8 characters'}, 400)
  }

  const existing = db.query('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined
  if(existing) {
    return c.json({error: 'email already in use'}, 409)
  }

  const password_hash = await bcrypt.hash(password, 10)
  const result = db.query('INSERT INTO users (email, password_hash) VALUES (?, ?) ').run(email, password_hash)

  return c.json({ok: true, id: Number(result.lastInsertRowid), email }, 201)


})

app.get('/api/me', (c) => {
const user = getSessionUser(c)
if(!user) {
  return c.json({error: 'user not authenticated'}, 401)
}

return c.json({ok: true, email: user.email, id: user.id, CAN_EDIT: true, CAN_VIEW: true, CAN_DELETE: false})
})

app.post('/api/logout', (c) => {
  const sessionId = getCookie(c, SESSION_COOKIE)
  if(sessionId)
    db.query('DELETE FROM sessions where id = ?').run(sessionId)

deleteCookie(c, SESSION_COOKIE, { path: '/'})
  return c.json({ ok: true })
})



export default {
  port: 3000,
  hostname: '0.0.0.0',
  fetch: app.fetch,
}
