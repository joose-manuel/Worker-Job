// Package embeddings convierte texto en vectores: textos con significado
// parecido quedan cerca.
package embeddings

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"worker-job/agent-harness/internal/llm"
)

const batchSize = 32

type Embedder interface {
	// Embed devuelve un vector por texto, en el mismo orden.
	Embed(ctx context.Context, texts []string) ([][]float32, error)
	Model() string
}

// OpenAICompatible usa /embeddings, que ofrecen Ollama, Gemini y OpenAI.
type OpenAICompatible struct {
	baseURL, apiKey, model string
	client                 *http.Client
}

func NewOpenAICompatible(baseURL, apiKey, model string) *OpenAICompatible {
	return &OpenAICompatible{
		baseURL: strings.TrimRight(baseURL, "/"), apiKey: apiKey, model: model, client: &http.Client{},
	}
}

func (e *OpenAICompatible) Model() string { return e.model }

func (e *OpenAICompatible) Embed(ctx context.Context, texts []string) ([][]float32, error) {
	vectors := make([][]float32, len(texts))
	for start := 0; start < len(texts); start += batchSize {
		batch := texts[start:min(start+batchSize, len(texts))]
		var out struct {
			Data []struct {
				Index     int       `json:"index"`
				Embedding []float32 `json:"embedding"`
			} `json:"data"`
		}
		in := map[string]any{"model": e.model, "input": batch}
		if err := llm.PostJSON(ctx, e.client, e.baseURL+"/embeddings", e.apiKey, in, &out); err != nil {
			return nil, err
		}
		for _, d := range out.Data {
			if d.Index < 0 || d.Index >= len(batch) {
				return nil, fmt.Errorf("embeddings: índice %d fuera de rango", d.Index)
			}
			vectors[start+d.Index] = d.Embedding
		}
	}
	for i, v := range vectors {
		if len(v) == 0 {
			return nil, fmt.Errorf("embeddings: falta el vector %d", i)
		}
	}
	return vectors, nil
}
