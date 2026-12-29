package tools

import (
	"context"

	"worker-job/agent-harness/internal/rag/retriever"
)

// RAGSearchTool permite al agente buscar fragmentos relevantes en los documentos de una materia.
type RAGSearchTool struct {
	retriever retriever.Retriever
	topK      int
}

func NewRAGSearchTool(r retriever.Retriever, topK int) *RAGSearchTool {
	return &RAGSearchTool{retriever: r, topK: topK}
}

func (t *RAGSearchTool) Name() string { return "rag_search" }

func (t *RAGSearchTool) Description() string {
	return "Busca fragmentos en los apuntes y documentos que subió el estudiante. Úsala antes de responder sobre el contenido de sus materias."
}

func (t *RAGSearchTool) Parameters() map[string]any {
	return textParams("query", "Qué buscar, con las palabras clave de la pregunta")
}

func (t *RAGSearchTool) Risk() Risk { return RiskSafe }

func (t *RAGSearchTool) Execute(ctx context.Context, caller Caller, args map[string]any) (Result, error) {
	query, _ := args["query"].(string)
	chunks, err := t.retriever.Search(ctx, caller.UserID, caller.SubjectID, query, t.topK)
	if err != nil {
		return Result{}, err
	}
	if len(chunks) == 0 {
		return Result{Content: "No hay fragmentos relacionados en los documentos del estudiante."}, nil
	}

	type fragment struct {
		Document string `json:"documento"`
		Text     string `json:"texto"`
	}
	out := Result{}
	fragments := make([]fragment, 0, len(chunks))
	seen := map[string]bool{}
	for _, c := range chunks {
		fragments = append(fragments, fragment{Document: c.DocumentName, Text: c.Content})
		if key := c.SubjectID + "\x00" + c.DocumentID; !seen[key] {
			seen[key] = true
			out.Sources = append(out.Sources, Source{
				DocumentID: c.DocumentID, SubjectID: c.SubjectID, Name: c.DocumentName, Score: c.Score,
			})
		}
	}
	out.Content = fragments
	return out, nil
}
