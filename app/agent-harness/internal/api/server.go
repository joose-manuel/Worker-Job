// Package api expone el harness por HTTP. Solo lo llama NestJS, que ya validó
// al usuario: por eso toda ruta salvo /health exige la clave compartida.
package api

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"

	"worker-job/agent-harness/internal/agent"
	"worker-job/agent-harness/internal/rag/ingestion"
	"worker-job/agent-harness/internal/rag/store"
)

const (
	maxBody       = 64 << 10
	maxIngestBody = 8 << 20
	maxID         = 200
	ingestTimeout = 5 * time.Minute
)

type Server struct {
	loop     *agent.Loop
	ingestor *ingestion.Ingestor
	store    store.Store
	keyHash  [32]byte
}

func NewServer(loop *agent.Loop, ing *ingestion.Ingestor, st store.Store, apiKey string) *Server {
	return &Server{loop: loop, ingestor: ing, store: st, keyHash: sha256.Sum256([]byte(apiKey))}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "agent-harness"})
	})
	mux.HandleFunc("POST /chat", s.private(s.handleChat))
	mux.HandleFunc("POST /approvals/{id}", s.private(s.handleApproval))
	mux.HandleFunc("POST /ingest", s.private(s.handleIngest))
	mux.HandleFunc("GET /documents", s.private(s.handleListDocuments))
	mux.HandleFunc("DELETE /documents/{id}", s.private(s.handleDeleteDocument))
	return mux
}

func (s *Server) private(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		key, _ := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		hash := sha256.Sum256([]byte(key))
		if subtle.ConstantTimeCompare(hash[:], s.keyHash[:]) != 1 {
			writeError(w, http.StatusUnauthorized, "no autorizado")
			return
		}
		next(w, r)
	}
}

func (s *Server) handleChat(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserID    string `json:"userId"`
		SubjectID string `json:"subjectId"`
		SessionID string `json:"sessionId"`
		Prompt    string `json:"prompt"`
	}
	if !readJSON(w, r, maxBody, &body) || !validIDs(w, body.UserID, body.SubjectID, body.SessionID) {
		return
	}
	result, err := s.loop.Run(r.Context(), agent.RunRequest{
		UserID: body.UserID, SubjectID: body.SubjectID, SessionID: body.SessionID, Prompt: body.Prompt,
	})
	respond(w, result, err)
}

func (s *Server) handleApproval(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserID   string `json:"userId"`
		Approved bool   `json:"approved"`
	}
	if !readJSON(w, r, maxBody, &body) || !validIDs(w, body.UserID) {
		return
	}
	result, err := s.loop.Resume(r.Context(), body.UserID, r.PathValue("id"), body.Approved)
	respond(w, result, err)
}

func (s *Server) handleIngest(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserID     string `json:"userId"`
		SubjectID  string `json:"subjectId"`
		DocumentID string `json:"documentId"`
		Name       string `json:"name"`
		Text       string `json:"text"`
	}
	if !readJSON(w, r, maxIngestBody, &body) || !validIDs(w, body.UserID, body.SubjectID, body.DocumentID) {
		return
	}
	if body.SubjectID == "" || body.Name == "" || len(body.Name) > maxID {
		writeError(w, http.StatusBadRequest, "faltan subjectId o name, o name es demasiado largo")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), ingestTimeout)
	defer cancel()
	info, err := s.ingestor.Ingest(ctx, ingestion.Input{
		UserID: body.UserID, SubjectID: body.SubjectID, DocumentID: body.DocumentID, Name: body.Name, Text: body.Text,
	})
	respond(w, info, err)
}

func (s *Server) handleListDocuments(w http.ResponseWriter, r *http.Request) {
	userID, subjectID := r.URL.Query().Get("userId"), r.URL.Query().Get("subjectId")
	if !validIDs(w, userID, subjectID) {
		return
	}
	docs, err := s.store.List(r.Context(), userID, subjectID)
	respond(w, docs, err)
}

func (s *Server) handleDeleteDocument(w http.ResponseWriter, r *http.Request) {
	userID, subjectID := r.URL.Query().Get("userId"), r.URL.Query().Get("subjectId")
	if !validIDs(w, userID, subjectID) {
		return
	}
	deleted, err := s.store.Delete(r.Context(), userID, subjectID, r.PathValue("id"))
	if err == nil && !deleted {
		writeError(w, http.StatusNotFound, "el documento no existe")
		return
	}
	respond(w, map[string]bool{"deleted": true}, err)
}

// validIDs exige el primero (siempre userId) y limita el largo de todos.
func validIDs(w http.ResponseWriter, ids ...string) bool {
	if ids[0] == "" {
		writeError(w, http.StatusBadRequest, "falta userId")
		return false
	}
	for _, id := range ids {
		if len(id) > maxID {
			writeError(w, http.StatusBadRequest, "identificador demasiado largo")
			return false
		}
	}
	return true
}

func readJSON(w http.ResponseWriter, r *http.Request, limit int64, out any) bool {
	err := json.NewDecoder(http.MaxBytesReader(w, r.Body, limit)).Decode(out)
	if err == nil {
		return true
	}
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		writeError(w, http.StatusRequestEntityTooLarge, "la petición es demasiado grande")
	} else {
		writeError(w, http.StatusBadRequest, "JSON inválido")
	}
	return false
}

// respond traduce los errores. Lo que venga del proveedor se registra aquí y no
// se le muestra al usuario.
func respond(w http.ResponseWriter, payload any, err error) {
	switch {
	case err == nil:
		writeJSON(w, http.StatusOK, payload)
	case errors.Is(err, agent.ErrInvalidPrompt), errors.Is(err, ingestion.ErrEmpty), errors.Is(err, ingestion.ErrTooLong):
		writeError(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, agent.ErrApprovalNotFound):
		writeError(w, http.StatusNotFound, err.Error())
	case errors.Is(err, store.ErrModelMismatch):
		writeError(w, http.StatusConflict, store.ErrModelMismatch.Error())
	case errors.Is(err, context.DeadlineExceeded):
		writeError(w, http.StatusGatewayTimeout, "el modelo tardó demasiado")
	default:
		log.Printf("error: %v", err)
		writeError(w, http.StatusBadGateway, "no se pudo completar; revisa que el modelo esté disponible")
	}
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
