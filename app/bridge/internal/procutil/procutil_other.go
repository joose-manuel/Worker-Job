//go:build !windows

package procutil

import "os/exec"

// HideWindow es un no-op fuera de Windows.
func HideWindow(_ *exec.Cmd) {}
