package rag_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"unicode/utf8"

	"worker-job/agent-harness/internal/rag/ingestion"
	"worker-job/agent-harness/internal/rag/retriever"
	"worker-job/agent-harness/internal/rag/store"
)

// letters es un embedder de mentira: cuenta letras.
type letters struct{ model string }

func (l letters) Model() string { return l.model }
func (l letters) Embed(_ context.Context, texts []string) ([][]float32, error) {
	out := make([][]float32, len(texts))
	for i, t := range texts {
		out[i] = make([]float32, 26)
		for _, r := range strings.ToLower(t) {
			if r >= 'a' && r <= 'z' {
				out[i][r-'a']++
			}
		}
	}
	return out, nil
}

func TestSplit(t *testing.T) {
	text := strings.Repeat("Una frase con ñandú y árbol. ", 100)
	parts := ingestion.Split(text, 200, 40)
	if len(parts) < 10 {
		t.Fatalf("%d fragmentos", len(parts))
	}
	for _, p := range parts {
		if utf8.RuneCountInString(p) > 200 || !utf8.ValidString(p) || !strings.HasSuffix(p, ".") {
			t.Fatalf("mal corte: %q", p)
		}
	}
	joined := ingestion.Split(strings.Repeat("x", 1000), 200, 40)
	if len(joined) == 0 || len(strings.Join(joined, "")) < 1000 {
		t.Fatal("perdió texto sin espacios")
	}
	if len(ingestion.Split(" \n\n ", 200, 40)) != 0 {
		t.Fatal("vacío")
	}
}

func TestIngestaYBusqueda(t *testing.T) {
	ctx := context.Background()
	st := store.NewFileStore(t.TempDir())
	ing := ingestion.New(letters{"m1"}, st, ingestion.DefaultOptions())
	add := func(user, subject, name, text string) {
		t.Helper()
		if _, err := ing.Ingest(ctx, ingestion.Input{UserID: user, SubjectID: subject, Name: name, Text: text}); err != nil {
			t.Fatal(err)
		}
	}
	add("7", "bd", "a.md", "normalización de tablas")
	add("7", "bd", "a.md", "normalización de tablas relacionales")
	add("7", "redes", "b.md", "protocolo de enrutamiento")
	add("8", "bd", "secreto.md", "normalización privada")

	search := retriever.NewHybrid(letters{"m1"}, st, 0)
	got, err := search.Search(ctx, "7", "bd", "¿Qué es la normalizacion?", 5)
	if err != nil || len(got) != 1 || got[0].Content != "normalización de tablas relacionales" {
		t.Fatalf("resubir debe reemplazar y no mezclar usuarios ni materias: %+v %v", got, err)
	}
	if all, _ := search.Search(ctx, "7", "", "normalización", 5); len(all) != 2 || all[0].SubjectID != "bd" {
		t.Fatalf("sin materia debe buscar en todas las del usuario: %+v", all)
	}
	if none, err := search.Search(ctx, "../8", "bd", "normalización", 5); err != nil || len(none) != 0 {
		t.Fatalf("%+v %v", none, err)
	}
	if _, err := retriever.NewHybrid(letters{"m2"}, st, 0).Search(ctx, "7", "bd", "x", 5); !errors.Is(err, store.ErrModelMismatch) {
		t.Fatal(err)
	}
	docs, _ := st.List(ctx, "7", "bd")
	if len(docs) != 1 || docs[0].CreatedAt.IsZero() {
		t.Fatalf("%+v", docs)
	}
	if ok, err := st.Delete(ctx, "8", "bd", docs[0].ID); ok || err != nil {
		t.Fatal("borró un documento ajeno")
	}
	if ok, err := st.Delete(ctx, "7", "bd", docs[0].ID); !ok || err != nil {
		t.Fatal(err)
	}
}
