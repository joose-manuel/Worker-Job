package detector

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"

	"worker-job/bridge/internal/procutil"
	"worker-job/bridge/internal/protocol"
)

var claudeModelRe = regexp.MustCompile(`"model"\s*:\s*"(claude-[a-zA-Z0-9._-]+)"`)

// Scan detecta en paralelo los CLIs de IA instalados en este PC y sus modelos.
func Scan(ctx context.Context) []protocol.ProviderStatus {
	// Primero detectamos OpenCode porque también puede exponer modelos de GitHub Copilot.
	var (
		wg          sync.WaitGroup
		claudeRes   protocol.ProviderStatus
		codexRes    protocol.ProviderStatus
		agyRes      protocol.ProviderStatus
		opencodeRes protocol.ProviderStatus
		ollamaRes   protocol.ProviderStatus
		openAllMods []string
	)

	wg.Add(5)
	go func() { defer wg.Done(); claudeRes = detectClaude(ctx) }()
	go func() { defer wg.Done(); codexRes = detectCodex(ctx) }()
	go func() { defer wg.Done(); agyRes = detectAntigravity(ctx) }()
	go func() { defer wg.Done(); opencodeRes, openAllMods = detectOpenCode(ctx) }()
	go func() { defer wg.Done(); ollamaRes = detectOllama(ctx) }()
	wg.Wait()

	copilotRes := detectCopilot(ctx, openAllMods, opencodeRes)

	return []protocol.ProviderStatus{
		claudeRes,
		codexRes,
		agyRes,
		opencodeRes,
		copilotRes,
		ollamaRes,
	}
}

func detectClaude(ctx context.Context) protocol.ProviderStatus {
	p := protocol.ProviderStatus{
		ID:          "claude",
		Name:        "Claude Code",
		Color:       "#fbbf24",
		Command:     "claude",
		Connection:  "claude -p (stream-json)",
		Models:      []string{},
		LastChecked: protocol.NowISO(),
	}
	path := findBinary("claude", extraPaths("claude"))
	if path == "" {
		p.AuthHint = "No instalado en PATH"
		return p
	}
	p.Installed = true
	p.Path = path
	if ver, err := runCmd(ctx, 9*time.Second, path, "--version"); err == nil {
		p.Version = firstLine(ver)
	}
	home, _ := os.UserHomeDir()
	claudeDir := filepath.Join(home, ".claude")
	if dirExists(claudeDir) {
		p.Ready = true
		p.AuthHint = "Sesión local (~/.claude)"
	} else {
		p.Ready = true
		p.AuthHint = "Instalado (ejecuta claude login si pide sesión)"
	}

	// Leemos los modelos reales usados en tu cuenta (~/.claude/settings.json y sesiones recientes).
	found := readClaudeAccountModels(claudeDir)
	if cfgModel := readJSONStringField(filepath.Join(claudeDir, "settings.json"), "model"); cfgModel != "" {
		found = prependUnique(found, cfgModel)
	}
	if len(found) > 0 {
		p.Models = found
		p.ModelsLive = true
		p.AuthHint = "Modelos de tu cuenta (~/.claude)"
	} else {
		// Alias oficiales de Claude Code que siempre apuntan a los modelos más recientes de tu cuenta.
		p.Models = []string{"opus", "sonnet", "haiku"}
	}
	return p
}

func detectCodex(ctx context.Context) protocol.ProviderStatus {
	p := protocol.ProviderStatus{
		ID:          "codex",
		Name:        "Codex",
		Color:       "#22d3ee",
		Command:     "codex",
		Connection:  "codex exec --json",
		Models:      []string{},
		LastChecked: protocol.NowISO(),
	}
	path := findBinary("codex", extraPaths("codex"))
	if path == "" {
		p.AuthHint = "No instalado en PATH"
		return p
	}
	p.Installed = true
	p.Path = path
	if ver, err := runCmd(ctx, 9*time.Second, path, "--version"); err == nil {
		p.Version = firstLine(ver)
	}
	home, _ := os.UserHomeDir()
	codexDir := filepath.Join(home, ".codex")
	if dirExists(codexDir) {
		p.Ready = true
		found := readCodexCacheModels(filepath.Join(codexDir, "models_cache.json"))
		if cfgModel := readTomlValue(filepath.Join(codexDir, "config.toml"), "model"); cfgModel != "" {
			found = prependUnique(found, cfgModel)
		}
		if len(found) > 0 {
			p.Models = found
			p.ModelsLive = true
			p.AuthHint = "Modelos de tu cuenta (~/.codex)"
		} else {
			p.AuthHint = "Sesión local (~/.codex)"
		}
	} else {
		p.Ready = true
		p.AuthHint = "Instalado (verifica codex login)"
	}
	return p
}

