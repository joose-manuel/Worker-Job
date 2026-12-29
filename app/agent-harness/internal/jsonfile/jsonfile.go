// Package jsonfile guarda datos en archivos JSON. Es el almacenamiento de esta
// etapa; memoria y RAG lo usan detrás de una interfaz para poder pasar luego a
// Postgres sin tocar el resto.
package jsonfile

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
)

// Name convierte un identificador externo en un nombre de archivo seguro. Al
// usar un hash no hay forma de escapar de la carpeta con "../", ni chocan "A" y
// "a" en Windows.
func Name(id string) string {
	sum := sha256.Sum256([]byte(id))
	return hex.EncodeToString(sum[:16])
}

// Read carga el archivo en out. Si no existe devuelve false sin error.
func Read(path string, out any) (bool, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, json.Unmarshal(data, out)
}

// Write escribe a un temporal y renombra, para no dejar un archivo a medias si
// el proceso se corta.
func Write(path string, v any) error {
	data, err := json.Marshal(v)
	if err != nil {
		return err
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(dir, ".tmp-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}
