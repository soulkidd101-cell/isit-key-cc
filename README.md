
# ISIT 300 - Ollama Chat Integration

## Overview

This project extends the existing ISIT 300 development
baseline by adding Ollama and a simple chat interface
through Hono. Users can send messages and receive
AI-generated responses using the gemma3:270m model.

## Technologies Used

- Docker Compose
- Bun
- Hono
- Ollama
- Nginx
- HTML and JavaScript

## Running the Application

Make sure Docker Desktop is running before starting
the application.

Run the following command in the project directory:

```bash
docker compose up --build -d app frontend ollama-init
```

The ollama-init service downloads the required AI model
if it is not already installed. The ollama_data volume
stores the model for future use.

## Application Links

- Chat Interface: http://localhost:3010/chat.html
- Health Check: http://localhost:3010/health
- Ollama Status: http://localhost:3010/api/ollama-status
- Nginx Frontend: http://localhost:8080/chat.html

## Chat Data Flow

1. The user enters a message into chat.html.
2. JavaScript sends a POST request to the Hono /api/chat route.
3. Hono forwards the message to Ollama through the Docker network.
4. Ollama generates a response using the gemma3:270m model.
5. Ollama returns the generated response to Hono.
6. Hono returns the response as JSON.
7. The chat interface displays the response to the user.

## Architecture Diagram

![Ollama Chat Architecture](Chat%20Architecture.drawio.png)

The architecture is organized into four levels:

- Presentation: User interface and browser.
- Application: Hono API and Nginx frontend.
- AI Processing: Ollama and ollama-init.
- Storage: Persistent Ollama model storage.

The diagram uses solid arrows for chat requests and
responses and dashed arrows for supporting operations.

## Testing Results

- Docker Compose configuration validated successfully.
- Hono health check passed.
- Ollama connection verified.
- gemma3:270m model successfully installed.
- Chat interface successfully sends and displays messages.
- Multiple chat requests were tested successfully.

## Stopping the Application

```bash
docker compose down
```

## Security

Ollama runs locally and does not require an API key.
Secrets, passwords, and private keys should not be
included in the repository.