func detectAntigravity(ctx context.Context) protocol.ProviderStatus {
	p := protocol.ProviderStatus{
		ID:          "antigravity",
		Name:        "Antigravity",
		Color:       "#c084fc",
		Command:     "agy",
		Connection:  "agy --output-format stream-json -p",
		Models:      []string{},
		LastChecked: protocol.NowISO(),
	}
	path := findBinary("agy", extraPaths("agy"))
	if path == "" {
		p.AuthHint = "No instalado en PATH"
		return p
	}
	p.Installed = true
	p.Path = path
	if ver, err := runCmd(ctx, 9*time.Second, path, "--version"); err == nil {
		p.Version = firstLine(ver)
	}

	// Consultamos los modelos reales directamente a tu cuenta con `agy models`.
	if out, err := runCmdStdout(ctx, 20*time.Second, path, "models"); err == nil {
		for _, raw := range strings.Split(out, "\n") {
			line := strings.TrimSpace(raw)
			if line == "" || strings.HasPrefix(strings.ToLower(line), "fetching") {
				continue
			}
			// Formato de `agy models`: "<model-id>\t<Display Name>"
			fields := strings.SplitN(line, "\t", 2)
			id := strings.TrimSpace(fields[0])
			if id == "" {
				continue
			}
			if parts := strings.Fields(id); len(parts) > 0 {
				id = parts[0]
			}
			if id != "" && strings.Contains(id, "-") {
				p.Models = append(p.Models, id)
			}
		}
		if len(p.Models) > 0 {
			p.ModelsLive = true
		}
	}

	home, _ := os.UserHomeDir()
	p.Ready = true
	if p.ModelsLive {
		p.AuthHint = "Modelos cargados en vivo (cuenta)"
	} else if dirExists(filepath.Join(home, ".gemini")) || dirExists(filepath.Join(home, ".antigravity")) {
		p.AuthHint = "Sesión local (~/.gemini)"
	} else {
		p.AuthHint = "Instalado"
	}
	return p
}

func detectOpenCode(ctx context.Context) (protocol.ProviderStatus, []string) {
	p := protocol.ProviderStatus{
		ID:          "opencode",
		Name:        "OpenCode",
		Color:       "#4ade80",
		Command:     "opencode",
		Connection:  "opencode run --format json",
		Models:      []string{},
		LastChecked: protocol.NowISO(),
	}
	path := findBinary("opencode", extraPaths("opencode"))
	if path == "" {
		p.AuthHint = "No instalado en PATH"
		return p, nil
	}
	p.Installed = true
	p.Path = path
	if ver, err := runCmd(ctx, 9*time.Second, path, "--version"); err == nil {
		p.Version = firstLine(ver)
	}

	var allModels []string
	if out, err := runCmd(ctx, 18*time.Second, path, "models"); err == nil {
		for _, raw := range strings.Split(out, "\n") {
			line := strings.TrimSpace(raw)
			if line == "" || strings.Contains(line, " ") || !strings.Contains(line, "/") {
				continue
			}
			allModels = append(allModels, line)
			if !strings.HasPrefix(line, "github-copilot/") {
				p.Models = append(p.Models, line)
			}
		}
		if len(p.Models) > 0 {
			p.ModelsLive = true
		}
	}
	p.Ready = true
	if len(p.Models) > 0 {
		p.AuthHint = "Modelos cargados en vivo"
	} else {
		p.AuthHint = "Instalado"
	}
	return p, allModels
}

