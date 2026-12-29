package runner

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"sync"
	"time"

	"worker-job/bridge/internal/procutil"
	"worker-job/bridge/internal/protocol"
	"worker-job/bridge/internal/state"
)

const defaultTaskTimeout = 90 * time.Second

var secretPatterns = []*regexp.Regexp{
	regexp.MustCompile(`sk-[A-Za-z0-9_\-]{16,}`),
	regexp.MustCompile(`AIza[0-9A-Za-z_\-]{20,}`),
	regexp.MustCompile(`gh[pousr]_[A-Za-z0-9_]{20,}`),
	regexp.MustCompile(`(?i)(api[_-]?key|token|secret|password)\s*[:=]\s*["']?[^\s"']{8,}`),
}

// Runner ejecuta pruebas y tareas reales en los CLIs locales del PC.
type Runner struct {
	store   *state.Store
	mu      sync.Mutex
	cancels map[string]context.CancelFunc
}

func New(store *state.Store) *Runner {
	return &Runner{
		store:   store,
		cancels: make(map[string]context.CancelFunc),
	}
}

// StartTest lanza una prueba real contra un proveedor detectado y emite eventos al Store.
func (r *Runner) StartTest(providerID, model, prompt, workDir string) (protocol.TaskInfo, error) {
	prov, ok := r.store.ProviderByID(providerID)
	if !ok {
		return protocol.TaskInfo{}, fmt.Errorf("proveedor desconocido: %s", providerID)
	}
	if !prov.Installed || !prov.Ready {
		return protocol.TaskInfo{}, fmt.Errorf("%s no está listo en este PC (%s)", prov.Name, prov.AuthHint)
	}
	prompt = strings.TrimSpace(prompt)
	if prompt == "" {
		prompt = "Responde en una sola frase corta confirmando que estás conectado al Puente NEXO y di qué modelo eres."
	}
	if model == "" && prov.ModelsLive && len(prov.Models) > 0 {
		model = prov.Models[0]
	}
	if workDir == "" {
		if cwd, err := os.Getwd(); err == nil {
			workDir = cwd
		}
	}

	taskID := "t-" + shortID()
	task := protocol.TaskInfo{
		ID:         taskID,
		ProviderID: providerID,
		Model:      model,
		Prompt:     prompt,
		Status:     "running",
		StartedAt:  protocol.NowISO(),
		Logs:       []string{fmt.Sprintf("▶ Lanzando %s (%s)...", prov.Name, defaultStr(model, "modelo por defecto"))},
		WorkingDir: workDir,
	}

	ctx, cancel := context.WithTimeout(context.Background(), defaultTaskTimeout)
	r.mu.Lock()
	r.cancels[taskID] = cancel
	r.mu.Unlock()

	r.store.StartTask(task)

	go r.execute(ctx, task, prov)
	return task, nil
}

func (r *Runner) Cancel(taskID string) bool {
	r.mu.Lock()
	cancel, ok := r.cancels[taskID]
	r.mu.Unlock()
	if ok {
		cancel()
	}
	return ok
}

