// Package agent contiene el ciclo: el modelo piensa, pide una herramienta, el
// harness la ejecuta, el modelo ve el resultado y repite hasta responder.
package agent

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"

	"worker-job/agent-harness/internal/guardrails"
	"worker-job/agent-harness/internal/llm"
	"worker-job/agent-harness/internal/memory"
	"worker-job/agent-harness/internal/promptctx"
	"worker-job/agent-harness/internal/tools"
	"worker-job/agent-harness/internal/trace"
)

const (
	StatusDone          = "done"
	StatusNeedsApproval = "needs_approval"

	toolTimeout = 30 * time.Second
)

var (
	ErrInvalidPrompt    = errors.New("el mensaje está vacío o es demasiado largo")
	ErrApprovalNotFound = errors.New("la aprobación no existe o caducó")
	ErrEmptyAnswer      = errors.New("el modelo no devolvió una respuesta")
	ErrBusy             = errors.New("hay demasiadas aprobaciones pendientes")
)

type RunRequest struct {
	UserID    string
	SubjectID string
	SessionID string
	Prompt    string
}

type Step struct {
	Tool   string          `json:"tool"`
	Args   json.RawMessage `json:"args,omitempty"`
	Status string          `json:"status"` // ok, error, denied
}

type Approval struct {
	ID          string          `json:"id"`
	Tool        string          `json:"tool"`
	Description string          `json:"description"`
	Args        json.RawMessage `json:"args,omitempty"`
}

type RunResult struct {
	RunID     string         `json:"runId"`
	SessionID string         `json:"sessionId"`
	Status    string         `json:"status"`
	Answer    string         `json:"answer"`
	Steps     []Step         `json:"steps"`
	Sources   []tools.Source `json:"sources"`
	Approval  *Approval      `json:"approval,omitempty"`
	Usage     llm.Usage      `json:"usage"`
}

// Mode decide quién busca en los documentos.
type Mode string

const (
	// ModeTools: el modelo elige las herramientas. Necesita un modelo capaz.
	ModeTools Mode = "tools"
	// ModeContext: el harness busca antes y le da los fragmentos, sin
	// herramientas. Es lo que funciona con modelos locales pequeños.
	ModeContext Mode = "context"
)

const searchTool = "rag_search"

type Options struct {
	Mode     Mode
	MaxSteps int
	Timeout  time.Duration
	Limits   guardrails.Limits
	Context  promptctx.Builder
}

// Loop ejecuta el ciclo agéntico (Plan -> Act/Tool -> Observe -> Answer).
type Loop struct {
	profile  Profile
	provider llm.Provider
	memory   memory.Store
	trace    trace.Recorder
	opts     Options

	pending  *approvals
	sessions keyedLocks
}

func NewLoop(profile Profile, provider llm.Provider, mem memory.Store, rec trace.Recorder, opts Options) *Loop {
	return &Loop{
		profile: profile, provider: provider, memory: mem, trace: rec, opts: opts,
		pending: newApprovals(), sessions: keyedLocks{items: map[string]*lockEntry{}},
	}
}

// run es el estado de una ejecución.
type run struct {
	req      RunRequest
	messages []llm.Message
	guard    *guardrails.Guard
	steps    int
	result   RunResult
}

func (l *Loop) Run(ctx context.Context, req RunRequest) (RunResult, error) {
	req.Prompt = strings.TrimSpace(req.Prompt)
	if req.Prompt == "" || len([]rune(req.Prompt)) > l.opts.Limits.MaxPromptChars {
		return RunResult{}, ErrInvalidPrompt
	}
	if req.SessionID == "" {
		req.SessionID = newID()
	}
	ctx, cancel := context.WithTimeout(ctx, l.opts.Timeout)
	defer cancel()

	session, err := l.memory.LoadSession(ctx, req.UserID, req.SessionID)
	if err != nil {
		return RunResult{}, err
	}
	facts, err := l.memory.Facts(ctx, req.UserID)
	if err != nil {
		return RunResult{}, err
	}

	system := l.profile.Prompt
	if l.opts.Mode == ModeContext {
		system = l.profile.ContextPrompt
	}
	r := &run{
		req:      req,
		messages: l.opts.Context.Build(system, facts, session, req.Prompt),
		guard:    guardrails.NewGuard(l.opts.Limits),
		result: RunResult{
			RunID: newID(), SessionID: req.SessionID, Steps: []Step{}, Sources: []tools.Source{},
		},
	}
	if l.opts.Mode == ModeContext {
		if err := l.ground(ctx, r); err != nil {
			return RunResult{}, err
		}
	}
	return l.drive(ctx, r)
}

