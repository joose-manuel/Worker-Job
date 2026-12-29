package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"log"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"worker-job/bridge/internal/detector"
	"worker-job/bridge/internal/island"
	"worker-job/bridge/internal/runner"
	"worker-job/bridge/internal/server"
	"worker-job/bridge/internal/state"
)

func main() {
	port := flag.Int("port", 4317, "Puerto local del servidor WebSocket/HTTP")
	noIsland := flag.Bool("no-island", false, "Ejecutar sin ventana flotante (solo servidor WS)")
	flag.Parse()

	setupLogging()

	cwd, _ := os.Getwd()
	store := state.NewStore(*port, []string{cwd})
	run := runner.New(store)

	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	scanNow := func() {
		store.SetScanning(true)
		sctx, scancel := context.WithTimeout(ctx, 25*time.Second)
		defer scancel()
		providers := detector.Scan(sctx)
		store.SetProviders(providers)
		ready := 0
		for _, p := range providers {
			if p.Ready {
				ready++
			}
		}
		log.Printf("Escaneo listo: %d/%d proveedores listos", ready, len(providers))
	}

	srv := server.New(store, run, scanNow)
	defer srv.Close()

	addr := fmt.Sprintf("127.0.0.1:%d", *port)
	panelURL := fmt.Sprintf("http://%s", addr)

	// Lanzamos el escaneo inicial de CLIs en segundo plano para que la isla aparezca al instante.
	go scanNow()

	errCh := make(chan error, 1)
	go func() {
		log.Printf("NEXO Puente v%s escuchando en ws://%s/ws (panel %s)", state.Version, addr, panelURL)
		errCh <- server.ListenAndServe(ctx, addr, srv.Handler())
	}()

	if *noIsland {
		select {
		case err := <-errCh:
			if err != nil {
				log.Fatalf("error servidor: %v", err)
			}
		case <-ctx.Done():
		}
		return
	}

	err := island.Run(ctx, store, panelURL, island.Callbacks{
		OnScan: scanNow,
		OnTest: func(providerID string) {
			if _, err := run.StartTest(providerID, "", "", cwd); err != nil {
				log.Printf("test %s: %v", providerID, err)
			}
		},
		OnRequestQuit: cancel,
	})
	if err != nil {
		log.Printf("isla cerrada con error: %v", err)
	}
	cancel()
}

func setupLogging() {
	logPath := filepath.Join(os.TempDir(), "nexo-puente.log")
	f, err := os.OpenFile(logPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err == nil {
		log.SetOutput(io.MultiWriter(os.Stderr, f))
	}
	log.SetFlags(log.Ltime)
}
