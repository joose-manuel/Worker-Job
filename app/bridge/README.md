# NEXO Puente (`app/bridge`)

Monolito modular en Go (solo biblioteca estándar, `CGO_ENABLED=0`) que corre en el PC de cada persona para:

1. **Detectar los CLIs de IA locales** (`claude`, `codex`, `agy`, `opencode`, `copilot` nativo o vía OpenCode, y `ollama`) con su versión, estado de sesión y modelos disponibles en vivo.
2. **Conectar directo por WebSocket con Angular** (`ws://127.0.0.1:4317/ws`) durante esta etapa de pruebas (y preparado para enlazar por WSS al Orquestador en la siguiente fase).
3. **Mostrar una isla flotante minimalista tipo Mac** siempre encima del escritorio (nativa Win32 con transparencia por píxel en Windows y `NSWindow + WKWebView` en macOS), con estado de conexión, IAs activas, clientes conectados y contador de tokens en tiempo real.

## Estructura

| Carpeta | Responsabilidad |
|---|---|
| `cmd/bridge/` | Punto de entrada (`--port 4317`, `--no-island`) |
| `internal/protocol/` | Contratos JSON de estado, proveedores, tareas y tokens |
| `internal/state/` | Almacén central thread-safe con suscripciones en memoria |
| `internal/detector/` | Detección paralela de Claude, Codex, Antigravity, OpenCode, Copilot y Ollama |
| `internal/runner/` | Ejecución real de prompts/pruebas, streaming NDJSON, conteo de tokens y filtrado de secretos |
| `internal/ws/` | Servidor WebSocket RFC 6455 en Go puro (sin dependencias externas) |
| `internal/server/` | API HTTP + Hub WebSocket + panel embebido (`/`, `/island`, `/ws`, `/api/*`) |
| `internal/island/` | Isla flotante nativa para Windows (`island_windows.go`) y macOS (`island_darwin.go`) |

## Comandos

```bash
# Ejecutar en desarrollo
go run ./cmd/bridge

# Solo servidor WS sin ventana flotante
go run ./cmd/bridge --no-island

# Pruebas y verificación
go vet ./... && go test ./...

# Compilar binarios descargables (Windows + macOS arm64/amd64 + Linux)
powershell -ExecutionPolicy Bypass -File ./scripts/build-downloads.ps1
```
