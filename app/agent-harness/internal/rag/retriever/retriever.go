package retriever

import "context"

type DocumentChunk struct {
	DocumentID string  `json:"documentId"`
	SubjectID  string  `json:"subjectId"`
	Content    string  `json:"content"`
	Score      float64 `json:"score"`
}

type Retriever interface {
	Search(ctx context.Context, userID, subjectID, query string, topK int) ([]DocumentChunk, error)
}

type Placeholder struct{}

func NewPlaceholder() *Placeholder {
	return &Placeholder{}
}

func (p *Placeholder) Search(_ context.Context, _, _, _ string, _ int) ([]DocumentChunk, error) {
	return []DocumentChunk{}, nil
}
