# Agent Harness (Go + RAG)

Monolito en Go para el arnés agéntico y el pipeline RAG de la plataforma (Universidad + Empleo).

## Estructura

- `cmd/server/` — Entrypoint HTTP del servicio.
- `internal/config/` — Carga de configuración desde variables de entorno.
- `internal/api/` — Endpoints HTTP (`/health`, `/chat`, `/ingest`).
- `internal/agent/` — Ciclo agéntico (planner, loop con guardrails, estado y prompts).
- `internal/rag/` — Pipeline RAG (ingestión, embeddings, store vectorial y retriever).
- `internal/tools/` — Herramientas invocables por el agente (incluye `rag_search` y conectores externos).
- `internal/memory/` — Memoria de conversación por usuario/sesión.
- `internal/llm/` — Adaptadores de proveedores LLM (Groq, OpenAI, Gemini, Ollama).
- `internal/evals/` — Evaluaciones de calidad del RAG y del agente.

## Ejecutar en local

```bash
go run ./cmd/server
```
