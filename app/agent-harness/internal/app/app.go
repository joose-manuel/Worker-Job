// Package app une las piezas. Lo comparten el servidor y las evaluaciones para
// que se evalúe exactamente lo mismo que se ejecuta.
package app

import (
	"path/filepath"

	"worker-job/agent-harness/internal/agent"
	"worker-job/agent-harness/internal/config"
	"worker-job/agent-harness/internal/guardrails"
	"worker-job/agent-harness/internal/llm"
	"worker-job/agent-harness/internal/memory"
	"worker-job/agent-harness/internal/promptctx"
	"worker-job/agent-harness/internal/rag/embeddings"
	"worker-job/agent-harness/internal/rag/ingestion"
	"worker-job/agent-harness/internal/rag/retriever"
	"worker-job/agent-harness/internal/rag/store"
	"worker-job/agent-harness/internal/tools"
	"worker-job/agent-harness/internal/trace"
)

type App struct {
	Loop      *agent.Loop
	Ingestor  *ingestion.Ingestor
	Store     store.Store
	Retriever retriever.Retriever
}

func New(cfg config.Config) *App {
	embedder := embeddings.NewOpenAICompatible(cfg.Embed.BaseURL, cfg.Embed.APIKey, cfg.Embed.Name)
	provider := llm.NewOpenAICompatible(cfg.LLM.BaseURL, cfg.LLM.APIKey, cfg.LLM.Name)
	documents := store.NewFileStore(filepath.Join(cfg.DataDir, "rag"))
	mem := memory.NewFileStore(filepath.Join(cfg.DataDir, "memory"))
	search := retriever.NewHybrid(embedder, documents, cfg.RAGMinScore)

	registry := tools.NewRegistry()
	registry.Register(tools.NewRAGSearchTool(search, cfg.RAGTopK))
	registry.Register(tools.NewCalculatorTool())
	registry.Register(tools.NewRememberTool(mem))
	registry.Register(tools.NewForgetTool(mem))

	loop := agent.NewLoop(agent.NewTutorProfile(registry), provider, mem,
		trace.NewFileRecorder(filepath.Join(cfg.DataDir, "traces")),
		agent.Options{
			Mode: agent.Mode(cfg.Mode), MaxSteps: cfg.MaxSteps, Timeout: cfg.Timeout,
			Limits:  guardrails.DefaultLimits(),
			Context: promptctx.Builder{HistoryTokens: cfg.HistoryTokens},
		})

	return &App{
		Loop: loop, Store: documents, Retriever: search,
		Ingestor: ingestion.New(embedder, documents, ingestion.DefaultOptions()),
	}
}
