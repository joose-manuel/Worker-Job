package agent

import (
	_ "embed"

	"worker-job/agent-harness/internal/tools"
)

//go:embed prompts/tutor.md
var tutorPrompt string

//go:embed prompts/tutor_context.md
var tutorContextPrompt string

// Profile es una personalidad del mismo motor: instrucciones y herramientas.
// El Agente Supremo del orquestador será otro perfil, no otro harness.
type Profile struct {
	Name   string
	Prompt string
	// ContextPrompt son las instrucciones del modo context.
	ContextPrompt string
	Tools         *tools.Registry
}

func NewTutorProfile(registry *tools.Registry) Profile {
	return Profile{Name: "tutor", Prompt: tutorPrompt, ContextPrompt: tutorContextPrompt, Tools: registry}
}
