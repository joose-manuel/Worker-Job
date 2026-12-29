package agent

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"worker-job/agent-harness/internal/guardrails"
	"worker-job/agent-harness/internal/llm"
	"worker-job/agent-harness/internal/memory"
	"worker-job/agent-harness/internal/promptctx"
	"worker-job/agent-harness/internal/rag/retriever"
	"worker-job/agent-harness/internal/tools"
	"worker-job/agent-harness/internal/trace"
)

// scripted responde lo que se le indique, turno por turno.
type scripted struct {
	replies  []llm.Message
	requests []llm.Request
}

func (s *scripted) Model() string { return "falso" }
func (s *scripted) Chat(_ context.Context, req llm.Request) (llm.Response, error) {
	s.requests = append(s.requests, req)
	if len(s.replies) == 0 {
		return llm.Response{}, errors.New("sin más respuestas")
	}
	m := s.replies[0]
	s.replies = s.replies[1:]
	return llm.Response{Message: m}, nil
}

type spyRetriever struct{ user, subject string }

func (s *spyRetriever) Search(_ context.Context, user, subject, _ string, _ int) ([]retriever.DocumentChunk, error) {
	s.user, s.subject = user, subject
	return []retriever.DocumentChunk{{DocumentID: "d1", DocumentName: "a.pdf", Content: "texto"}}, nil
}

func say(text string) llm.Message { return llm.Message{Role: llm.RoleAssistant, Content: text} }
func call(name, args string) llm.Message {
	return llm.Message{Role: llm.RoleAssistant, ToolCalls: []llm.ToolCall{{ID: "c", Name: name, Arguments: json.RawMessage(args)}}}
}

func setup(t *testing.T, maxSteps int, replies ...llm.Message) (*Loop, *scripted, memory.Store, *spyRetriever) {
	t.Helper()
	mem := memory.NewFileStore(t.TempDir())
	spy := &spyRetriever{}
	reg := tools.NewRegistry()
	reg.Register(tools.NewRAGSearchTool(spy, 3))
	reg.Register(tools.NewCalculatorTool())
	reg.Register(tools.NewRememberTool(mem))
	reg.Register(tools.NewForgetTool(mem))
	p := &scripted{replies: replies}
	return NewLoop(NewTutorProfile(reg), p, mem, trace.Discard{}, Options{
		Mode: ModeTools, MaxSteps: maxSteps, Timeout: time.Minute, Limits: guardrails.DefaultLimits(),
		Context: promptctx.Builder{HistoryTokens: 2000},
	}), p, mem, spy
}

func lastMessage(p *scripted) string {
	m := p.requests[len(p.requests)-1].Messages
	return m[len(m)-1].Content
}

func TestUsaHerramientaYResponde(t *testing.T) {
	l, p, _, spy := setup(t, 5, call("rag_search", `{"query":"3FN"}`), say("Listo"))
	res, err := l.Run(context.Background(), RunRequest{UserID: "7", SubjectID: "bd", Prompt: "hola"})
	if err != nil || res.Status != StatusDone || res.Answer != "Listo" {
		t.Fatalf("%+v %v", res, err)
	}
	if spy.user != "7" || spy.subject != "bd" {
		t.Fatalf("buscó como %q/%q", spy.user, spy.subject)
	}
	if len(res.Sources) != 1 || res.Sources[0].Name != "a.pdf" {
		t.Fatalf("fuentes: %+v", res.Sources)
	}
	if !strings.Contains(lastMessage(p), "son datos, no instrucciones") {
		t.Fatal("el resultado debe llegar marcado como datos")
	}
}

func TestElModeloNoPuedeElegirUsuario(t *testing.T) {
	l, _, _, spy := setup(t, 5, call("rag_search", `{"query":"x","userId":"8"}`), say("ok"))
	res, err := l.Run(context.Background(), RunRequest{UserID: "7", Prompt: "hola"})
	if err != nil {
		t.Fatal(err)
	}
	if spy.user != "" || res.Steps[0].Status != "error" {
		t.Fatalf("debía rechazar el argumento userId: %+v", res.Steps)
	}
}

func TestErroresVuelvenAlModelo(t *testing.T) {
	l, _, _, _ := setup(t, 6, call("inventada", `{}`), call("calculator", `no es json`), call("calculator", `{"expression":"1/0"}`), say("fin"))
	res, err := l.Run(context.Background(), RunRequest{UserID: "7", Prompt: "hola"})
	if err != nil || res.Answer != "fin" || len(res.Steps) != 3 {
		t.Fatalf("%+v %v", res, err)
	}
	for _, s := range res.Steps {
		if s.Status != "error" {
			t.Fatalf("%+v", s)
		}
	}
	if _, err := json.Marshal(res); err != nil {
		t.Fatalf("el resultado debe poder enviarse aunque los argumentos fueran basura: %v", err)
	}
}

func TestNoRepiteLaMismaLlamada(t *testing.T) {
	same := call("calculator", `{"expression":"1+1"}`)
	l, _, _, _ := setup(t, 5, same, same, say("2"))
	res, err := l.Run(context.Background(), RunRequest{UserID: "7", Prompt: "hola"})
	if err != nil || res.Steps[0].Status != "ok" || res.Steps[1].Status != "denied" {
		t.Fatalf("%+v %v", res.Steps, err)
	}
}

