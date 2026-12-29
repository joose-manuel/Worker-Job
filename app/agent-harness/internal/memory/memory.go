// Package memory guarda lo que ha pasado: la conversación de cada sesión
// (corto plazo) y los datos que el usuario pidió recordar (largo plazo).
// No confundir con rag, que busca en documentos.
package memory

import (
	"context"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"worker-job/agent-harness/internal/jsonfile"
	"worker-job/agent-harness/internal/llm"
)

const maxFacts = 50

// Session es una conversación. Summary resume los turnos antiguos que ya no
// están en Messages.
type Session struct {
	Summary   string        `json:"summary,omitempty"`
	Messages  []llm.Message `json:"messages"`
	UpdatedAt time.Time     `json:"updatedAt"`
}

type Fact struct {
	Text      string    `json:"text"`
	CreatedAt time.Time `json:"createdAt"`
}

type Store interface {
	LoadSession(ctx context.Context, userID, sessionID string) (Session, error)
	SaveSession(ctx context.Context, userID, sessionID string, s Session) error
	Facts(ctx context.Context, userID string) ([]Fact, error)
	AddFact(ctx context.Context, userID, text string) error
	ClearFacts(ctx context.Context, userID string) error
}

type FileStore struct {
	dir string
	mu  sync.Mutex
}

func NewFileStore(dir string) *FileStore { return &FileStore{dir: dir} }

func (s *FileStore) sessionPath(userID, sessionID string) string {
	return filepath.Join(s.dir, jsonfile.Name(userID), "session-"+jsonfile.Name(sessionID)+".json")
}

func (s *FileStore) factsPath(userID string) string {
	return filepath.Join(s.dir, jsonfile.Name(userID), "facts.json")
}

func (s *FileStore) LoadSession(_ context.Context, userID, sessionID string) (Session, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out Session
	_, err := jsonfile.Read(s.sessionPath(userID, sessionID), &out)
	return out, err
}

func (s *FileStore) SaveSession(_ context.Context, userID, sessionID string, session Session) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	session.UpdatedAt = time.Now().UTC()
	return jsonfile.Write(s.sessionPath(userID, sessionID), session)
}

func (s *FileStore) Facts(_ context.Context, userID string) ([]Fact, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.readFacts(userID)
}

func (s *FileStore) readFacts(userID string) ([]Fact, error) {
	var facts []Fact
	_, err := jsonfile.Read(s.factsPath(userID), &facts)
	return facts, err
}

// AddFact ignora repetidos y, al llegar al tope, olvida el más antiguo.
func (s *FileStore) AddFact(_ context.Context, userID, text string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	facts, err := s.readFacts(userID)
	if err != nil {
		return err
	}
	for _, f := range facts {
		if strings.EqualFold(f.Text, text) {
			return nil
		}
	}
	facts = append(facts, Fact{Text: text, CreatedAt: time.Now().UTC()})
	if len(facts) > maxFacts {
		facts = facts[len(facts)-maxFacts:]
	}
	return jsonfile.Write(s.factsPath(userID), facts)
}

func (s *FileStore) ClearFacts(_ context.Context, userID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return jsonfile.Write(s.factsPath(userID), []Fact{})
}