func detectCopilot(ctx context.Context, openCodeAllModels []string, openCode protocol.ProviderStatus) protocol.ProviderStatus {
	p := protocol.ProviderStatus{
		ID:          "copilot",
		Name:        "GitHub Copilot",
		Color:       "#60a5fa",
		Command:     "copilot",
		Connection:  "copilot / opencode",
		Models:      []string{},
		LastChecked: protocol.NowISO(),
	}

	var copilotViaOpenCode []string
	for _, m := range openCodeAllModels {
		if strings.HasPrefix(m, "github-copilot/") {
			copilotViaOpenCode = append(copilotViaOpenCode, m)
		}
	}

	if path := findBinary("copilot", extraPaths("copilot")); path != "" {
		p.Installed = true
		p.Ready = true
		p.Path = path
		p.Connection = "copilot -p"
		if ver, err := runCmd(ctx, 5*time.Second, path, "--version"); err == nil {
			p.Version = firstLine(ver)
		}
		p.Models = append([]string{"copilot/auto"}, copilotViaOpenCode...)
		p.ModelsLive = len(copilotViaOpenCode) > 0
		p.AuthHint = "CLI nativo detectado"
		return p
	}

	if len(copilotViaOpenCode) > 0 && openCode.Installed {
		p.Installed = true
		p.Ready = true
		p.Path = openCode.Path
		p.Via = "opencode"
		p.Version = openCode.Version
		p.Connection = "opencode (github-copilot)"
		p.Models = copilotViaOpenCode
		p.ModelsLive = true
		p.AuthHint = "Conectado vía OpenCode"
		return p
	}

	if ghPath := findBinary("gh", extraPaths("gh")); ghPath != "" {
		if out, err := runCmd(ctx, 5*time.Second, ghPath, "extension", "list"); err == nil && strings.Contains(strings.ToLower(out), "copilot") {
			p.Installed = true
			p.Ready = true
			p.Path = ghPath
			p.Via = "gh"
			p.Connection = "gh copilot"
			p.Models = []string{"gh-copilot"}
			p.AuthHint = "Extensión gh copilot"
			return p
		}
	}

	home, _ := os.UserHomeDir()
	if dirExists(filepath.Join(home, ".copilot")) {
		p.AuthHint = "Perfil ~/.copilot encontrado (sin CLI en PATH)"
	} else {
		p.AuthHint = "No encontrado (instala copilot CLI o vincula en OpenCode)"
	}
	return p
}