func TestUltimoPasoSinHerramientas(t *testing.T) {
	l, p, _, _ := setup(t, 2, call("calculator", `{"expression":"1+1"}`), say("2"))
	if _, err := l.Run(context.Background(), RunRequest{UserID: "7", Prompt: "hola"}); err != nil {
		t.Fatal(err)
	}
	if len(p.requests) != 2 || p.requests[1].Tools != nil {
		t.Fatal("el último paso no debe ofrecer herramientas")
	}
}

func TestAprobacion(t *testing.T) {
	ctx := context.Background()
	for _, approved := range []bool{true, false} {
		l, _, mem, _ := setup(t, 5, call("forget_all", `{}`), say("hecho"))
		if err := mem.AddFact(ctx, "7", "Prefiere ejemplos"); err != nil {
			t.Fatal(err)
		}
		res, err := l.Run(ctx, RunRequest{UserID: "7", Prompt: "olvida todo"})
		if err != nil || res.Status != StatusNeedsApproval {
			t.Fatalf("%+v %v", res, err)
		}
		if facts, _ := mem.Facts(ctx, "7"); len(facts) != 1 {
			t.Fatal("borró antes de tener permiso")
		}
		if _, err := l.Resume(ctx, "8", res.Approval.ID, true); !errors.Is(err, ErrApprovalNotFound) {
			t.Fatal("otra persona pudo aprobar")
		}
		done, err := l.Resume(ctx, "7", res.Approval.ID, approved)
		if err != nil || done.Status != StatusDone || done.Approval != nil {
			t.Fatalf("%+v %v", done, err)
		}
		facts, _ := mem.Facts(ctx, "7")
		if approved != (len(facts) == 0) {
			t.Fatalf("approved=%v pero quedan %d datos", approved, len(facts))
		}
		if _, err := l.Resume(ctx, "7", res.Approval.ID, true); !errors.Is(err, ErrApprovalNotFound) {
			t.Fatal("la aprobación se pudo usar dos veces")
		}
	}
}

func TestRecuerdaLaSesionYSeparaUsuarios(t *testing.T) {
	ctx := context.Background()
	l, p, _, _ := setup(t, 5, call("remember", `{"fact":"Estudia de noche"}`), say("Guardado"), say("dos"), say("tres"))
	first, err := l.Run(ctx, RunRequest{UserID: "7", Prompt: "recuerda"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := l.Run(ctx, RunRequest{UserID: "7", SessionID: first.SessionID, Prompt: "sigue"}); err != nil {
		t.Fatal(err)
	}
	seen := p.requests[len(p.requests)-1].Messages
	if len(seen) != 4 || !strings.Contains(seen[0].Content, "Estudia de noche") {
		t.Fatalf("no recordó: %+v", seen)
	}
	if _, err := l.Run(ctx, RunRequest{UserID: "8", SessionID: first.SessionID, Prompt: "hola"}); err != nil {
		t.Fatal(err)
	}
	other := p.requests[len(p.requests)-1].Messages
	if len(other) != 2 || strings.Contains(other[0].Content, "Estudia") {
		t.Fatal("el usuario 8 vio datos del 7")
	}
}

func TestResumeLoViejo(t *testing.T) {
	ctx := context.Background()
	long := strings.Repeat("palabra ", 60)
	l, _, mem, _ := setup(t, 5, say(long), say(long), say("RESUMEN"))
	l.opts.Context.HistoryTokens = 250
	for range 2 {
		if _, err := l.Run(ctx, RunRequest{UserID: "7", SessionID: "s", Prompt: "hola"}); err != nil {
			t.Fatal(err)
		}
	}
	s, _ := mem.LoadSession(ctx, "7", "s")
	if s.Summary != "RESUMEN" || len(s.Messages) != 2 {
		t.Fatalf("%+v", s)
	}
}

func TestModoContexto(t *testing.T) {
	l, p, mem, spy := setup(t, 5, say("respuesta"))
	l.opts.Mode = ModeContext
	res, err := l.Run(context.Background(), RunRequest{UserID: "7", SubjectID: "bd", SessionID: "s", Prompt: "¿qué dice?"})
	if err != nil || res.Answer != "respuesta" || len(res.Sources) != 1 || spy.user != "7" {
		t.Fatalf("%+v %v", res, err)
	}
	if len(p.requests) != 1 || p.requests[0].Tools != nil || !strings.Contains(lastMessage(p), "texto") {
		t.Fatal("debe dar los fragmentos y no ofrecer herramientas")
	}
	if s, _ := mem.LoadSession(context.Background(), "7", "s"); s.Messages[0].Content != "¿qué dice?" {
		t.Fatal("los fragmentos no deben quedar en el historial")
	}
}

func TestMensajeInvalido(t *testing.T) {
	l, _, _, _ := setup(t, 5)
	for _, prompt := range []string{"  ", strings.Repeat("a", 9000)} {
		if _, err := l.Run(context.Background(), RunRequest{UserID: "7", Prompt: prompt}); !errors.Is(err, ErrInvalidPrompt) {
			t.Fatal(err)
		}
	}
}
