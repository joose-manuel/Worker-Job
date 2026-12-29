// Package promptctx decide qué entra en cada llamada al modelo: instrucciones,
// memoria, resumen e historial reciente, sin pasarse del presupuesto de tokens.
package promptctx

import (
	"context"
	"fmt"
	"strings"

	"worker-job/agent-harness/internal/llm"
	"worker-job/agent-harness/internal/memory"
)

type Builder struct {
	// HistoryTokens es el presupuesto para el historial de la conversación.
	HistoryTokens int
}

// EstimateTokens aproxima por longitud. Cada modelo cuenta distinto; aquí basta
// con no pasarse.
func EstimateTokens(s string) int { return len([]rune(s))/3 + 4 }

// Build arma los mensajes. Lo estable va primero y lo que cambia al final.
func (b Builder) Build(system string, facts []memory.Fact, s memory.Session, prompt string) []llm.Message {
	var sb strings.Builder
	sb.WriteString(strings.TrimSpace(system))
	if len(facts) > 0 {
		sb.WriteString("\n\n## Datos recordados del estudiante\n")
		for _, f := range facts {
			sb.WriteString("- " + f.Text + "\n")
		}
	}
	if s.Summary != "" {
		sb.WriteString("\n\n## Resumen de lo hablado antes\n" + s.Summary)
	}

	messages := []llm.Message{{Role: llm.RoleSystem, Content: sb.String()}}
	messages = append(messages, s.Messages[b.keepFrom(s.Messages):]...)
	return append(messages, llm.Message{Role: llm.RoleUser, Content: prompt})
}

// keepFrom devuelve desde qué mensaje cabe el historial, empezando siempre en
// un turno del usuario para no dejar una respuesta sin su pregunta.
func (b Builder) keepFrom(history []llm.Message) int {
	total, from := 0, len(history)
	for i := len(history) - 1; i >= 0; i-- {
		total += EstimateTokens(history[i].Content)
		if total > b.HistoryTokens {
			break
		}
		if history[i].Role == llm.RoleUser {
			from = i
		}
	}
	return from
}

const summaryPrompt = "Resume esta conversación en español, en menos de 150 palabras. Conserva datos, decisiones y tareas pendientes. No añadas nada que no esté."

// Compact resume los turnos que ya no caben. Si el resumen falla, la sesión
// queda como estaba: se pierde ahorro, no información.
func (b Builder) Compact(ctx context.Context, provider llm.Provider, s memory.Session) (memory.Session, llm.Usage, error) {
	from := b.keepFrom(s.Messages)
	if from == 0 {
		return s, llm.Usage{}, nil
	}
	var sb strings.Builder
	if s.Summary != "" {
		fmt.Fprintf(&sb, "Resumen anterior: %s\n\n", s.Summary)
	}
	for _, m := range s.Messages[:from] {
		fmt.Fprintf(&sb, "%s: %s\n", m.Role, m.Content)
	}
	res, err := provider.Chat(ctx, llm.Request{Messages: []llm.Message{
		{Role: llm.RoleSystem, Content: summaryPrompt},
		{Role: llm.RoleUser, Content: sb.String()},
	}})
	if err != nil {
		return s, llm.Usage{}, err
	}
	if res.Message.Content == "" {
		return s, res.Usage, nil
	}
	return memory.Session{
		Summary:  res.Message.Content,
		Messages: append([]llm.Message(nil), s.Messages[from:]...),
	}, res.Usage, nil
}
