// Comando evals: mide la búsqueda y, con -agent, también las respuestas.
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"os"

	"worker-job/agent-harness/internal/app"
	"worker-job/agent-harness/internal/config"
	"worker-job/agent-harness/internal/evals"
)

func main() {
	withAgent := flag.Bool("agent", false, "evalúa también las respuestas del agente (más lento)")
	limit := flag.Int("n", 0, "cuántas preguntas hacer; 0 son todas")
	flag.Parse()
	if err := run(*withAgent, *limit); err != nil {
		log.Fatal(err)
	}
}

func run(withAgent bool, limit int) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	// Datos aparte, para no mezclar las pruebas con los documentos reales.
	dir, err := os.MkdirTemp("", "harness-evals-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(dir)
	cfg.DataDir = dir

	ctx := context.Background()
	a := app.New(cfg)
	if err := evals.Prepare(ctx, a); err != nil {
		return err
	}
	cases, err := evals.Cases()
	if err != nil {
		return err
	}

	if limit > 0 && limit < len(cases) {
		cases = cases[:limit]
	}

	retrieved, answered := 0, 0
	for _, c := range cases {
		r := evals.Run(ctx, a, c, cfg.RAGTopK, withAgent)
		if r.Err != nil {
			fmt.Printf("ERROR   %s: %v\n", c.Question, r.Err)
			continue
		}
		if r.Retrieved {
			retrieved++
		}
		if r.Answered {
			answered++
		}
		fmt.Printf("busca:%-3s", mark(r.Retrieved))
		if withAgent {
			fmt.Printf(" responde:%-3s herramienta:%-3s", mark(r.Answered), mark(r.UsedTool))
		}
		fmt.Printf(" %5.1fs  %s\n", r.Took.Seconds(), c.Question)
		if withAgent && !r.Answered {
			fmt.Printf("        → %.200s\n", r.Reply)
		}
	}
	fmt.Printf("\nBúsqueda: %d/%d\n", retrieved, len(cases))
	if withAgent {
		fmt.Printf("Respuestas (%s, modo %s): %d/%d\n", cfg.LLM.Name, cfg.Mode, answered, len(cases))
	}
	return nil
}

func mark(ok bool) string {
	if ok {
		return "sí"
	}
	return "no"
}
