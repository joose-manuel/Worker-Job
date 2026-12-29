# Orquestador de agentes — Plan

## 1. Qué es

Un apartado de NEXO para programar desde la web usando varios agentes de código (Claude Code, Codex, Antigravity, OpenCode), que trabajan en el PC de su dueño. Un **Agente Supremo** recibe el objetivo, lo divide, elige quién y con qué modelo hace cada parte y evita que se pisen. Los invitados colaboran por git y ven chats y avance.

## 2. Orden de trabajo

| Etapa | Entrega | Estado |
|---|---|---|
| A. Frontend | Apartados completos con datos simulados | En revisión |
| B. Lógica | Orquestador y puente en Go, API en NestJS | Pendiente |
| C. Base de datos | Tablas en la única migración (`AGENTS.md`) | Pendiente |

## 3. Arquitectura

```
Angular ⇄ NestJS ⇄ Orquestador (Go) ⇄ Puente (Go, PC de cada persona) → agentes → repo local → git remoto
```

| Pieza | Carpeta | Responsabilidad |
|---|---|---|
| Interfaz | `app/front/src/app/pages/orquestador` | Espacios de trabajo, chat, escena 3D, aprobaciones |
| API | `app/back/src/modules/orchestrator` | Usuarios, invitaciones, permisos, historial |
| Orquestador | `app/orchestrator` | Reglas, plan, enrutado, cola y bloqueos |
| Puente | `app/bridge` | Lanza cada agente con la sesión de su dueño y transmite eventos |

`app/agent-harness` es el motor de agentes propio: hoy da vida al tutor de Materias (`/api/agent`) y será también el cerebro del Supremo, con otro perfil (instrucciones y herramientas como `crear_tarea`). El orquestador lo llamará por HTTP y validará sus decisiones con reglas fijas. Ver `app/agent-harness/README.md`.

**Transporte:** WebSocket seguro iniciado por el puente (no se abren puertos en el PC).

**Control de agentes:** ACP donde exista (`agy acp`, OpenCode); `claude -p` y `codex exec --json` como alternativa. Hay que validar cada uno al construir el puente.

## 4. Agente Supremo

Ciclo: **recibir → planear → asignar → vigilar → revisar → integrar**.

1. Divide el objetivo en tareas con tipo (arquitectura, interfaz, lógica, pruebas, documentación, base de datos), archivos previstos y dependencias.
2. Elige agente y modelo según el tipo de tarea y el modo de gasto.
3. Bloquea los archivos: si dos tareas tocan lo mismo, la segunda espera.
4. Pide aprobación humana para acciones delicadas.
5. Revisa el resultado con un modelo distinto del que lo escribió.

### Modos de gasto

| Modo | Criterio |
|---|---|
| Ahorro | Todo lo posible va a OpenCode (gratuitos o locales); lo premium solo si la tarea es difícil |
| Equilibrado | Cada tarea al modelo más económico que la resuelva bien |
| Máximo | El mejor modelo disponible para cada tipo |

La lista de modelos **no se escribe a mano** en la versión real: el puente la consulta a cada herramienta. Las puntuaciones por tipo de tarea empiezan como configuración editable y se ajustan con los resultados (aprobado, rechazado, reintentos).

El ahorro de tokens sale de tres cosas: delegar lo sencillo a modelos gratuitos o locales, pasar a cada agente solo el contexto de su tarea y no repetir trabajo.

## 5. Reglas

1. Cada quien manda solo en sus agentes. Para usar el agente de otra persona se le asigna la tarea y ella la acepta.
2. No se comparten contraseñas, tokens ni suscripciones; el orquestador no los guarda.
3. Una tarea, una rama (`tarea/…`) y su propio *worktree*.
4. Nada llega a la rama principal sin aprobación humana.
5. El puente solo trabaja en carpetas autorizadas.
6. Borrar, instalar, desplegar o tocar la base de datos pide aprobación.
7. Claves y `.env` se filtran antes de enviar nada a la web (el filtro no es infalible).
8. Toda tarea tiene límite de tiempo y botón de detener.