// ground busca con la pregunta tal cual y la acompaña de los fragmentos.
func (l *Loop) ground(ctx context.Context, r *run) error {
	tool, ok := l.profile.Tools.Get(searchTool)
	if !ok {
		return fmt.Errorf("el modo %s necesita la herramienta %s", ModeContext, searchTool)
	}
	out, err := tool.Execute(ctx, tools.Caller{UserID: r.req.UserID, SubjectID: r.req.SubjectID}, map[string]any{"query": r.req.Prompt})
	if err != nil {
		return err
	}
	r.addSources(out.Sources)
	r.result.Steps = append(r.result.Steps, Step{Tool: searchTool, Status: "ok"})
	text := l.opts.Limits.WrapToolResult(out.Content)
	l.record(r, trace.Event{Kind: "tool", Name: searchTool + ":ok", Detail: text})

	question := &r.messages[len(r.messages)-1]
	question.Content = text + "\n\nPREGUNTA:\n" + question.Content
	return nil
}

// Resume continúa una ejecución que esperaba a una persona.
func (l *Loop) Resume(ctx context.Context, userID, approvalID string, approved bool) (RunResult, error) {
	p, ok := l.pending.take(approvalID, userID)
	if !ok {
		return RunResult{}, ErrApprovalNotFound
	}
	ctx, cancel := context.WithTimeout(ctx, l.opts.Timeout)
	defer cancel()

	r, call := p.run, p.calls[0]
	r.result.Approval = nil
	if approved {
		l.execute(ctx, r, call)
	} else {
		l.observe(r, call, "denied", "La persona no autorizó esta acción. No la intentes de nuevo.")
	}
	if paused, err := l.act(ctx, r, p.calls[1:]); paused || err != nil {
		return r.result, err
	}
	return l.drive(ctx, r)
}

// drive repite modelo → herramientas hasta tener respuesta o agotar los pasos.
func (l *Loop) drive(ctx context.Context, r *run) (RunResult, error) {
	for {
		req := llm.Request{Messages: r.messages}
		// En el último paso no se ofrecen herramientas: así siempre responde.
		last := l.opts.Mode == ModeContext || r.steps >= l.opts.MaxSteps-1
		if !last {
			req.Tools = l.profile.Tools.Specs()
		}
		r.steps++

		started := time.Now()
		res, err := l.provider.Chat(ctx, req)
		if err != nil {
			l.record(r, trace.Event{Kind: "error", Name: "model", Detail: err.Error()})
			return RunResult{}, err
		}
		r.result.Usage.Add(res.Usage)
		l.record(r, trace.Event{
			Kind: "model", Name: l.provider.Model(), Detail: res.Message.Content,
			DurationMS: time.Since(started).Milliseconds(), Tokens: res.Usage.InputTokens + res.Usage.OutputTokens,
		})

		if last || len(res.Message.ToolCalls) == 0 {
			if res.Message.Content == "" {
				return RunResult{}, ErrEmptyAnswer
			}
			return l.finish(ctx, r, res.Message.Content)
		}
		r.messages = append(r.messages, res.Message)
		if paused, err := l.act(ctx, r, res.Message.ToolCalls); paused || err != nil {
			return r.result, err
		}
	}
}

// act atiende las llamadas en orden. Devuelve true si se detuvo a preguntar.
func (l *Loop) act(ctx context.Context, r *run, calls []llm.ToolCall) (bool, error) {
	for i, call := range calls {
		tool, ok := l.profile.Tools.Get(call.Name)
		if !ok {
			l.observe(r, call, "error", "Esa herramienta no existe.")
			continue
		}
		if _, err := tools.ParseArgs(tool, call.Arguments); err != nil {
			l.observe(r, call, "error", err.Error())
			continue
		}
		decision, reason := r.guard.Check(tool, call)
		switch decision {
		case guardrails.Deny:
			l.observe(r, call, "denied", reason)
		case guardrails.AskHuman:
			id := newID()
			if !l.pending.add(id, pendingRun{run: r, calls: calls[i:]}) {
				return false, ErrBusy
			}
			r.result.Status = StatusNeedsApproval
			r.result.Approval = &Approval{ID: id, Tool: call.Name, Description: tool.Description(), Args: call.Arguments}
			l.record(r, trace.Event{Kind: "approval", Name: call.Name, Detail: "esperando a la persona"})
			return true, nil
		default:
			l.execute(ctx, r, call)
		}
	}
	return false, nil
}

