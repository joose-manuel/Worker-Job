// Package trace registra cada paso de una ejecución, para poder responder
// después "¿por qué hizo eso el agente?".
package trace

import (
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"sync"
	"time"

	"worker-job/agent-harness/internal/guardrails"
)

const maxDetail = 400

type Event struct {
	Time       time.Time `json:"time"`
	RunID      string    `json:"runId"`
	Kind       string    `json:"kind"` // model, tool, approval, answer, error
	Name       string    `json:"name,omitempty"`
	Detail     string    `json:"detail,omitempty"`
	DurationMS int64     `json:"durationMs,omitempty"`
	Tokens     int       `json:"tokens,omitempty"`
}

type Recorder interface{ Record(Event) }

// FileRecorder escribe una línea JSON por evento, en un archivo por día.
type FileRecorder struct {
	dir string
	mu  sync.Mutex
}

func NewFileRecorder(dir string) *FileRecorder { return &FileRecorder{dir: dir} }

// Record nunca detiene la ejecución: si no puede escribir, solo avisa.
func (r *FileRecorder) Record(e Event) {
	e.Time = time.Now().UTC()
	e.Detail = guardrails.Redact(e.Detail)
	if d := []rune(e.Detail); len(d) > maxDetail {
		e.Detail = string(d[:maxDetail]) + "…"
	}
	line, err := json.Marshal(e)
	if err != nil {
		return
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	if err := os.MkdirAll(r.dir, 0o700); err != nil {
		log.Printf("trace: %v", err)
		return
	}
	f, err := os.OpenFile(filepath.Join(r.dir, e.Time.Format("2006-01-02")+".jsonl"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		log.Printf("trace: %v", err)
		return
	}
	defer f.Close()
	if _, err := f.Write(append(line, '\n')); err != nil {
		log.Printf("trace: %v", err)
	}
}

// Discard no guarda nada. Sirve para pruebas y evals.
type Discard struct{}

func (Discard) Record(Event) {}
