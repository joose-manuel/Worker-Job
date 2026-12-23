package tools

import (
	"context"

	"worker-job/agent-harness/internal/rag/retriever"
)

// RAGSearchTool permite al agente buscar fragmentos relevantes en los documentos de una materia.
type RAGSearchTool struct {
	retriever retriever.Retriever
}

func NewRAGSearchTool(r retriever.Retriever) *RAGSearchTool {
	return &RAGSearchTool{retriever: r}
}

func (t *RAGSearchTool) Name() string {
	return "rag_search"
}

func (t *RAGSearchTool) Description() string {
	return "Busca fragmentos relevantes en los apuntes y documentos subidos para una materia."
}

func (t *RAGSearchTool) Execute(ctx context.Context, input map[string]any) (any, error) {
	userID, _ := input["userId"].(string)
	subjectID, _ := input["subjectId"].(string)
	query, _ := input["query"].(string)
	return t.retriever.Search(ctx, userID, subjectID, query, 5)
}
