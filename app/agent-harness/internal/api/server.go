package api

import (
	"encoding/json"
	"net/http"

	"worker-job/agent-harness/internal/agent"
)

type Server struct {
	loop *agent.Loop
}

func NewServer(loop *agent.Loop) *Server {
	return &Server{loop: loop}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "agent-harness"})
	})
	mux.HandleFunc("POST /chat", s.handleChat)
	return mux
}

func (s *Server) handleChat(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserID    string `json:"userId"`
		SubjectID string `json:"subjectId"`
		Prompt    string `json:"prompt"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}

	result, err := s.loop.Run(r.Context(), agent.RunRequest{
		UserID:    body.UserID,
		SubjectID: body.SubjectID,
		Prompt:    body.Prompt,
	})
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
