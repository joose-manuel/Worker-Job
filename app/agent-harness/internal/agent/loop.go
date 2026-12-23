package agent

import (
	"context"

	"worker-job/agent-harness/internal/tools"
)

type RunRequest struct {
	UserID    string
	SubjectID string
	Prompt    string
}

type RunResult struct {
	Answer string   `json:"answer"`
	Steps  []string `json:"steps"`
}

// Loop ejecuta el ciclo agéntico (Plan -> Act/Tool -> Observe -> Answer).
type Loop struct {
	maxSteps int
	tools    *tools.Registry
}

func NewLoop(maxSteps int, registry *tools.Registry) *Loop {
	return &Loop{
		maxSteps: maxSteps,
		tools:    registry,
	}
}

func (l *Loop) Run(ctx context.Context, req RunRequest) (RunResult, error) {
	_ = ctx
	return RunResult{
		Answer: "Agent harness inicializado. Conecta un proveedor LLM en internal/llm y un vector store en internal/rag/store.",
		Steps:  []string{"plan", "tools:" + l.tools.NamesSummary()},
	}, nil
}
