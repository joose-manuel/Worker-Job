// Package ingestion prepara los documentos: limpia, corta en fragmentos,
// calcula sus vectores y los guarda.
package ingestion

import (
	"context"
	"errors"
	"strings"
	"time"

	"worker-job/agent-harness/internal/jsonfile"
	"worker-job/agent-harness/internal/rag/embeddings"
	"worker-job/agent-harness/internal/rag/store"
)

var (
	ErrEmpty   = errors.New("el documento no tiene texto")
	ErrTooLong = errors.New("el documento es demasiado largo")
)

type Options struct {
	// ChunkChars: all-minilm solo lee unos 256 tokens; con más, ignora el resto.
	ChunkChars int
	// OverlapChars repite el final del fragmento anterior para no partir ideas.
	OverlapChars int
	MaxChunks    int
}

func DefaultOptions() Options {
	return Options{ChunkChars: 600, OverlapChars: 100, MaxChunks: 2000}
}

type Ingestor struct {
	embedder embeddings.Embedder
	store    store.Store
	opts     Options
}

func New(e embeddings.Embedder, s store.Store, o Options) *Ingestor {
	return &Ingestor{embedder: e, store: s, opts: o}
}

type Input struct {
	UserID, SubjectID, DocumentID, Name, Text string
}

// Ingest indexa el texto. Sin DocumentID se deriva del nombre, de modo que
// subir otra vez el mismo archivo lo reemplaza en lugar de duplicarlo.
func (g *Ingestor) Ingest(ctx context.Context, in Input) (store.DocumentInfo, error) {
	parts := Split(in.Text, g.opts.ChunkChars, g.opts.OverlapChars)
	if len(parts) == 0 {
		return store.DocumentInfo{}, ErrEmpty
	}
	if len(parts) > g.opts.MaxChunks {
		return store.DocumentInfo{}, ErrTooLong
	}
	vectors, err := g.embedder.Embed(ctx, parts)
	if err != nil {
		return store.DocumentInfo{}, err
	}
	if in.DocumentID == "" {
		in.DocumentID = jsonfile.Name(in.Name)
	}
	doc := store.Document{ID: in.DocumentID, Name: in.Name, SubjectID: in.SubjectID, CreatedAt: time.Now().UTC()}
	for i, text := range parts {
		doc.Chunks = append(doc.Chunks, store.Chunk{Text: text, Vector: vectors[i]})
	}
	if err := g.store.Put(ctx, in.UserID, g.embedder.Model(), doc); err != nil {
		return store.DocumentInfo{}, err
	}
	return store.DocumentInfo{ID: doc.ID, Name: doc.Name, SubjectID: doc.SubjectID, Chunks: len(parts), CreatedAt: doc.CreatedAt}, nil
}

// Split corta el texto en fragmentos de como máximo size caracteres, buscando
// terminar en un párrafo, una frase o, si no hay más remedio, una palabra.
func Split(text string, size, overlap int) []string {
	r := []rune(normalize(text))
	var out []string
	for start := 0; start < len(r); {
		end := min(start+size, len(r))
		if end < len(r) {
			end = start + cutPoint(r[start:end])
		}
		if piece := strings.TrimSpace(string(r[start:end])); piece != "" {
			out = append(out, piece)
		}
		if end == len(r) {
			break
		}
		next := end - overlap
		if next <= start {
			next = end
		}
		// No empezar a mitad de palabra.
		for next < end && r[next-1] != ' ' && r[next-1] != '\n' {
			next++
		}
		start = next
	}
	return out
}

// cutPoint busca el mejor corte en la segunda mitad del trozo.
func cutPoint(r []rune) int {
	half := len(r) / 2
	sentence, word := 0, 0
	for i := len(r) - 1; i > half; i-- {
		switch {
		case r[i] == '\n' && r[i-1] == '\n':
			return i + 1
		case sentence == 0 && (r[i] == ' ' || r[i] == '\n') && strings.ContainsRune(".!?:;", r[i-1]):
			sentence = i + 1
		case word == 0 && (r[i] == ' ' || r[i] == '\n'):
			word = i + 1
		}
	}
	if sentence > 0 {
		return sentence
	}
	if word > 0 {
		return word
	}
	return len(r)
}

// normalize junta espacios y deja como mucho una línea en blanco seguida.
func normalize(text string) string {
	text = strings.ToValidUTF8(strings.ReplaceAll(text, "\x00", ""), "")
	var sb strings.Builder
	blank := 0
	for _, line := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		line = strings.Join(strings.Fields(line), " ")
		if line == "" {
			if blank++; blank > 1 {
				continue
			}
		} else {
			blank = 0
		}
		sb.WriteString(line + "\n")
	}
	return strings.TrimSpace(sb.String())
}
