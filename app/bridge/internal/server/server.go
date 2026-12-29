package server

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"sync"

	"worker-job/bridge/internal/protocol"
	"worker-job/bridge/internal/runner"
	"worker-job/bridge/internal/server/ui"
	"worker-job/bridge/internal/state"
	"worker-job/bridge/internal/ws"
)

// Server expone HTTP + WebSocket local para conectar Angular directamente al puente.
type Server struct {
	store   *state.Store
	runner  *runner.Runner
	onScan  func()
	mu      sync.RWMutex
	conns   map[string]*ws.Conn
	unsub   func()
}

func New(store *state.Store, run *runner.Runner, onScan func()) *Server {
	s := &Server{
		store:  store,
		runner: run,
		onScan: onScan,
		conns:  make(map[string]*ws.Conn),
	}
	s.unsub = store.Subscribe(func(snap protocol.BridgeSnapshot) {
		s.broadcast(protocol.Envelope{
			Type:    "state",
			Payload: snap,
			SentAt:  protocol.NowISO(),
		})
	})
	return s
}

func (s *Server) Close() {
	if s.unsub != nil {
		s.unsub()
	}
	s.mu.Lock()
	for id, c := range s.conns {
		_ = c.Close()
		delete(s.conns, id)
	}
	s.mu.Unlock()
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", s.cors(s.handleHealth))
	mux.HandleFunc("GET /api/state", s.cors(s.handleState))
	mux.HandleFunc("POST /api/scan", s.cors(s.handleScan))
	mux.HandleFunc("POST /api/test", s.cors(s.handleTest))
	mux.HandleFunc("POST /api/cancel", s.cors(s.handleCancel))
	mux.HandleFunc("OPTIONS /", s.cors(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	mux.HandleFunc("GET /ws", s.handleWS)
	mux.HandleFunc("GET /island", s.handleUI)
	mux.HandleFunc("GET /", s.handleUI)
	return mux
}

func (s *Server) cors(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
		} else {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next(w, r)
	}
}

func (s *Server) handleUI(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write(ui.IslandHTML)
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"service": "nexo-bridge",
		"version": state.Version,
	})
}

func (s *Server) handleState(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, s.store.Snapshot())
}

func (s *Server) handleScan(w http.ResponseWriter, _ *http.Request) {
	if s.onScan != nil {
		go s.onScan()
	}
	writeJSON(w, http.StatusAccepted, map[string]bool{"scanning": true})
}

func (s *Server) handleTest(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ProviderID string `json:"providerId"`
		Model      string `json:"model"`
		Prompt     string `json:"prompt"`
		WorkDir    string `json:"workDir"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}
	task, err := s.runner.StartTest(body.ProviderID, body.Model, body.Prompt, body.WorkDir)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusAccepted, task)
}

func (s *Server) handleCancel(w http.ResponseWriter, r *http.Request) {
	var body struct {
		TaskID string `json:"taskId"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"cancelled": s.runner.Cancel(body.TaskID)})
}

func (s *Server) handleWS(w http.ResponseWriter, r *http.Request) {
	conn, err := ws.Upgrade(w, r)
	if err != nil {
		return
	}

	clientID := "c-" + randomHex(4)
	name := strings.TrimSpace(r.URL.Query().Get("client"))
	if name == "" {
		name = "NEXO Web"
	}
	origin := r.Header.Get("Origin")

	s.mu.Lock()
	s.conns[clientID] = conn
	s.mu.Unlock()

	s.store.AddClient(protocol.ClientInfo{
		ID:          clientID,
		Name:        name,
		Origin:      origin,
		ConnectedAt: protocol.NowISO(),
	})

	defer func() {
		s.mu.Lock()
		delete(s.conns, clientID)
		s.mu.Unlock()
		_ = conn.Close()
		s.store.RemoveClient(clientID)
	}()

	// Enviamos bienvenida + snapshot actual inmediatamente.
	_ = s.send(conn, protocol.Envelope{
		Type:    "state",
		Payload: s.store.Snapshot(),
		SentAt:  protocol.NowISO(),
	})

	for {
		raw, err := conn.ReadText()
		if err != nil {
			return
		}
		var cmd protocol.IncomingCommand
		if err := json.Unmarshal(raw, &cmd); err != nil {
			_ = s.send(conn, protocol.Envelope{
				Type:    "error",
				Payload: map[string]string{"message": "comando JSON inválido"},
				SentAt:  protocol.NowISO(),
			})
			continue
		}
		s.handleCommand(conn, clientID, cmd)
	}
}

func (s *Server) handleCommand(conn *ws.Conn, clientID string, cmd protocol.IncomingCommand) {
	switch cmd.Type {
	case "ping":
		_ = s.send(conn, protocol.Envelope{Type: "pong", ID: cmd.ID, SentAt: protocol.NowISO()})
	case "hello":
		if cmd.ClientName != "" {
			s.store.UpdateClientName(clientID, cmd.ClientName)
		}
		_ = s.send(conn, protocol.Envelope{Type: "state", ID: cmd.ID, Payload: s.store.Snapshot(), SentAt: protocol.NowISO()})
	case "scan":
		if s.onScan != nil {
			go s.onScan()
		}
	case "test_provider":
		task, err := s.runner.StartTest(cmd.ProviderID, cmd.Model, cmd.Prompt, cmd.WorkDir)
		if err != nil {
			_ = s.send(conn, protocol.Envelope{
				Type:    "error",
				ID:      cmd.ID,
				Payload: map[string]string{"message": err.Error()},
				SentAt:  protocol.NowISO(),
			})
			return
		}
		_ = s.send(conn, protocol.Envelope{Type: "task_started", ID: cmd.ID, Payload: task, SentAt: protocol.NowISO()})
	case "cancel_task":
		cancelled := s.runner.Cancel(cmd.TaskID)
		_ = s.send(conn, protocol.Envelope{Type: "task_cancelled", ID: cmd.ID, Payload: map[string]any{"taskId": cmd.TaskID, "cancelled": cancelled}, SentAt: protocol.NowISO()})
	default:
		_ = s.send(conn, protocol.Envelope{
			Type:    "error",
			ID:      cmd.ID,
			Payload: map[string]string{"message": fmt.Sprintf("comando no soportado: %s", cmd.Type)},
			SentAt:  protocol.NowISO(),
		})
	}
}

func (s *Server) broadcast(env protocol.Envelope) {
	data, err := json.Marshal(env)
	if err != nil {
		return
	}
	s.mu.RLock()
	targets := make([]*ws.Conn, 0, len(s.conns))
	for _, c := range s.conns {
		targets = append(targets, c)
	}
	s.mu.RUnlock()

	for _, c := range targets {
		if err := c.WriteText(data); err != nil {
			log.Printf("ws write: %v", err)
		}
	}
}

func (s *Server) send(c *ws.Conn, env protocol.Envelope) error {
	data, err := json.Marshal(env)
	if err != nil {
		return err
	}
	return c.WriteText(data)
}

func ListenAndServe(ctx context.Context, addr string, handler http.Handler) error {
	srv := &http.Server{Addr: addr, Handler: handler}
	go func() {
		<-ctx.Done()
		_ = srv.Close()
	}()
	err := srv.ListenAndServe()
	if err == http.ErrServerClosed {
		return nil
	}
	return err
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