func (r *Runner) execute(ctx context.Context, task protocol.TaskInfo, prov protocol.ProviderStatus) {
	started := time.Now()
	defer func() {
		r.mu.Lock()
		if c, ok := r.cancels[task.ID]; ok {
			c()
			delete(r.cancels, task.ID)
		}
		r.mu.Unlock()
	}()

	if prov.ID == "ollama" {
		r.runOllama(ctx, task, started)
		return
	}

	cmd, displayCmd, err := buildCommand(ctx, prov, task.Model, task.Prompt)
	if err != nil {
		r.store.FinishTask(task.ID, "error", "", err.Error(), protocol.TokenUsage{}, time.Since(started).Milliseconds())
		return
	}
	if task.WorkingDir != "" {
		cmd.Dir = task.WorkingDir
	}
	procutil.HideWindow(cmd)
	r.store.AppendTaskLog(task.ID, "$ "+displayCmd)

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		r.store.FinishTask(task.ID, "error", "", err.Error(), protocol.TokenUsage{}, time.Since(started).Milliseconds())
		return
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		r.store.FinishTask(task.ID, "error", "", err.Error(), protocol.TokenUsage{}, time.Since(started).Milliseconds())
		return
	}

	if err := cmd.Start(); err != nil {
		r.store.FinishTask(task.ID, "error", "", err.Error(), protocol.TokenUsage{}, time.Since(started).Milliseconds())
		return
	}

	var (
		outMu     sync.Mutex
		answer    strings.Builder
		plainOut  strings.Builder
		errBuf    strings.Builder
		realUsage protocol.TokenUsage
	)

	var wg sync.WaitGroup
	wg.Add(2)

	// Lee stdout línea a línea (NDJSON o texto plano).
	go func() {
		defer wg.Done()
		sc := bufio.NewScanner(stdout)
		sc.Buffer(make([]byte, 0, 64*1024), 2*1024*1024)
		for sc.Scan() {
			raw := RedactSecrets(sc.Text())
			trimmed := strings.TrimSpace(raw)
			if trimmed == "" {
				continue
			}
			textChunk, usage, logLine := parseStreamLine(trimmed)
			outMu.Lock()
			if textChunk != "" {
				answer.WriteString(textChunk)
			} else if !strings.HasPrefix(trimmed, "{") {
				plainOut.WriteString(trimmed + "\n")
			}
			if usage.Total > 0 {
				if usage.Input > realUsage.Input {
					realUsage.Input = usage.Input
				}
				if usage.Output > realUsage.Output {
					realUsage.Output = usage.Output
				}
				realUsage.Total = realUsage.Input + realUsage.Output
				realUsage.Estimated = false
			}
			curOut := strings.TrimSpace(answer.String())
			curUsage := realUsage
			outMu.Unlock()

			if logLine != "" {
				r.store.AppendTaskLog(task.ID, logLine)
			}
			if curOut != "" || curUsage.Total > 0 {
				r.store.UpdateTaskProgress(task.ID, curOut, curUsage, time.Since(started).Milliseconds())
			}
		}
	}()

	// Lee stderr para diagnósticos.
	go func() {
		defer wg.Done()
		sc := bufio.NewScanner(stderr)
		sc.Buffer(make([]byte, 0, 32*1024), 512*1024)
		for sc.Scan() {
			line := RedactSecrets(strings.TrimSpace(sc.Text()))
			if line == "" {
				continue
			}
			outMu.Lock()
			errBuf.WriteString(line + "\n")
			outMu.Unlock()
			r.store.AppendTaskLog(task.ID, "[stderr] "+clip(line, 180))
		}
	}()

	wg.Wait()
	waitErr := cmd.Wait()
	dur := time.Since(started).Milliseconds()

	finalOut := strings.TrimSpace(answer.String())
	if finalOut == "" {
		finalOut = strings.TrimSpace(plainOut.String())
	}

	usage := realUsage
	if usage.Total == 0 {
		inEst := estimateTokens(task.Prompt)
		outEst := estimateTokens(finalOut)
		usage = protocol.TokenUsage{
			Input:     inEst,
			Output:    outEst,
			Total:     inEst + outEst,
			Estimated: true,
		}
	}

	if errors.Is(ctx.Err(), context.Canceled) {
		r.store.AppendTaskLog(task.ID, "■ Cancelado por el usuario")
		r.store.FinishTask(task.ID, "cancelled", finalOut, "Cancelado", usage, dur)
		return
	}
	if errors.Is(ctx.Err(), context.DeadlineExceeded) {
		r.store.AppendTaskLog(task.ID, "⏱ Tiempo límite alcanzado")
		r.store.FinishTask(task.ID, "error", finalOut, "Tiempo límite agotado (90s)", usage, dur)
		return
	}
	if waitErr != nil && finalOut == "" {
		msg := strings.TrimSpace(errBuf.String())
		if msg == "" {
			msg = waitErr.Error()
		}
		r.store.AppendTaskLog(task.ID, "✕ Error: "+clip(msg, 200))
		r.store.FinishTask(task.ID, "error", finalOut, clip(msg, 300), usage, dur)
		return
	}

	r.store.AppendTaskLog(task.ID, fmt.Sprintf("✓ Listo en %.1fs (%d tok)", float64(dur)/1000.0, usage.Total))
	r.store.FinishTask(task.ID, "done", finalOut, "", usage, dur)
}

