//go:build !windows && !darwin

package island

import (
	"context"
	"log"

	"worker-job/bridge/internal/state"
)

type Callbacks struct {
	OnScan        func()
	OnTest        func(providerID string)
	OnOpenPanel   func()
	OnRequestQuit func()
}

// Run en Linux mantiene el puente activo y expone la isla en el navegador local.
func Run(ctx context.Context, _ *state.Store, panelURL string, _ Callbacks) error {
	log.Printf("Isla web disponible en %s/island (panel completo en %s)", panelURL, panelURL)
	<-ctx.Done()
	return nil
}
