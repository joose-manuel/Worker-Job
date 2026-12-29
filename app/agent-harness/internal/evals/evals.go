// Package evals mide la calidad con preguntas de respuesta conocida. Separa dos
// notas: si la búsqueda trajo el fragmento correcto y si el agente respondió
// bien. Así se sabe qué parte hay que arreglar.
package evals

import (
	"context"
	"embed"
	"encoding/json"
	"path"
	"strings"
	"time"

	"worker-job/agent-harness/internal/agent"
	"worker-job/agent-harness/internal/app"
	"worker-job/agent-harness/internal/rag/ingestion"
)

//go:embed cases.json docs/*.md
var files embed.FS

const (
	userID    = "evals"
	subjectID = "bases-de-datos"
)

type Case struct {
	Question string `json:"question"`
	Document string `json:"document"`
	// Passage es un texto que debe estar en algún fragmento encontrado.
	Passage string `json:"passage"`
	// Answer: deben aparecer todos; "a|b" acepta cualquiera de los dos.
	Answer []string `json:"answer"`
}

type Result struct {
	Case
	Retrieved bool
	Answered  bool
	UsedTool  bool // buscó en los documentos, él mismo o el harness
	Reply     string
	Err       error
	Took      time.Duration
}

func Cases() ([]Case, error) {
	data, err := files.ReadFile("cases.json")
	if err != nil {
		return nil, err
	}
	var cases []Case
	return cases, json.Unmarshal(data, &cases)
}

// Prepare indexa los documentos de ejemplo.
func Prepare(ctx context.Context, a *app.App) error {
	entries, err := files.ReadDir("docs")
	if err != nil {
		return err
	}
	for _, e := range entries {
		data, err := files.ReadFile(path.Join("docs", e.Name()))
		if err != nil {
			return err
		}
		if _, err := a.Ingestor.Ingest(ctx, ingestion.Input{
			UserID: userID, SubjectID: subjectID, Name: e.Name(), Text: string(data),
		}); err != nil {
			return err
		}
	}
	return nil
}

func Run(ctx context.Context, a *app.App, c Case, topK int, withAgent bool) (out Result) {
	started := time.Now()
	out = Result{Case: c}
	defer func() { out.Took = time.Since(started) }()

	chunks, err := a.Retriever.Search(ctx, userID, subjectID, c.Question, topK)
	if err != nil {
		out.Err = err
		return out
	}
	for _, ch := range chunks {
		if ch.DocumentName == c.Document && strings.Contains(ch.Content, c.Passage) {
			out.Retrieved = true
		}
	}
	if !withAgent {
		return out
	}
	res, err := a.Loop.Run(ctx, agent.RunRequest{UserID: userID, SubjectID: subjectID, Prompt: c.Question})
	if err != nil {
		out.Err = err
		return out
	}
	out.Reply = res.Answer
	for _, s := range res.Steps {
		out.UsedTool = out.UsedTool || s.Tool == "rag_search" && s.Status == "ok"
	}
	out.Answered = Matches(res.Answer, c.Answer)
	return out
}

func Matches(reply string, expected []string) bool {
	reply = strings.ToLower(reply)
	for _, group := range expected {
		ok := false
		for _, option := range strings.Split(strings.ToLower(group), "|") {
			ok = ok || strings.Contains(reply, option)
		}
		if !ok {
			return false
		}
	}
	return true
}
