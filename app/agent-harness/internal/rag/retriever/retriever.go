// Package retriever encuentra los fragmentos que mejor responden a una pregunta.
package retriever

import (
	"context"
	"sort"
	"strings"
	"unicode"

	"worker-job/agent-harness/internal/rag/embeddings"
	"worker-job/agent-harness/internal/rag/store"
)

type DocumentChunk struct {
	DocumentID   string  `json:"documentId"`
	DocumentName string  `json:"documentName"`
	SubjectID    string  `json:"subjectId"`
	Content      string  `json:"content"`
	Score        float64 `json:"score"`
}

type Retriever interface {
	Search(ctx context.Context, userID, subjectID, query string, topK int) ([]DocumentChunk, error)
}

const (
	// candidates es cuántos fragmentos se traen por significado para reordenar.
	candidates = 40
	// Pesos de la mezcla. Las palabras exactas cuentan porque los modelos de
	// embeddings pequeños entienden peor el español y las siglas (3FN, HNSW).
	semanticWeight = 0.7
	keywordWeight  = 0.3
)

// Hybrid combina parecido de significado y coincidencia de palabras.
type Hybrid struct {
	embedder embeddings.Embedder
	store    store.Store
	minScore float64
}

func NewHybrid(e embeddings.Embedder, s store.Store, minScore float64) *Hybrid {
	return &Hybrid{embedder: e, store: s, minScore: minScore}
}

func (h *Hybrid) Search(ctx context.Context, userID, subjectID, query string, topK int) ([]DocumentChunk, error) {
	vectors, err := h.embedder.Embed(ctx, []string{query})
	if err != nil {
		return nil, err
	}
	matches, err := h.store.Search(ctx, userID, subjectID, h.embedder.Model(), vectors[0], max(candidates, topK))
	if err != nil {
		return nil, err
	}

	terms := words(query)
	var out []DocumentChunk
	for _, m := range matches {
		score := semanticWeight*m.Similarity + keywordWeight*overlap(terms, words(m.Text))
		if score < h.minScore {
			continue
		}
		out = append(out, DocumentChunk{
			DocumentID: m.DocumentID, DocumentName: m.DocumentName, SubjectID: m.SubjectID, Content: m.Text, Score: score,
		})
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].Score > out[j].Score })
	return out[:min(topK, len(out))], nil
}

// overlap es la parte de las palabras de la pregunta que aparecen en el texto.
func overlap(query, text map[string]bool) float64 {
	if len(query) == 0 {
		return 0
	}
	hits := 0
	for w := range query {
		if text[w] {
			hits++
		}
	}
	return float64(hits) / float64(len(query))
}

var (
	accents   = strings.NewReplacer("á", "a", "é", "e", "í", "i", "ó", "o", "ú", "u", "ü", "u")
	stopwords = map[string]bool{
		"que": true, "los": true, "las": true, "del": true, "una": true, "uno": true, "por": true, "para": true,
		"con": true, "como": true, "cual": true, "sobre": true, "esta": true, "este": true, "son": true, "the": true,
		"mis": true, "hay": true, "sus": true, "mas": true, "cuando": true, "donde": true, "tiene": true, "dice": true,
	}
)

// stemLength: comparar solo el inicio une "desnormalizar" con
// "desnormalización". Es tosco, pero suficiente para el español.
const stemLength = 6

// words saca las palabras útiles, sin tildes, terminaciones ni palabras vacías.
func words(s string) map[string]bool {
	out := map[string]bool{}
	fields := strings.FieldsFunc(accents.Replace(strings.ToLower(s)), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	})
	for _, w := range fields {
		if r := []rune(w); len(r) > 2 && !stopwords[w] {
			out[string(r[:min(len(r), stemLength)])] = true
		}
	}
	return out
}
