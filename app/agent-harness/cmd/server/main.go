package main

import (
	"log"
	"net/http"

	"worker-job/agent-harness/internal/agent"
	"worker-job/agent-harness/internal/api"
	"worker-job/agent-harness/internal/config"
	"worker-job/agent-harness/internal/rag/retriever"
	"worker-job/agent-harness/internal/tools"
)

func main() {
	cfg := config.Load()

	registry := tools.NewRegistry()
	ragRetriever := retriever.NewPlaceholder()
	registry.Register(tools.NewRAGSearchTool(ragRetriever))

	loop := agent.NewLoop(cfg.MaxSteps, registry)
	server := api.NewServer(loop)

	log.Printf("agent-harness escuchando en :%s", cfg.Port)
	if err := http.ListenAndServe(":"+cfg.Port, server.Handler()); err != nil {
		log.Fatalf("error iniciando servidor: %v", err)
	}
}
