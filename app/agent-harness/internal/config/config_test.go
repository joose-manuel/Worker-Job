package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestConfig(t *testing.T) {
	// Carpeta vacía: que un .env real no cambie el resultado.
	old, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Chdir(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chdir(old) })
	for _, key := range []string{"HARNESS_API_KEY", "AGENT_MAX_STEPS", "LLM_PROVIDER", "LLM_MODEL", "LLM_API_KEY", "LLM_BASE_URL"} {
		t.Setenv(key, "")
	}
	if cfg, err := Load(); err != nil || cfg.LLM.BaseURL == "" || cfg.ValidateServer() == nil {
		t.Fatalf("sin clave no debe servir: %+v %v", cfg, err)
	}
	t.Setenv("HARNESS_API_KEY", strings.Repeat("k", 40))
	if cfg, _ := Load(); cfg.ValidateServer() != nil {
		t.Fatal("la clave es válida")
	}
	t.Setenv("AGENT_MAX_STEPS", "muchos")
	t.Setenv("LLM_PROVIDER", "groq")
	_, err = Load()
	for _, want := range []string{"AGENT_MAX_STEPS", "LLM_MODEL", "LLM_API_KEY"} {
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("falta avisar de %s: %v", want, err)
		}
	}
}

func TestDotEnvNoPisaElEntorno(t *testing.T) {
	path := filepath.Join(t.TempDir(), ".env")
	if err := os.WriteFile(path, []byte("# nota\r\nHT_A=archivo\r\nHT_B=\"con # y = dentro\"\r\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("HT_A", "entorno")
	t.Cleanup(func() { os.Unsetenv("HT_B") })
	if err := loadDotEnv(path); err != nil {
		t.Fatal(err)
	}
	if os.Getenv("HT_A") != "entorno" || os.Getenv("HT_B") != "con # y = dentro" {
		t.Fatalf("%q %q", os.Getenv("HT_A"), os.Getenv("HT_B"))
	}
}
