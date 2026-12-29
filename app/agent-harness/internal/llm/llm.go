// Package llm habla con los modelos. El resto del harness solo conoce la
// interfaz Provider, así que cambiar de proveedor no toca ni el ciclo ni las
// herramientas.
package llm

import (
	"context"
	"encoding/json"
)

const (
	RoleSystem    = "system"
	RoleUser      = "user"
	RoleAssistant = "assistant"
	RoleTool      = "tool"
)

// Message es un turno de la conversación.
type Message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
	// ToolCalls solo aparece en mensajes del asistente.
	ToolCalls []ToolCall `json:"toolCalls,omitempty"`
	// ToolCallID enlaza el resultado de una herramienta con quien la pidió.
	ToolCallID string `json:"toolCallId,omitempty"`
}

// ToolCall es la petición del modelo de usar una herramienta. El modelo no
// ejecuta nada: solo pide.
type ToolCall struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments"`
}

// ToolSpec describe una herramienta para que el modelo sepa usarla.
type ToolSpec struct {
	Name        string
	Description string
	// Parameters es un JSON Schema de tipo object.
	Parameters map[string]any
}

type Request struct {
	Messages []Message
	Tools    []ToolSpec
}

type Usage struct {
	InputTokens  int `json:"inputTokens"`
	OutputTokens int `json:"outputTokens"`
}

func (u *Usage) Add(other Usage) {
	u.InputTokens += other.InputTokens
	u.OutputTokens += other.OutputTokens
}

type Response struct {
	Message Message
	Usage   Usage
}

// Provider es lo único que el harness necesita saber de un modelo.
type Provider interface {
	Chat(ctx context.Context, req Request) (Response, error)
	Model() string
}
