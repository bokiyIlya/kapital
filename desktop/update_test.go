package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestReleaseOrdering(t *testing.T) {
	for _, c := range []struct {
		next, current string
		want          bool
	}{
		{"1.10.0", "1.9.9", true}, {"1.1.0", "1.1.0", false}, {"1.0.99", "1.1.0", false}, {"2.0.0", "1.10.10", true},
	} {
		got, err := newer(c.next, c.current)
		if got != c.want || err != nil {
			t.Fatal(c, got, err)
		}
	}
	for _, v := range []string{"2", "1.1.1beta", "../bad", "1.01.0", "-1.1.1"} {
		if _, err := versionParts(v); err == nil {
			t.Fatal(v)
		}
	}
}
func TestSignedUpdate(t *testing.T) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := x509.MarshalPKIXPublicKey(pub)
	if err != nil {
		t.Fatal(err)
	}
	public := pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: raw})
	good := []byte("next binary bytes")
	hash := sha256.Sum256(good)
	r := release{"kapital-windows-x64", "1.2.0", int64(len(good)), hex.EncodeToString(hash[:])}
	payload, _ := json.Marshal(r)
	signed := func(payload, signature []byte) []byte {
		b, _ := json.Marshal(map[string][]byte{"payload": payload, "signature": signature})
		return b
	}
	manifest := signed(payload, ed25519.Sign(priv, payload))
	ctx := context.Background()
	target := filepath.Join(t.TempDir(), "Kapital.exe")
	old := []byte("old binary")
	if err = os.WriteFile(target, old, 0700); err != nil {
		t.Fatal(err)
	}
	for _, tt := range []struct {
		name          string
		manifest, exe []byte
		wantOK        bool
	}{
		{"bad-signature", signed(payload, make([]byte, 64)), good, false}, {"wrong-checksum", manifest, bytes.Repeat([]byte("x"), len(good)), false}, {"short-download", manifest, good[:4], false}, {"oversized", manifest, append(bytes.Clone(good), 0), false}, {"valid", manifest, good, true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
				switch req.URL.Path {
				case "/windows-release.json":
					w.Write(tt.manifest)
				case "/Kapital.exe":
					w.Write(tt.exe)
				default:
					http.NotFound(w, req)
				}
			}))
			defer srv.Close()
			descriptor, available, err := checkRelease(ctx, srv.Client(), srv.URL, "1.1.0", public)
			if err == nil && available {
				err = applyRelease(ctx, srv.Client(), srv.URL, target, descriptor)
			}
			if tt.wantOK != (err == nil) {
				t.Fatal(err)
			}
			data, err := os.ReadFile(target)
			if err != nil {
				t.Fatal(err)
			}
			want := old
			if tt.wantOK {
				want = good
				backup, err := os.ReadFile(backupName(target))
				if !bytes.Equal(backup, old) || err != nil {
					t.Fatal("backup")
				}
			}
			if !bytes.Equal(data, want) {
				t.Fatal("unexpected installed bytes")
			}
		})
	}
}
func TestCurrentVersionAndUnavailableServer(t *testing.T) {
	pub, priv, _ := ed25519.GenerateKey(rand.Reader)
	der, _ := x509.MarshalPKIXPublicKey(pub)
	key := pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: der})
	r := release{"kapital-windows-x64", installedVersion(), 1, hex.EncodeToString(make([]byte, 32))}
	data, _ := json.Marshal(r)
	msg, _ := json.Marshal(map[string][]byte{"payload": data, "signature": ed25519.Sign(priv, data)})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path != "/windows-release.json" {
			t.Error("unexpected download")
		}
		w.Write(msg)
	}))
	_, available, err := checkRelease(context.Background(), srv.Client(), srv.URL, installedVersion(), key)
	srv.Close()
	if available || err != nil {
		t.Fatal(err)
	}
	if _, _, err := checkRelease(context.Background(), srv.Client(), srv.URL, installedVersion(), key); err == nil {
		t.Fatal("missing network error")
	}
}
func TestReleaseRedirects(t *testing.T) {
	client := updateClient()
	for _, tt := range []struct {
		url     string
		allowed bool
	}{
		{"https://github.com/bokiyIlya/kapital/releases/download/v1.2.0/Kapital.exe", true},
		{"https://release-assets.githubusercontent.com/asset", true},
		{"http://github.com/asset", false}, {"https://invalid.example/asset", false}, {"https://gitHub.com.invalid.example/x", false},
	} {
		req, _ := http.NewRequest("GET", tt.url, nil)
		if (client.CheckRedirect(req, nil) == nil) != tt.allowed {
			t.Fatal(tt.url)
		}
	}
}
