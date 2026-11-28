package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"crypto/x509"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/minio/selfupdate"
)

const releaseSource = "https://github.com/bokiyIlya/kapital/releases/latest/download"
const taggedReleases = "https://github.com/bokiyIlya/kapital/releases/download/v"
const maxWindowsBytes = 128 << 20

//go:embed release-public.pem
var releaseKey []byte

//go:embed version.json
var versionFile []byte

type release struct {
	Product string `json:"product"`
	Version string `json:"version"`
	Size    int64  `json:"size"`
	SHA256  string `json:"sha256"`
}

func installedVersion() string {
	var v struct{ Version string }
	if err := json.Unmarshal(versionFile, &v); err != nil {
		panic(err)
	}
	return v.Version
}
func versionParts(s string) ([3]uint64, error) {
	var parts [3]uint64
	fields := strings.Split(s, ".")
	if len(fields) == 3 {
		for i, f := range fields {
			n, err := strconv.ParseUint(f, 10, 32)
			if err != nil || strconv.FormatUint(n, 10) != f {
				break
			}
			parts[i] = n
			if i == 2 {
				return parts, nil
			}
		}
	}
	return parts, fmt.Errorf("неверный номер версии")
}
func newer(candidate, installed string) (bool, error) {
	c, err := versionParts(candidate)
	if err != nil {
		return false, err
	}
	v, err := versionParts(installed)
	if err != nil {
		return false, err
	}
	for i := range c {
		if c[i] != v[i] {
			return c[i] > v[i], nil
		}
	}
	return false, nil
}
func fetch(ctx context.Context, client *http.Client, url string, max int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Cache-Control", "no-cache")
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("проверьте подключение к интернету: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("сервер обновлений вернул HTTP %d", resp.StatusCode)
	}
	if resp.ContentLength > max {
		return nil, fmt.Errorf("превышен допустимый размер загрузки")
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, max+1))
	if int64(len(b)) > max {
		return nil, fmt.Errorf("превышен допустимый размер загрузки")
	}
	return b, err
}
func verifyManifest(b, publicPEM []byte) (release, error) {
	var envelope struct{ Payload, Signature []byte }
	var r release
	block, _ := pem.Decode(publicPEM)
	if block == nil {
		return r, fmt.Errorf("ошибка ключа обновлений")
	}
	k, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		return r, err
	}
	pub, ok := k.(ed25519.PublicKey)
	if json.Unmarshal(b, &envelope) != nil || !ok || !ed25519.Verify(pub, envelope.Payload, envelope.Signature) {
		return r, fmt.Errorf("не удалось подтвердить подпись выпуска")
	}
	if json.Unmarshal(envelope.Payload, &r) != nil || r.Product != "kapital-windows-x64" || r.Size <= 0 || r.Size > maxWindowsBytes {
		return r, fmt.Errorf("неверные сведения о выпуске")
	}
	hash, err := hex.DecodeString(r.SHA256)
	if err != nil || len(hash) != sha256.Size {
		return r, fmt.Errorf("неверная контрольная сумма выпуска")
	}
	_, err = versionParts(r.Version)
	return r, err
}
func checkRelease(ctx context.Context, client *http.Client, source, current string, key []byte) (release, bool, error) {
	checkCtx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	data, err := fetch(checkCtx, client, source+"/windows-release.json", 16<<10)
	if err != nil {
		return release{}, false, err
	}
	r, err := verifyManifest(data, key)
	if err != nil {
		return r, false, err
	}
	yes, err := newer(r.Version, current)
	return r, yes, err
}
func applyRelease(ctx context.Context, client *http.Client, source, target string, r release) error {
	if source == releaseSource {
		source = taggedReleases + r.Version
	}
	data, err := fetch(ctx, client, source+"/Kapital.exe", r.Size)
	if err != nil {
		return err
	}
	digest := sha256.Sum256(data)
	if int64(len(data)) != r.Size || hex.EncodeToString(digest[:]) != r.SHA256 {
		return fmt.Errorf("загруженный файл не совпал с подписанным выпуском")
	}
	opts := selfupdate.Options{TargetPath: target, Checksum: digest[:], OldSavePath: backupName(target)}
	if err = selfupdate.Apply(bytes.NewReader(data), opts); err != nil {
		if rollback := selfupdate.RollbackError(err); rollback != nil {
			return fmt.Errorf("не удалось вернуть предыдущий EXE (%s): %w", opts.OldSavePath, rollback)
		}
		return fmt.Errorf("не удалось заменить приложение. Проверьте право записи в папку %s: %w", filepath.Dir(target), err)
	}
	return nil
}
func backupName(target string) string {
	return filepath.Join(filepath.Dir(target), "."+filepath.Base(target)+".kapital-previous")
}
func updateClient() *http.Client {
	return &http.Client{Timeout: 2 * time.Minute, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) > 5 || req.URL.Scheme != "https" || req.URL.User != nil || req.URL.Port() != "" {
			return http.ErrUseLastResponse
		}
		switch req.URL.Hostname() {
		case "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com":
			return nil
		}
		return http.ErrUseLastResponse
	}}
}
func restoreAfterLaunchError(target string, cause error) error {
	if err := os.Rename(backupName(target), target); err != nil {
		return fmt.Errorf("ошибка запуска: %v. Предыдущий EXE находится в %s: %w", cause, backupName(target), err)
	}
	return fmt.Errorf("предыдущая версия восстановлена после ошибки запуска: %w", cause)
}