## 6. Interfaz (etapa A)

Todo funciona con datos simulados que se guardan en el navegador (`localStorage`).

| Ruta | Qué hace |
|---|---|
| `/orquestador` | Espacios de trabajo con filtros, búsqueda y páginas |
| `/orquestador/nuevo` | Crear un espacio en tres pasos: nombre, objetivo, y modo de gasto con equipo |
| `/orquestador/espacio/:id` | Espacio de trabajo: chat con el Supremo y panel de actividad |
| `/orquestador/agentes` | Equipo de agentes por páginas |
| `/orquestador/agentes/:id` | Editor: identidad, modelo, instrucciones y permisos (`nuevo` para crear) |
| `/orquestador/modelos` | Modelos por proveedor, encender o apagar, a quién elegiría el Supremo |
| `/orquestador/equipo` | Personas, invitaciones, repositorio y espacios compartidos |

- **El chat es la pantalla principal** y se comporta como «Nueva conversación»: sin burbujas, personaje centrado, onda de píxeles y cuadro de texto que se aparta mientras el agente responde (no mientras los demás trabajan).
- **Poco ruido:** el plan va plegado y cerrado solo muestra las tareas en marcha. Sobre el cuadro aparece una única acción siguiente: empezar, reanudar, aprobar o revisar.
- **Actividad bajo demanda:** Agentes (3D), Terminales o Cambios se abren desde el encabezado. Al empezar el trabajo se abre la escena 3D. Se puede ampliar; en móvil sustituye al chat.
- **Menú lateral:** se contrae al entrar a un espacio y vuelve a su estado al salir.
- **Escena 3D** (`components/escena-3d`): proyección propia, sin librerías. El Supremo en el centro y una figura por agente. El aro del suelo es su avance, la línea en movimiento es trabajo delegado y el ámbar pide respuesta. Se gira, se acerca y se mueven los agentes; el sitio se guarda en el espacio.
- **Agentes:** cada tarea conecta un agente del equipo si encaja; si no, el Supremo genera uno, que se puede guardar.
- **Varios espacios** avanzan a la vez. Al recargar la página quedan en pausa.
- **Cambios:** se aprueba agente por agente; las ramas solo se unen con todo aprobado.
- **Descargar puente:** ventana visible; la descarga llega en la etapa B.
- **Componentes nuevos reutilizables:** `ui-modal`, `ui-pagination`, `ui-composer`.
- Respeta el ajuste de animaciones de la app.

### Reglas visuales (toda la app)

- Botón principal: texto blanco sobre verde oscuro (`--btn-primary-*` en `styles/tokens.css`, contraste 5:1). Uno por pantalla.
- Texto desde 12 px en los componentes; 14 a 15 px para leer.
- Grosor máximo 500 en textos pequeños: con más, la fuente cierra la «c» y parece una «o».
- Los números usan Silkscreen, porque en Pixelify Sans se confunden el 2, 3, 5 y 8.
- Las barras de desplazamiento solo se ven al desplazar y se ocultan en 1,1 s (`ScrollDiscretoService`).

### Notas técnicas

- La sección usa `ngSkipHydration`: los datos están en el navegador y el HTML del servidor no coincide con ellos.

Los nombres de los modelos salen de la documentación oficial (28/12/2026). El gasto y las notas por tarea son valores de ejemplo.

## 7. Fases de la etapa B

1. Un usuario, OpenCode, una carpeta, respuesta en vivo.
2. Claude, Codex y Antigravity.
3. Ramas, bloqueos, cambios visibles y aprobaciones.
4. Invitados y chats compartidos.
5. Opcional: RAG sobre el proyecto.

## 8. Tablas previstas (etapa C)

`orch_projects`, `orch_members`, `orch_bridges`, `orch_missions`, `orch_tasks`, `orch_messages`, `orch_approvals`, `orch_file_locks`.

## 9. Decisiones abiertas

- Qué modelo usa el Supremo dentro del harness. Necesita uno que maneje bien las herramientas.
- Dónde se despliega el orquestador en Go.
