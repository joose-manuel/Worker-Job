// Package store guarda los fragmentos con su vector y busca los más cercanos.
package store

import (
	"context"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"worker-job/agent-harness/internal/jsonfile"
)

// ErrModelMismatch: los vectores de dos modelos distintos no se pueden comparar.
var ErrModelMismatch = errors.New("los documentos se indexaron con otro modelo de embeddings; bórralos y súbelos de nuevo")

type Chunk struct {
	Text   string    `json:"text"`
	Vector []float32 `json:"vector"`
}

type Document struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	SubjectID string    `json:"subjectId"`
	CreatedAt time.Time `json:"createdAt"`
	Chunks    []Chunk   `json:"chunks"`
}

type DocumentInfo struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	SubjectID string    `json:"subjectId"`
	Chunks    int       `json:"chunks"`
	CreatedAt time.Time `json:"createdAt"`
}

type Match struct {
	DocumentID, DocumentName, SubjectID, Text string
	// Similarity es el coseno: 1 idéntico, 0 sin relación.
	Similarity float64
}

// Store separa siempre por usuario. Con subjectID vacío abarca todas sus materias.
type Store interface {
	// Put guarda el documento y reemplaza el que tuviera el mismo ID.
	Put(ctx context.Context, userID, model string, doc Document) error
	Search(ctx context.Context, userID, subjectID, model string, vector []float32, limit int) ([]Match, error)
	List(ctx context.Context, userID, subjectID string) ([]DocumentInfo, error)
	Delete(ctx context.Context, userID, subjectID, documentID string) (bool, error)
}

// FileStore usa un archivo por materia y compara con todos los fragmentos. Va
// bien con miles de fragmentos; para más, pgvector con índice HNSW.
type FileStore struct {
	dir string
	mu  sync.RWMutex
}

type collection struct {
	Model     string     `json:"model"`
	Documents []Document `json:"documents"`
}

func NewFileStore(dir string) *FileStore { return &FileStore{dir: dir} }

func (s *FileStore) path(userID, subjectID string) string {
	return filepath.Join(s.dir, jsonfile.Name(userID), jsonfile.Name(subjectID)+".json")
}

func (s *FileStore) load(userID, subjectID string) ([]collection, error) {
	paths := []string{s.path(userID, subjectID)}
	if subjectID == "" {
		paths = nil
		dir := filepath.Join(s.dir, jsonfile.Name(userID))
		entries, err := os.ReadDir(dir)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return nil, err
		}
		for _, e := range entries {
			if strings.HasSuffix(e.Name(), ".json") {
				paths = append(paths, filepath.Join(dir, e.Name()))
			}
		}
	}
	var out []collection
	for _, p := range paths {
		var c collection
		found, err := jsonfile.Read(p, &c)
		if err != nil {
			return nil, err
		}
		if found {
			out = append(out, c)
		}
	}
	return out, nil
}

func (s *FileStore) Put(_ context.Context, userID, model string, doc Document) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	path := s.path(userID, doc.SubjectID)
	var c collection
	if _, err := jsonfile.Read(path, &c); err != nil {
		return err
	}
	c.Documents = without(c.Documents, doc.ID)
	if len(c.Documents) > 0 && c.Model != model {
		return ErrModelMismatch
	}
	c.Model = model
	c.Documents = append(c.Documents, doc)
	return jsonfile.Write(path, c)
}

func (s *FileStore) Search(_ context.Context, userID, subjectID, model string, vector []float32, limit int) ([]Match, error) {
	s.mu.RLock()
	collections, err := s.load(userID, subjectID)
	s.mu.RUnlock()
	if err != nil {
		return nil, err
	}
	var matches []Match
	for _, c := range collections {
		if len(c.Documents) > 0 && c.Model != model {
			return nil, ErrModelMismatch
		}
		for _, d := range c.Documents {
			for _, ch := range d.Chunks {
				similarity, err := cosine(vector, ch.Vector)
				if err != nil {
					return nil, err
				}
				matches = append(matches, Match{
					DocumentID: d.ID, DocumentName: d.Name, SubjectID: d.SubjectID, Text: ch.Text, Similarity: similarity,
				})
			}
		}
	}
	sort.SliceStable(matches, func(i, j int) bool { return matches[i].Similarity > matches[j].Similarity })
	return matches[:min(limit, len(matches))], nil
}

func (s *FileStore) List(_ context.Context, userID, subjectID string) ([]DocumentInfo, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	collections, err := s.load(userID, subjectID)
	if err != nil {
		return nil, err
	}
	out := []DocumentInfo{}
	for _, c := range collections {
		for _, d := range c.Documents {
			out = append(out, DocumentInfo{ID: d.ID, Name: d.Name, SubjectID: d.SubjectID, Chunks: len(d.Chunks), CreatedAt: d.CreatedAt})
		}
	}
	return out, nil
}

func (s *FileStore) Delete(_ context.Context, userID, subjectID, documentID string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	path := s.path(userID, subjectID)
	var c collection
	if _, err := jsonfile.Read(path, &c); err != nil {
		return false, err
	}
	before := len(c.Documents)
	c.Documents = without(c.Documents, documentID)
	if len(c.Documents) == before {
		return false, nil
	}
	return true, jsonfile.Write(path, c)
}

func without(docs []Document, id string) []Document {
	out := make([]Document, 0, len(docs))
	for _, d := range docs {
		if d.ID != id {
			out = append(out, d)
		}
	}
	return out
}

func cosine(a, b []float32) (float64, error) {
	if len(a) != len(b) {
		return 0, fmt.Errorf("%w (%d y %d dimensiones)", ErrModelMismatch, len(a), len(b))
	}
	var dot, na, nb float64
	for i := range a {
		x, y := float64(a[i]), float64(b[i])
		dot += x * y
		na += x * x
		nb += y * y
	}
	if na == 0 || nb == 0 {
		return 0, nil
	}
	return dot / math.Sqrt(na*nb), nil
}
