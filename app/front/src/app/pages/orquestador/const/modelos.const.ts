import { Modelo, Proveedor } from '../interfaces';

/*
 * Nombres tomados de la documentación oficial el 28/12/2026 (ver `fuente`).
 * Cambian a menudo: en la versión real el puente los pedirá a cada herramienta.
 * El nivel de coste y las puntuaciones son valores de EJEMPLO para el enrutado.
 */
export const PROVEEDORES: Proveedor[] = [
  {
    id: 'claude', nombre: 'Claude Code', color: '#fbbf24', avatar: 'architect', comando: 'claude', conexion: 'claude -p (JSON)',
    descripcion: 'Planificación, arquitectura y revisión de código.', fuente: 'https://code.claude.com/docs/en/model-config',
  },
  {
    id: 'codex', nombre: 'Codex', color: '#22d3ee', avatar: 'scientist', comando: 'codex', conexion: 'codex exec --json',
    descripcion: 'Lógica, refactorización y pruebas.', fuente: 'https://learn.chatgpt.com/docs/models',
  },
  {
    id: 'antigravity', nombre: 'Antigravity', color: '#c084fc', avatar: 'research', comando: 'agy', conexion: 'agy acp',
    descripcion: 'Interfaces y tareas de varios pasos. Modelos del plan Pro.', fuente: 'https://antigravity.google/docs/models',
  },
  {
    id: 'opencode', nombre: 'OpenCode', color: '#4ade80', avatar: 'writer', comando: 'opencode', conexion: 'opencode run --format json',
    descripcion: 'Modelos gratuitos o locales para gastar menos.', fuente: 'https://opencode.ai/docs/zen',
  },
  {
    id: 'copilot', nombre: 'GitHub Copilot', color: '#60a5fa', avatar: 'mentor', comando: 'copilot', conexion: 'copilot / opencode',
    descripcion: 'Modelos de GitHub Copilot CLI o vinculados por OpenCode.', fuente: 'https://docs.github.com/en/copilot',
  },
  {
    id: 'ollama', nombre: 'Ollama (local)', color: '#f472b6', avatar: 'scientist', comando: 'ollama', conexion: 'http://127.0.0.1:11434',
    descripcion: 'Modelos locales privados ejecutados directamente en tu PC.', fuente: 'https://ollama.com/library',
  },
];

/** `p`: arquitectura, interfaz, lógica, datos, pruebas, docs, revisión. */
function m(proveedorId: string, id: string, nombre: string, coste: Modelo['coste'], ideal: string, p: number[]): Modelo {
  const [arquitectura, interfaz, logica, datos, pruebas, docs, revision] = p;
  return { id, nombre, proveedorId, coste, ideal, fortalezas: { arquitectura, interfaz, logica, datos, pruebas, docs, revision } };
}

export const MODELOS: Modelo[] = [
  m('claude', 'claude-fable-5-2', 'Fable 5.2', 3, 'Lo más difícil y largo', [10, 9, 9, 9, 8, 9, 10]),
  m('claude', 'claude-opus-5-6', 'Opus 5.6', 3, 'Código complejo de varios pasos', [9, 9, 9, 9, 8, 8, 9]),
  m('claude', 'claude-sonnet-5-6', 'Sonnet 5.6', 2, 'Tareas acotadas y ligeras', [8, 8, 8, 8, 8, 8, 8]),
  m('claude', 'claude-haiku-5-5', 'Haiku 5.5', 1, 'Tareas simples y rápidas', [5, 6, 6, 5, 7, 7, 5]),
  m('codex', 'gpt-6.3-astra', 'GPT-6.3 Astra', 3, 'Trabajo exigente de varios pasos', [9, 8, 10, 9, 9, 8, 9]),
  m('codex', 'gpt-6.2-astra', 'GPT-6.2 Astra', 3, 'Código complejo e investigación', [9, 7, 9, 9, 9, 7, 9]),
  m('codex', 'gpt-6.2-sol', 'GPT-6.2 Sol', 2, 'Trabajo diario: editar código y planes', [7, 7, 8, 8, 9, 7, 7]),
  m('codex', 'gpt-6.1-terra', 'GPT-6.1 Terra', 1, 'Rápido: textos y comprensión visual', [5, 7, 6, 6, 7, 8, 5]),
  m('codex', 'gpt-6-luna', 'GPT-6 Luna', 1, 'Mucho volumen: resumir y extraer', [4, 5, 6, 5, 6, 7, 4]),
  m('antigravity', 'gemini-pro-orchestrator', 'Orchestrator', 3, 'Planifica con un modelo y ejecuta con otro', [9, 9, 8, 8, 8, 8, 8]),
  m('antigravity', 'gemini-neon', 'Gemini Neon', 3, 'Máxima profundidad de razonamiento', [9, 9, 9, 8, 8, 8, 9]),
  m('antigravity', 'gemini-carbon', 'Gemini Carbon', 2, 'Sin descripción oficial', [7, 9, 7, 7, 7, 8, 7]),
  m('antigravity', 'gemini-helium', 'Gemini Helium', 1, 'Ejecución rápida y subagentes en paralelo', [5, 8, 7, 6, 7, 7, 5]),
  m('antigravity', 'gemini-hydrogen', 'Gemini Hydrogen', 1, 'Mantenimiento y pruebas unitarias', [4, 6, 6, 5, 8, 7, 4]),
  m('antigravity', 'agy-claude-opus-5-5', 'Claude Opus 5.5', 3, 'Claude dentro de Antigravity', [9, 8, 9, 8, 8, 8, 9]),
  m('antigravity', 'agy-claude-sonnet-5-5', 'Claude Sonnet 5.5', 2, 'Claude dentro de Antigravity', [7, 8, 8, 7, 8, 8, 7]),
  m('opencode', 'big-pickle', 'Big Pickle', 0, 'Gratuito', [5, 7, 7, 6, 7, 7, 5]),
  m('opencode', 'deepseek-v4.1-flash-free', 'DeepSeek V4.1 Flash', 0, 'Gratuito', [6, 6, 7, 7, 7, 7, 6]),
  m('opencode', 'mimo-v2.6-flash-free', 'MiMo-V2.6-Flash', 0, 'Gratuito', [4, 6, 6, 5, 7, 7, 4]),
  m('opencode', 'nemotron-3.5-lightning-free', 'Nemotron 3.5 Lightning', 0, 'Gratuito', [5, 5, 6, 6, 7, 8, 5]),
  m('opencode', 'hy4-flash-free', 'Hy4.1 Flash', 0, 'Gratuito', [4, 5, 6, 5, 6, 7, 4]),
  m('copilot', 'github-copilot/auto', 'Copilot Auto', 1, 'Modelos incluidos en tu plan Copilot', [7, 7, 8, 7, 8, 7, 7]),
  m('ollama', 'ollama-local', 'Ollama (local)', 0, 'Privado; depende de tu PC', [3, 4, 5, 4, 6, 7, 3]),
];

export const SUPREMO_MODELO = 'Opus 5.6';

export function modeloPorId(id: string): Modelo | undefined {
  return MODELOS.find((x) => x.id === id);
}

export function proveedorDe(modeloId: string): Proveedor {
  return PROVEEDORES.find((p) => p.id === modeloPorId(modeloId)?.proveedorId) ?? PROVEEDORES[0];
}
