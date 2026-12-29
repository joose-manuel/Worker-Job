// Package config lee la configuración del entorno. Para desarrollo también
// carga un archivo .env; las variables que ya existan tienen prioridad.
package config

import (
	"bufio"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strconv"
	"strings"
	"time"
)

const minAPIKeyLength = 32

type Model struct {
	BaseURL, APIKey, Name string
}

type Config struct {
	Host, Port string
	// APIKey es la clave que comparten NestJS y el harness.
	APIKey  string
	DataDir string

	LLM   Model
	Embed Model

	// Mode: "context" busca antes de preguntar; "tools" deja elegir al modelo.
	Mode          string
	MaxSteps      int
	Timeout       time.Duration
	HistoryTokens int
	RAGTopK       int
	RAGMinScore   float64
}

// baseURLs son los proveedores conocidos; todos hablan el formato de OpenAI.
var baseURLs = map[string]string{
	"ollama": "http://127.0.0.1:11434/v1",
	"groq":   "https://api.groq.com/openai/v1",
	"gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
	"openai": "https://api.openai.com/v1",
}

func Load() (Config, error) {
	if err := loadDotEnv(".env"); err != nil {
		return Config{}, err
	}
	r := &reader{}
	cfg := Config{
		Host:          r.text("HARNESS_HOST", "127.0.0.1"),
		Port:          r.text("HARNESS_PORT", "8080"),
		APIKey:        r.text("HARNESS_API_KEY", ""),
		DataDir:       r.text("HARNESS_DATA_DIR", "data"),
		LLM:           r.model("LLM", "ollama", "qwen2.5-coder:1.5b"),
		Embed:         r.model("EMBED", "ollama", "all-minilm"),
		MaxSteps:      r.integer("AGENT_MAX_STEPS", 5, 1, 50),
		Timeout:       time.Duration(r.integer("AGENT_TIMEOUT_SECONDS", 120, 5, 1800)) * time.Second,
		HistoryTokens: r.integer("AGENT_HISTORY_TOKENS", 2000, 200, 200000),
		RAGTopK:       r.integer("RAG_TOP_K", 4, 1, 20),
		RAGMinScore:   r.decimal("RAG_MIN_SCORE", 0.25),
	}
	cfg.Mode = r.text("AGENT_MODE", "context")
	if cfg.Mode != "context" && cfg.Mode != "tools" {
		r.errs = append(r.errs, errors.New("AGENT_MODE debe ser context o tools"))
	}
	return cfg, errors.Join(r.errs...)
}

// ValidateServer exige la clave. Sin ella cualquiera que llegue al puerto
// podría hacerse pasar por cualquier usuario, así que no se arranca.
func (c Config) ValidateServer() error {
	if len(c.APIKey) < minAPIKeyLength {
		return fmt.Errorf("HARNESS_API_KEY falta o tiene menos de %d caracteres; copia .env.example a .env y genera una", minAPIKeyLength)
	}
	return nil
}

type reader struct{ errs []error }

func (r *reader) text(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func (r *reader) integer(key string, fallback, low, high int) int {
	raw := r.text(key, "")
	if raw == "" {
		return fallback
	}
	v, err := strconv.Atoi(raw)
	if err != nil || v < low || v > high {
		r.errs = append(r.errs, fmt.Errorf("%s debe ser un número entre %d y %d", key, low, high))
		return fallback
	}
	return v
}

func (r *reader) decimal(key string, fallback float64) float64 {
	raw := r.text(key, "")
	if raw == "" {
		return fallback
	}
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil || !(v >= 0 && v <= 1) {
		r.errs = append(r.errs, fmt.Errorf("%s debe ser un número entre 0 y 1", key))
		return fallback
	}
	return v
}

func (r *reader) model(prefix, provider, name string) Model {
	provider = r.text(prefix+"_PROVIDER", provider)
	base := r.text(prefix+"_BASE_URL", baseURLs[provider])
	if base == "" {
		r.errs = append(r.errs, fmt.Errorf("%s_PROVIDER=%q no se conoce; usa ollama, groq, gemini u openai, o define %s_BASE_URL", prefix, provider, prefix))
	}
	m := Model{BaseURL: base, APIKey: r.text(prefix+"_API_KEY", ""), Name: r.text(prefix+"_MODEL", "")}
	if m.Name == "" {
		if provider != "ollama" {
			r.errs = append(r.errs, fmt.Errorf("%s_MODEL es obligatorio con el proveedor %q", prefix, provider))
		}
		m.Name = name
	}
	if _, known := baseURLs[provider]; known && provider != "ollama" && m.APIKey == "" {
		r.errs = append(r.errs, fmt.Errorf("%s_API_KEY es obligatorio con el proveedor %q", prefix, provider))
	}
	return m
}

func loadDotEnv(path string) error {
	f, err := os.Open(path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(strings.TrimPrefix(sc.Text(), "\ufeff"))
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key, value = strings.TrimSpace(key), strings.TrimSpace(value)
		if len(value) >= 2 && (value[0] == '"' || value[0] == '\'') && value[len(value)-1] == value[0] {
			value = value[1 : len(value)-1]
		}
		if _, exists := os.LookupEnv(key); !exists {
			if err := os.Setenv(key, value); err != nil {
				return err
			}
		}
	}
	return sc.Err()
}