func detectOllama(ctx context.Context) protocol.ProviderStatus {
	p := protocol.ProviderStatus{
		ID:          "ollama",
		Name:        "Ollama (local)",
		Color:       "#f472b6",
		Command:     "ollama",
		Connection:  "http://127.0.0.1:11434",
		Models:      []string{},
		LastChecked: protocol.NowISO(),
	}
	path := findBinary("ollama", extraPaths("ollama"))
	if path != "" {
		p.Installed = true
		p.Path = path
		if ver, err := runCmd(ctx, 4*time.Second, path, "--version"); err == nil {
			for _, line := range strings.Split(ver, "\n") {
				t := strings.TrimSpace(line)
				if strings.Contains(strings.ToLower(t), "version") && !strings.HasPrefix(t, "Warning:") {
					p.Version = t
					break
				}
			}
		}
	}

	// Consultamos la API local aunque no esté en PATH.
	reqCtx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()
	req, _ := http.NewRequestWithContext(reqCtx, http.MethodGet, "http://127.0.0.1:11434/api/tags", nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		if p.Installed {
			p.AuthHint = "Instalado (abre Ollama para listar modelos)"
		} else {
			p.AuthHint = "No instalado"
		}
		return p
	}
	defer resp.Body.Close()

	var tags struct {
		Models []struct {
			Name string `json:"name"`
		} `json:"models"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&tags); err == nil {
		p.Installed = true
		p.Ready = true
		p.ModelsLive = true
		for _, m := range tags.Models {
			if m.Name != "" {
				p.Models = append(p.Models, m.Name)
			}
		}
		if len(p.Models) > 0 {
			p.AuthHint = "Servicio local encendido"
		} else {
			p.AuthHint = "Encendido (sin modelos descargados)"
		}
	}
	return p
}

func findBinary(name string, fallbacks []string) string {
	if p, err := exec.LookPath(name); err == nil {
		return p
	}
	for _, candidate := range fallbacks {
		if candidate != "" && fileExists(candidate) {
			return candidate
		}
	}
	return ""
}

func extraPaths(name string) []string {
	home, _ := os.UserHomeDir()
	if runtime.GOOS == "windows" {
		localApp := os.Getenv("LOCALAPPDATA")
		appData := os.Getenv("APPDATA")
		return []string{
			filepath.Join(appData, "npm", name+".cmd"),
			filepath.Join(localApp, name, "bin", name+".exe"),
			filepath.Join(home, ".local", "bin", name+".exe"),
		}
	}
	// macOS / Linux (Homebrew Intel + Apple Silicon + npm global + ~/.local/bin)
	return []string{
		filepath.Join("/opt/homebrew/bin", name),
		filepath.Join("/usr/local/bin", name),
		filepath.Join(home, ".local", "bin", name),
		filepath.Join(home, ".npm-global", "bin", name),
		filepath.Join(home, ".nvm", "current", "bin", name),
	}
}

func runCmd(ctx context.Context, timeout time.Duration, binary string, args ...string) (string, error) {
	cctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	cmd := exec.CommandContext(cctx, binary, args...)
	procutil.HideWindow(cmd)
	var out bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &out
	err := cmd.Run()
	return strings.TrimSpace(out.String()), err
}

func runCmdStdout(ctx context.Context, timeout time.Duration, binary string, args ...string) (string, error) {
	cctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	cmd := exec.CommandContext(cctx, binary, args...)
	procutil.HideWindow(cmd)
	var out, errBuf bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &errBuf
	err := cmd.Run()
	return strings.TrimSpace(out.String()), err
}

func readCodexCacheModels(path string) []string {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil
	}
	var cache struct {
		Models []struct {
			Slug       string `json:"slug"`
			Visibility string `json:"visibility"`
		} `json:"models"`
	}
	if err := json.Unmarshal(b, &cache); err != nil {
		return nil
	}
	var out []string
	seen := map[string]bool{}
	for _, m := range cache.Models {
		if m.Slug == "" || seen[m.Slug] || strings.EqualFold(m.Visibility, "hide") {
			continue
		}
		seen[m.Slug] = true
		out = append(out, m.Slug)
	}
	return out
}

func readClaudeAccountModels(claudeDir string) []string {
	projectsDir := filepath.Join(claudeDir, "projects")
	if !dirExists(projectsDir) {
		return nil
	}
	type fileEntry struct {
		path string
		mod  time.Time
	}
	var files []fileEntry
	_ = filepath.WalkDir(projectsDir, func(p string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(d.Name(), ".jsonl") {
			return nil
		}
		if info, err := d.Info(); err == nil {
			files = append(files, fileEntry{path: p, mod: info.ModTime()})
		}
		return nil
	})
	sort.Slice(files, func(i, j int) bool { return files[i].mod.After(files[j].mod) })
	if len(files) > 10 {
		files = files[:10]
	}

	seen := map[string]bool{}
	var found []string
	for _, f := range files {
		b, err := os.ReadFile(f.path)
		if err != nil {
			continue
		}
		for _, m := range claudeModelRe.FindAllSubmatch(b, -1) {
			id := string(m[1])
			if id == "" || seen[id] || strings.Contains(id, "synthetic") {
				continue
			}
			seen[id] = true
			found = append(found, id)
		}
	}
	sort.Strings(found)
	return found
}

func firstLine(s string) string {
	for _, line := range strings.Split(s, "\n") {
		t := strings.TrimSpace(line)
		if t != "" {
			return t
		}
	}
	return ""
}

func dirExists(p string) bool {
	if p == "" {
		return false
	}
	info, err := os.Stat(p)
	return err == nil && info.IsDir()
}

func fileExists(p string) bool {
	if p == "" {
		return false
	}
	info, err := os.Stat(p)
	return err == nil && !info.IsDir()
}

func prependUnique(items []string, value string) []string {
	out := []string{value}
	for _, it := range items {
		if it != value {
			out = append(out, it)
		}
	}
	return out
}

func readJSONStringField(path, field string) string {
	b, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	var m map[string]any
	if err := json.Unmarshal(b, &m); err != nil {
		return ""
	}
	if v, ok := m[field].(string); ok {
		return strings.TrimSpace(v)
	}
	return ""
}

func readTomlValue(path, key string) string {
	b, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	for _, line := range strings.Split(string(b), "\n") {
		t := strings.TrimSpace(line)
		if strings.HasPrefix(t, "#") || !strings.Contains(t, "=") {
			continue
		}
		parts := strings.SplitN(t, "=", 2)
		if strings.TrimSpace(parts[0]) == key {
			val := strings.TrimSpace(parts[1])
			val = strings.Trim(val, `"'`)
			return val
		}
	}
	return ""
}
