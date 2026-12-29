package tools

import (
	"context"
	"errors"
	"strings"

	"worker-job/agent-harness/internal/memory"
)

const maxFactChars = 300

// RememberTool guarda un dato a largo plazo.
type RememberTool struct{ store memory.Store }

func NewRememberTool(s memory.Store) *RememberTool { return &RememberTool{store: s} }

func (t *RememberTool) Name() string { return "remember" }
func (t *RememberTool) Description() string {
	return "Guarda un dato o preferencia del estudiante para futuras conversaciones. Úsala solo si pide recordar algo."
}
func (t *RememberTool) Parameters() map[string]any {
	return textParams("fact", "El dato en una frase corta")
}
func (t *RememberTool) Risk() Risk { return RiskSafe }

func (t *RememberTool) Execute(ctx context.Context, caller Caller, args map[string]any) (Result, error) {
	fact, _ := args["fact"].(string)
	fact = strings.Join(strings.Fields(fact), " ")
	if fact == "" || len([]rune(fact)) > maxFactChars {
		return Result{}, errors.New("el dato debe tener entre 1 y 300 caracteres")
	}
	if err := t.store.AddFact(ctx, caller.UserID, fact); err != nil {
		return Result{}, err
	}
	return Result{Content: "Guardado."}, nil
}

// ForgetTool borra la memoria a largo plazo; por eso exige aprobación.
type ForgetTool struct{ store memory.Store }

func NewForgetTool(s memory.Store) *ForgetTool { return &ForgetTool{store: s} }

func (t *ForgetTool) Name() string { return "forget_all" }
func (t *ForgetTool) Description() string {
	return "Borra todos los datos recordados del estudiante. Úsala solo si lo pide de forma explícita."
}
func (t *ForgetTool) Parameters() map[string]any { return noParams() }
func (t *ForgetTool) Risk() Risk                 { return RiskNeedsApproval }

func (t *ForgetTool) Execute(ctx context.Context, caller Caller, _ map[string]any) (Result, error) {
	if err := t.store.ClearFacts(ctx, caller.UserID); err != nil {
		return Result{}, err
	}
	return Result{Content: "Memoria borrada."}, nil
}
