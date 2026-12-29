// Package tools contiene lo que el agente puede hacer. El modelo pide una
// herramienta por su nombre y el harness decide si la ejecuta.
package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"

	"worker-job/agent-harness/internal/llm"
)

// Caller dice en nombre de quién se ejecuta. Lo rellena el servidor a partir
// de la sesión autenticada; NUNCA sale de los argumentos que escribe el modelo,
// o bastaría con convencerlo para leer documentos de otra persona.
type Caller struct {
	UserID    string
	SubjectID string
}

// Risk indica si una herramienta puede ejecutarse sola.
type Risk int

const (
	// RiskSafe: solo lee, o su efecto es menor y reversible.
	RiskSafe Risk = iota
	// RiskNeedsApproval: borra o cambia algo; una persona debe aceptarlo.
	RiskNeedsApproval
)

type Source struct {
	DocumentID string  `json:"documentId"`
	SubjectID  string  `json:"subjectId"`
	Name       string  `json:"name"`
	Score      float64 `json:"score"`
}

// Result es lo que ve el modelo (Content) y lo que se muestra al usuario
// como referencia (Sources).
type Result struct {
	Content any
	Sources []Source
}

type Tool interface {
	Name() string
	Description() string
	// Parameters es el JSON Schema de los argumentos. Sin él, el modelo adivina.
	Parameters() map[string]any
	Risk() Risk
	Execute(ctx context.Context, caller Caller, args map[string]any) (Result, error)
}

type Registry struct {
	items map[string]Tool
}

func NewRegistry() *Registry {
	return &Registry{items: make(map[string]Tool)}
}

func (r *Registry) Register(t Tool) {
	r.items[t.Name()] = t
}

func (r *Registry) Get(name string) (Tool, bool) {
	t, ok := r.items[name]
	return t, ok
}

// Specs describe las herramientas para el modelo, siempre en el mismo orden:
// así el proveedor puede reutilizar su caché del prompt.
func (r *Registry) Specs() []llm.ToolSpec {
	specs := make([]llm.ToolSpec, 0, len(r.items))
	for _, t := range r.items {
		specs = append(specs, llm.ToolSpec{Name: t.Name(), Description: t.Description(), Parameters: t.Parameters()})
	}
	sort.Slice(specs, func(i, j int) bool { return specs[i].Name < specs[j].Name })
	return specs
}

// ParseArgs convierte y comprueba los argumentos contra el esquema. El error
// vuelve al modelo como observación para que lo corrija.
func ParseArgs(t Tool, raw json.RawMessage) (map[string]any, error) {
	args := map[string]any{}
	if err := json.Unmarshal(raw, &args); err != nil {
		return nil, fmt.Errorf("los argumentos no son un objeto JSON válido")
	}
	schema := t.Parameters()
	props, _ := schema["properties"].(map[string]any)
	for name, value := range args {
		prop, ok := props[name].(map[string]any)
		if !ok {
			return nil, fmt.Errorf("el argumento %q no existe en %s", name, t.Name())
		}
		if prop["type"] == "string" {
			if _, ok := value.(string); !ok {
				return nil, fmt.Errorf("el argumento %q debe ser texto", name)
			}
		}
	}
	required, _ := schema["required"].([]string)
	for _, name := range required {
		if s, ok := args[name].(string); !ok || s == "" {
			return nil, fmt.Errorf("falta el argumento %q", name)
		}
	}
	return args, nil
}

// textParams arma el esquema de una herramienta con un solo texto obligatorio.
func textParams(name, description string) map[string]any {
	return map[string]any{
		"type":                 "object",
		"properties":           map[string]any{name: map[string]any{"type": "string", "description": description}},
		"required":             []string{name},
		"additionalProperties": false,
	}
}

func noParams() map[string]any {
	return map[string]any{"type": "object", "properties": map[string]any{}, "additionalProperties": false}
}
