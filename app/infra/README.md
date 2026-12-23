# Infra

Servicios de infraestructura local para desarrollo:

- **PostgreSQL 16 + pgvector** (base principal y embeddings para RAG).
- **Redis 7** (cola/caché para ingestión y sesiones del agente).

## Levantar servicios

```bash
docker compose -f app/infra/docker-compose.yml up -d
```
