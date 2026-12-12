
const API_BASE = 'http://localhost:3010'

const form = document.getElementById('note-form')
const bodyInput = document.getElementById('note-body')
const notesList = document.getElementById('notes')
const empty = document.getElementById('empty')
const status = document.getElementById('status')
const authBar = document.getElementById('auth-bar')
const notesPanel = document.getElementById('notes-panel')

function setStatus(message, isError = false) {
  status.textContent = message
  status.className = isError ? 'status-error' : ''
}

function formatCreatedAt(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return date.toLocaleString()
}

function showUnauthenticated(message) {
  notesList.replaceChildren()
  empty.hidden = true
  if (notesPanel) {
    notesPanel.hidden = true
  }
  if (authBar) {
    authBar.hidden = false
    authBar.innerHTML = `<p class="status-error">${message}</p>
      <p><a href="/login.html">Log in</a> or <a href="/register.html">register</a> to use notes.</p>`
  }
  setStatus(message, true)
}

function showAuthenticated(email) {
  if (notesPanel) {
    notesPanel.hidden = false
  }
  if (authBar) {
    authBar.hidden = false
    authBar.innerHTML = `<p>Signed in as <strong>${email}</strong>.
      <button type="button" id="logout-btn">Log out</button></p>`
    document.getElementById('logout-btn')?.addEventListener('click', logout)
  }
}

async function apiFetch(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const data = await response.json().catch(() => ({}))
  return { response, data }
}

function isUnauthenticated(response, data) {
  return response.status === 401 || data.error === 'unauthenticated'
}

async function logout() {
  try {
    await apiFetch('/api/logout', { method: 'POST' })
  } catch {
    // still refresh UI
  }
  window.location.href = '/login.html'
}

async function loadNotes() {
  setStatus('Loading notes…')
  try {
    const { response, data } = await apiFetch('/api/notes')

    if (isUnauthenticated(response, data)) {
      showUnauthenticated(data.message || 'Sign in required to access notes.')
      return
    }

    if (!response.ok) {
      throw new Error(data.error || `GET /api/notes failed (${response.status})`)
    }

    const email = data.user?.email || 'signed-in user'
    showAuthenticated(email)

    const notes = Array.isArray(data.notes) ? data.notes : []
    notes.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))

    notesList.replaceChildren()
    empty.hidden = notes.length > 0

    for (const note of notes) {
      const item = document.createElement('li')

      const body = document.createElement('p')
      body.textContent = note.body

      const time = document.createElement('time')
      time.dateTime = note.created_at
      time.textContent = formatCreatedAt(note.created_at)

      const remove = document.createElement('button')
      remove.type = 'button'
      remove.textContent = 'Delete'
      remove.addEventListener('click', () => deleteNote(note.id))

      item.append(body, time, remove)
      notesList.appendChild(item)
    }

    setStatus(notes.length ? `${notes.length} note(s)` : 'No notes yet — add one.')
  } catch (error) {
    empty.hidden = true
    notesList.replaceChildren()
    setStatus(error instanceof Error ? error.message : String(error), true)
  }
}

async function createNote(body) {
  const { response, data } = await apiFetch('/api/notes', {
    method: 'POST',
    body: JSON.stringify({ body }),
  })

  if (isUnauthenticated(response, data)) {
    showUnauthenticated(data.message || 'Sign in required to create notes.')
    throw new Error(data.message || 'unauthenticated')
  }

  if (!response.ok) {
    throw new Error(data.error || `POST /api/notes failed (${response.status})`)
  }
}

async function deleteNote(id) {
  setStatus(`Deleting note ${id}…`)
  try {
    const { response, data } = await apiFetch(`/api/notes/${id}`, { method: 'DELETE' })

    if (isUnauthenticated(response, data)) {
      showUnauthenticated(data.message || 'Sign in required to delete notes.')
      return
    }

    if (!response.ok) {
      throw new Error(data.error || `DELETE /api/notes/${id} failed (${response.status})`)
    }
    await loadNotes()
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error), true)
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const body = bodyInput.value.trim()
  if (!body) {
    setStatus('Note body is required.', true)
    return
  }
  setStatus('Saving…')
  try {
    await createNote(body)
    bodyInput.value = ''
    await loadNotes()
  } catch (error) {
    if (!(error instanceof Error && error.message.includes('unauthenticated'))) {
      setStatus(error instanceof Error ? error.message : String(error), true)
    }
  }
})

loadNotes()


