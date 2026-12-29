# Agent Harness (Go + RAG)

Todo lo que rodea al modelo para que pueda trabajar: ciclo, herramientas, memoria, RAG, permisos y pruebas. Solo usa la biblioteca estándar de Go.

```
Angular ⇄ NestJS (/api/agent) ⇄ agent-harness ⇄ modelo (Ollama, Groq, Gemini, OpenAI)
```

NestJS valida al usuario y firma cada llamada con `HARNESS_API_KEY`. El navegador nunca habla con el harness.

## Arrancar

1. Copia `.env.example` a `.env` y pon la misma `HARNESS_API_KEY` en `app/back/.env`.
2. Con Ollama abierto: `ollama pull all-minilm` y `ollama pull qwen2.5-coder:1.5b`.
3. Desde la raíz del repo: `npm run harness`.

Pruebas: `npm run test:harness`. Evaluaciones con el modelo real, desde esta carpeta: `go run ./cmd/evals` (búsqueda) y `go run ./cmd/evals -agent` (también respuestas; `-n 3` para menos preguntas).

## Dos modos (`AGENT_MODE`)

| Modo | Quién busca | Cuándo |
|---|---|---|
| `context` | El harness busca antes de llamar al modelo | Modelos locales pequeños. Sin calculadora ni memoria larga |
| `tools` | El modelo elige herramientas y repite hasta responder | Modelos que manejan bien herramientas |

`qwen2.5-coder:1.5b` no sabe usar herramientas: en `tools` se las inventa. En `context` acertó 9 de 10 (29/12/2026).

## Qué pasa en cada mensaje

1. `api` comprueba la clave.
2. `memory` carga la conversación y los datos recordados.
3. `promptctx` arma los mensajes sin pasarse de tokens.
4. `agent` pregunta al modelo.
5. Si pide una herramienta, `guardrails` decide: permitir, negar o preguntar a la persona.
6. `tools` la ejecuta y el resultado vuelve al modelo (paso 4).
7. Con la respuesta final, `memory` guarda el turno y `trace` deja constancia de todo.

## Carpetas de `internal`

| Carpeta | Función |
|---|---|
| `agent/` | El ciclo, los perfiles y las aprobaciones pendientes. `prompts/` tiene las instrucciones |
| `llm/` | Conexión con los modelos |
| `tools/` | Lo que el agente puede hacer: `rag_search`, `calculator`, `remember`, `forget_all` (pide aprobación). `external/` queda para servicios de fuera |
| `guardrails/` | Límites, permisos y ocultado de claves |
| `promptctx/` | Qué entra en cada llamada y resumen de lo antiguo |
| `memory/` | Conversaciones y datos recordados |
| `rag/ingestion/` | Limpia y corta los documentos |
| `rag/embeddings/` | Convierte texto en vectores |
| `rag/store/` | Guarda los vectores y compara |
| `rag/retriever/` | Mezcla significado y palabras exactas |
| `trace/` | Una línea JSON por paso en `data/traces/` |
| `evals/` | Preguntas con respuesta conocida |
| `api/`, `config/`, `app/`, `jsonfile/` | HTTP, variables de entorno, unión de las piezas y guardado en archivos |

## API

| Harness | NestJS |
|---|---|
| `POST /chat` | `POST /api/agent/chat` |
| `POST /approvals/{id}` | `POST /api/agent/approvals/:id` |
| `POST /ingest` (texto) | `POST /api/agent/documents` (PDF, TXT o MD) |
| `GET /documents` | `GET /api/agent/documents` |
| `DELETE /documents/{id}` | `DELETE /api/agent/documents/:id` |
| `GET /health` (sin clave) | |

## Límites actuales

- Los datos se guardan en archivos (`data/`), para un solo proceso. Pasar a Postgres con pgvector es implementar `store.Store` y `memory.Store`.
- La respuesta llega completa, no letra a letra.
- Las aprobaciones pendientes se pierden al reiniciar y caducan a los 15 minutos.
- `all-minilm` está entrenado sobre todo en inglés. Al cambiar de modelo de embeddings hay que borrar los documentos y subirlos de nuevo.