func (r *Runner) runOllama(ctx context.Context, task protocol.TaskInfo, started time.Time) {
	model := task.Model
	if model == "" {
		r.store.FinishTask(task.ID, "error", "", "No hay modelos descargados en Ollama", protocol.TokenUsage{}, time.Since(started).Milliseconds())
		return
	}
	r.store.AppendTaskLog(task.ID, "POST http://127.0.0.1:11434/api/generate ("+model+")")
	body, _ := json.Marshal(map[string]any{
		"model":  model,
		"prompt": task.Prompt,
		"stream": false,
	})
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, "http://127.0.0.1:11434/api/generate", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	dur := time.Since(started).Milliseconds()
	if err != nil {
		r.store.FinishTask(task.ID, "error", "", err.Error(), protocol.TokenUsage{}, dur)
		return
	}
	defer resp.Body.Close()

	var res struct {
		Response        string `json:"response"`
		PromptEvalCount int    `json:"prompt_eval_count"`
		EvalCount       int    `json:"eval_count"`
		Error           string `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		r.store.FinishTask(task.ID, "error", "", err.Error(), protocol.TokenUsage{}, dur)
		return
	}
	if res.Error != "" {
		r.store.FinishTask(task.ID, "error", "", res.Error, protocol.TokenUsage{}, dur)
		return
	}
	usage := protocol.TokenUsage{
		Input:     res.PromptEvalCount,
		Output:    res.EvalCount,
		Total:     res.PromptEvalCount + res.EvalCount,
		Estimated: res.PromptEvalCount+res.EvalCount == 0,
	}
	if usage.Total == 0 {
		usage.Input = estimateTokens(task.Prompt)
		usage.Output = estimateTokens(res.Response)
		usage.Total = usage.Input + usage.Output
	}
	r.store.AppendTaskLog(task.ID, fmt.Sprintf("✓ Listo en %.1fs (%d tok)", float64(dur)/1000.0, usage.Total))
	r.store.FinishTask(task.ID, "done", strings.TrimSpace(res.Response), "", usage, dur)
}

func buildCommand(ctx context.Context, prov protocol.ProviderStatus, model, prompt string) (*exec.Cmd, string, error) {
	switch prov.ID {
	case "opencode":
		args := []string{"run", "--format", "json"}
		if model != "" {
			args = append(args, "--model", model)
		}
		args = append(args, prompt)
		return exec.CommandContext(ctx, prov.Path, args...), "opencode run --format json --model " + defaultStr(model, "auto"), nil

	case "copilot":
		if prov.Via == "opencode" {
			m := model
			if m == "" {
				m = "github-copilot/auto"
			}
			args := []string{"run", "--format", "json", "--model", m, prompt}
			return exec.CommandContext(ctx, prov.Path, args...), "opencode run --format json --model " + m, nil
		}
		args := []string{"-p", prompt}
		return exec.CommandContext(ctx, prov.Path, args...), "copilot -p <prompt>", nil

	case "claude":
		args := []string{"-p", "--output-format", "stream-json", "--verbose"}
		if model != "" {
			args = append(args, "--model", model)
		}
		args = append(args, prompt)
		return exec.CommandContext(ctx, prov.Path, args...), "claude -p --output-format stream-json", nil

	case "codex":
		args := []string{"exec", "--json", "--skip-git-repo-check"}
		if model != "" {
			args = append(args, "-m", model)
		}
		args = append(args, prompt)
		return exec.CommandContext(ctx, prov.Path, args...), "codex exec --json", nil

	case "antigravity":
		// En agy, -p recibe el prompt como su argumento inmediato.
		args := []string{"--output-format", "stream-json"}
		if model != "" && prov.ModelsLive {
			args = append(args, "--model", model)
		}
		args = append(args, "-p", prompt)
		return exec.CommandContext(ctx, prov.Path, args...), "agy --output-format stream-json -p <prompt>", nil

	default:
		return nil, "", fmt.Errorf("proveedor sin adaptador: %s", prov.ID)
	}
}

// parseStreamLine intenta extraer texto y tokens de los formatos NDJSON de Claude, Codex, OpenCode y Antigravity.
func parseStreamLine(line string) (text string, usage protocol.TokenUsage, logLine string) {
	if !strings.HasPrefix(line, "{") {
		return "", protocol.TokenUsage{}, clip(line, 180)
	}
	var obj map[string]any
	if err := json.Unmarshal([]byte(line), &obj); err != nil {
		return "", protocol.TokenUsage{}, clip(line, 180)
	}

	usage = extractUsage(obj)
	evType, _ := obj["type"].(string)

	// Formato OpenCode JSON: {"type":"text","part":{"text":"..."}}
	if part, ok := obj["part"].(map[string]any); ok {
		if t, ok := part["text"].(string); ok && t != "" {
			return t, usage, clip(t, 160)
		}
		if tok := extractUsage(part); tok.Total > usage.Total {
			usage = tok
		}
	}

	// Formato Claude / Antigravity: {"type":"result","result":"..."} o {"type":"assistant","message":{"content":[...]}}
	if res, ok := obj["result"].(string); ok && res != "" {
		return res, usage, "✓ Respuesta recibida"
	}
	if msg, ok := obj["message"].(map[string]any); ok {
		if content, ok := msg["content"].([]any); ok {
			var sb strings.Builder
			for _, item := range content {
				if m, ok := item.(map[string]any); ok {
					if t, ok := m["text"].(string); ok {
						sb.WriteString(t)
					}
				}
			}
			if sb.Len() > 0 {
				return sb.String(), usage, clip(sb.String(), 160)
			}
		}
		if tok := extractUsage(msg); tok.Total > usage.Total {
			usage = tok
		}
	}

	// Formato Codex exec --json: {"type":"item.completed","item":{"type":"agent_message","text":"..."}}
	if item, ok := obj["item"].(map[string]any); ok {
		if t, ok := item["text"].(string); ok && t != "" {
			return t, usage, clip(t, 160)
		}
	}

	// Formato genérico delta / text
	if delta, ok := obj["delta"].(string); ok && delta != "" {
		return delta, usage, ""
	}
	if t, ok := obj["text"].(string); ok && t != "" {
		return t, usage, clip(t, 160)
	}

	if evType != "" {
		if usage.Total > 0 {
			return "", usage, fmt.Sprintf("[%s] %d in / %d out tok", evType, usage.Input, usage.Output)
		}
		return "", usage, "[" + evType + "]"
	}
	return "", usage, ""
}

func extractUsage(m map[string]any) protocol.TokenUsage {
	var u protocol.TokenUsage
	inspect := func(src map[string]any) {
		if src == nil {
			return
		}
		if v := intField(src, "input_tokens", "inputTokens", "input", "prompt_tokens"); v > u.Input {
			u.Input = v
		}
		if v := intField(src, "output_tokens", "outputTokens", "output", "completion_tokens"); v > u.Output {
			u.Output = v
		}
		if tot := intField(src, "total_tokens", "totalTokens", "total"); tot > u.Total {
			u.Total = tot
		}
	}
	inspect(m)
	if sub, ok := m["usage"].(map[string]any); ok {
		inspect(sub)
	}
	if sub, ok := m["tokens"].(map[string]any); ok {
		inspect(sub)
	}
	if u.Input+u.Output > u.Total {
		u.Total = u.Input + u.Output
	}
	return u
}

func intField(m map[string]any, keys ...string) int {
	for _, k := range keys {
		if v, ok := m[k]; ok {
			if f, ok := v.(float64); ok && f > 0 {
				return int(f)
			}
		}
	}
	return 0
}

func RedactSecrets(s string) string {
	out := s
	for _, re := range secretPatterns {
		out = re.ReplaceAllString(out, "[OCULTO]")
	}
	return out
}

func estimateTokens(text string) int {
	r := len([]rune(strings.TrimSpace(text)))
	if r == 0 {
		return 0
	}
	n := r / 4
	if n < 1 {
		n = 1
	}
	return n
}

func clip(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max-1]) + "…"
}

func defaultStr(v, fb string) string {
	if strings.TrimSpace(v) == "" {
		return fb
	}
	return v
}

func shortID() string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