func (l *Loop) execute(ctx context.Context, r *run, call llm.ToolCall) {
	tool, _ := l.profile.Tools.Get(call.Name)
	args, err := tools.ParseArgs(tool, call.Arguments)
	if err != nil {
		l.observe(r, call, "error", err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(ctx, toolTimeout)
	defer cancel()

	caller := tools.Caller{UserID: r.req.UserID, SubjectID: r.req.SubjectID}
	out, err := tool.Execute(ctx, caller, args)
	if err != nil {
		l.observe(r, call, "error", "La herramienta falló: "+err.Error())
		return
	}
	r.addSources(out.Sources)
	l.observe(r, call, "ok", out.Content)
}

// observe devuelve el resultado al modelo y lo deja anotado. Los fallos también
// son observaciones: el modelo puede corregir y seguir.
func (l *Loop) observe(r *run, call llm.ToolCall, status string, content any) {
	text := l.opts.Limits.WrapToolResult(content)
	r.messages = append(r.messages, llm.Message{Role: llm.RoleTool, ToolCallID: call.ID, Content: text})
	step := Step{Tool: call.Name, Status: status}
	if json.Valid(call.Arguments) {
		step.Args = call.Arguments
	}
	r.result.Steps = append(r.result.Steps, step)
	l.record(r, trace.Event{Kind: "tool", Name: call.Name + ":" + status, Detail: string(call.Arguments) + " → " + text})
}

// finish guarda el turno. Solo se guardan pregunta y respuesta: los resultados
// de las herramientas ocupan mucho y se pueden volver a pedir.
func (l *Loop) finish(ctx context.Context, r *run, answer string) (RunResult, error) {
	r.result.Status, r.result.Answer = StatusDone, answer
	l.record(r, trace.Event{Kind: "answer", Detail: answer, Tokens: r.result.Usage.InputTokens + r.result.Usage.OutputTokens})

	// Se relee dentro del candado para no pisar otro mensaje de la misma sesión.
	unlock := l.sessions.lock(r.req.UserID + "\x00" + r.req.SessionID)
	defer unlock()
	session, err := l.memory.LoadSession(ctx, r.req.UserID, r.req.SessionID)
	if err != nil {
		return RunResult{}, err
	}
	session.Messages = append(session.Messages,
		llm.Message{Role: llm.RoleUser, Content: r.req.Prompt},
		llm.Message{Role: llm.RoleAssistant, Content: answer})

	compacted, usage, err := l.opts.Context.Compact(ctx, l.provider, session)
	r.result.Usage.Add(usage)
	if err != nil {
		log.Printf("no se pudo resumir la sesión: %v", err)
	}
	// Aunque el resumen agote el tiempo, la respuesta se guarda.
	if err := l.memory.SaveSession(context.WithoutCancel(ctx), r.req.UserID, r.req.SessionID, compacted); err != nil {
		return RunResult{}, fmt.Errorf("guardar la sesión: %w", err)
	}
	return r.result, nil
}

func (l *Loop) record(r *run, e trace.Event) {
	e.RunID = r.result.RunID
	l.trace.Record(e)
}

func (r *run) addSources(sources []tools.Source) {
	for _, s := range sources {
		known := false
		for _, old := range r.result.Sources {
			known = known || old.DocumentID == s.DocumentID && old.SubjectID == s.SubjectID
		}
		if !known {
			r.result.Sources = append(r.result.Sources, s)
		}
	}
}

func newID() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

// keyedLocks da un candado por sesión y lo libera cuando nadie lo usa.
type keyedLocks struct {
	mu    sync.Mutex
	items map[string]*lockEntry
}

type lockEntry struct {
	sync.Mutex
	users int
}

func (k *keyedLocks) lock(key string) func() {
	k.mu.Lock()
	e := k.items[key]
	if e == nil {
		e = &lockEntry{}
		k.items[key] = e
	}
	e.users++
	k.mu.Unlock()
	e.Lock()
	return func() {
		e.Unlock()
		k.mu.Lock()
		if e.users--; e.users == 0 {
			delete(k.items, key)
		}
		k.mu.Unlock()
	}
}
