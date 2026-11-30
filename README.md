
# ISIT 300 - Ollama Persistent Chat

## Overview

This project extends the ISIT 300 development baseline by
integrating Ollama with Hono and creating a persistent AI
chat application.

Users can send messages, receive AI-generated responses,
create multiple conversations, and resume previously saved
chats. Conversation history is managed by Hono and stored
in SQLite.

The original notes dashboard remains functional.

## Technologies Used

- Docker Compose
- Bun
- Hono
- Ollama
- Gemma 3 (gemma3:270m)
- SQLite
- Nginx
- Caddy
- HTML
- CSS
- JavaScript
- TypeScript

## Features

### Week 11 - Ollama Integration

- Ollama integrated into the Docker Compose stack.
- Automatic AI model downloading through ollama-init.
- Persistent AI model storage.
- Hono API route for communicating with Ollama.
- Chat interface for sending and displaying messages.
- Ollama connection and model status endpoint.

### Week 12 - Persistent Chat

- Redesigned chat interface.
- Personalized deep red, purple, blue, and gold color scheme.
- Separate user and assistant message bubbles.
- Scrollable message area.
- Saved conversation sidebar.
- Active conversation highlighting.
- Ability to create new conversations.
- Animated waiting indicator while Ollama generates a response.
- Disabled textarea and Send button while waiting.
- Prevention of duplicate submissions.
- Conversation history stored in SQLite.
- Ability to load and resume previous conversations.
- Conversation history preserved after browser refresh.

## Running the Application

Make sure Docker Desktop is running.

Open a terminal in the project directory and run:

```bash
docker compose up --build -d app frontend ollama-init
```

The ollama-init service downloads the gemma3:270m model
if it is not already installed.

The ollama_data volume stores the downloaded model so it
can be reused when the containers restart.

Check the container status:

```bash
docker compose ps -a
```

The ollama-init container should exit with code 0 after
successfully preparing the model.

## Application Links

| Page | URL |
|------|-----|
| Chat Interface | http://localhost:3010/chat.html |
| Health Check | http://localhost:3010/health |
| Ollama Status | http://localhost:3010/api/ollama-status |
| Saved Chats API | http://localhost:3010/api/chats |
| Nginx Chat Interface | http://localhost:8080/chat.html |

## Architecture Diagram

### Week 11 - Ollama Chat Architecture

![Ollama Chat Architecture](Chat%20Architecture.drawio.png)

The original chat architecture is organized into four levels:

1. Presentation - User interface and browser.
2. Application - Hono API and Nginx frontend.
3. AI Processing - Ollama and ollama-init.
4. Storage - Persistent Ollama model storage.

Solid arrows represent chat requests and responses.
Dashed arrows represent supporting operations.

Week 12 extends this architecture by adding persistent
conversation storage through Hono and SQLite.

## Persistent Chat Data Flow

1. The user creates or selects a conversation.
2. The browser sends the chat ID and new user message to Hono.
3. Hono loads the existing conversation history from SQLite.
4. Hono adds the new user message to the messages array.
5. Hono sends the conversation history to Ollama.
6. Ollama generates a response using gemma3:270m.
7. Hono adds the assistant response to the messages array.
8. Hono saves the updated conversation in SQLite.
9. Hono returns the updated conversation to the browser.
10. The chat interface displays the messages and unlocks
    the input controls.

When the page is refreshed, the browser retrieves the saved
conversations from Hono.

## SQLite Database

The application uses the existing SQLite database located
at data/app.db.

The database contains two tables:

- notes - Stores notes from the original baseline application.
- chats - Stores persistent AI conversations.

### Chats Table

| Column | Data Type | Purpose |
|--------|-----------|---------|
| id | INTEGER | Unique conversation identifier |
| title | TEXT | Conversation title |
| messages | TEXT | JSON array of conversation messages |
| created_at | TEXT | Conversation creation timestamp |
| updated_at | TEXT | Most recent conversation update |

The messages column stores a JSON array containing user
and assistant messages.

Example:

```json
[
  {
    "role": "user",
    "content": "What is Docker?"
  },
  {
    "role": "assistant",
    "content": "Docker is a containerization platform."
  }
]
```

Hono manages and updates the messages array. The browser
sends only the selected chat ID and the new user message
instead of maintaining the entire conversation history.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /health | Checks whether Hono is running |
| GET | /api/ollama-status | Checks Ollama and installed models |
| GET | /api/chats | Lists saved conversations |
| POST | /api/chats | Creates a new conversation |
| GET | /api/chats/:id | Loads a specific conversation |
| POST | /api/chat | Sends a message and saves the response |
| GET | /api/notes | Retrieves saved notes |
| POST | /api/notes | Creates a note |
| DELETE | /api/notes/:id | Deletes a note |

### Chat Request Example

The client sends the active conversation ID and a new message:

```json
{
  "chatId": 1,
  "message": "What is Docker?"
}
```

Hono retrieves the selected conversation from SQLite,
communicates with Ollama, and saves the updated messages.

## Chat Interface Design

The chat interface uses a personalized color scheme.

| Color | Purpose |
|-------|---------|
| Deep Red | User messages and New Chat button |
| Deep Purple | Header and active conversation |
| Deep Blue | Ollama message bubbles |
| Gold | Send button, waiting animation, and accents |
| Dark Background | Main interface and sidebar |

The interface uses a sidebar for saved conversations,
a scrollable message area, and a message form at the bottom.

While Ollama is generating a response, animated gold dots
are displayed and submission controls are disabled to
prevent duplicate requests.

## Testing Results

### Week 11

- Docker Compose configuration validated successfully.
- Docker containers started successfully.
- Hono health check passed.
- Ollama connection verified.
- gemma3:270m model successfully installed.
- Chat interface successfully sent and displayed messages.
- Multiple chat requests were tested successfully.

### Week 12

- TypeScript validation passed.
- SQLite chats table created successfully.
- Multiple conversations created successfully.
- User and assistant messages displayed correctly.
- Waiting animation and submit lock verified.
- Controls became enabled after receiving responses.
- Saved conversations remained after a hard browser refresh.
- Previous conversations were successfully selected and resumed.
- Follow-up messages were saved under the correct chat ID.
- Original messages remained stored after follow-up requests.
- SQLite messages, chat IDs, and timestamps were verified
  through the Hono API.

## Stopping the Application

Run the following command:

```bash
docker compose down
```

The downloaded Ollama model and locally stored SQLite
conversations remain available when the application
is restarted.

## Security

Ollama runs locally and does not require an external API key.

The local SQLite database, dependencies, certificates,
private keys, and environment files are excluded from
current Git tracking through .gitignore.

Authentication is outside the scope of Week 12 and is
not implemented in this update.
