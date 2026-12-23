package config

import (
	"os"
	"strconv"
)

type Config struct {
	Port     string
	MaxSteps int
	BackURL  string
}

func Load() Config {
	port := os.Getenv("HARNESS_PORT")
	if port == "" {
		port = "8080"
	}

	maxSteps := 5
	if raw := os.Getenv("AGENT_MAX_STEPS"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			maxSteps = parsed
		}
	}

	backURL := os.Getenv("BACK_API_URL")
	if backURL == "" {
		backURL = "http://localhost:3000/api"
	}

	return Config{
		Port:     port,
		MaxSteps: maxSteps,
		BackURL:  backURL,
	}
}
