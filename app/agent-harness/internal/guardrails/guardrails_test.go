package guardrails

import (
	"strings"
	"testing"
)

func TestRedact(t *testing.T) {
	// Claves inventadas, armadas por partes para no parecer reales en el repo.
	for _, secret := range []string{
		"gsk_" + strings.Repeat("a1", 15), "sk-" + strings.Repeat("b2", 15), "AIza" + strings.Repeat("c3", 15),
		"postgres://user:clave@host/db",
	} {
		if got := Redact("antes " + secret + " después"); strings.Contains(got, secret) || !strings.Contains(got, "después") {
			t.Errorf("%q → %q", secret, got)
		}
	}
	if normal := "La tarea pk es la clave primaria"; Redact(normal) != normal {
		t.Error("ocultó texto normal")
	}
}

func TestRecorta(t *testing.T) {
	out := Limits{MaxToolResultChars: 10}.WrapToolResult(strings.Repeat("ñ", 50))
	if !strings.HasSuffix(out, "[recortado]") {
		t.Fatal(out)
	}
}
