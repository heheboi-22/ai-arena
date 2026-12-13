// arena-server: single-binary runtime for AI Arena.
//
// Replaces the old Caddy + supervisord + 52 busybox httpd setup. Serves the
// aggregator console at / and every model SPA under /<model-id>/ from static
// files baked into the image:
//
//	/srv/aggregator/     console (docker-compose may mount aggregator/dist here)
//	/srv/models/<id>/    one built model per directory
//
// The model list is whatever directories exist under MODELS_DIR at startup,
// so adding a model is just a new build stage + COPY line in the Dockerfile
// (plus its aggregator/models.json entry for the dashboard).
//
// Route behavior mirrors the old docker/Caddyfile:
//   - GET /<id>            -> 302 redirect to /<id>/
//   - GET /<id>/<path>     -> static file from /srv/models/<id>/<path>, no
//     SPA fallback (missing file is a plain 404)
//   - GET /models.json     -> /srv/aggregator/models.json
//   - GET /aggregator/<p>  -> static file from /srv/aggregator/<p>
//   - anything else        -> aggregator static, falling back to index.html
//     (SPA try_files behavior)
package main

import (
	"log"
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

type server struct {
	aggregatorDir string
	modelsDir     string
	models        map[string]bool
}

func main() {
	// Go's builtin MIME table misses a few types Vite emits.
	_ = mime.AddExtensionType(".js", "text/javascript; charset=utf-8")
	_ = mime.AddExtensionType(".mjs", "text/javascript; charset=utf-8")
	_ = mime.AddExtensionType(".wasm", "application/wasm")
	_ = mime.AddExtensionType(".json", "application/json")
	_ = mime.AddExtensionType(".svg", "image/svg+xml")
	_ = mime.AddExtensionType(".woff2", "font/woff2")
	_ = mime.AddExtensionType(".avif", "image/avif")
	_ = mime.AddExtensionType(".webp", "image/webp")

	s := &server{
		aggregatorDir: envOr("AGGREGATOR_DIR", "/srv/aggregator"),
		modelsDir:     envOr("MODELS_DIR", "/srv/models"),
		models:        map[string]bool{},
	}

	entries, err := os.ReadDir(s.modelsDir)
	if err != nil {
		log.Fatalf("read models dir %s: %v", s.modelsDir, err)
	}
	for _, e := range entries {
		if e.IsDir() {
			s.models[e.Name()] = true
		}
	}
	ids := make([]string, 0, len(s.models))
	for id := range s.models {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	log.Printf("arena-server: %d models: %s", len(ids), strings.Join(ids, ", "))

	port := envOr("PORT", "8080")
	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           s,
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("arena-server: listening on :%s (aggregator=%s models=%s)", port, s.aggregatorDir, s.modelsDir)
	log.Fatal(srv.ListenAndServe())
}

func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Clean the path but keep a trailing slash: it decides redirect vs serve.
	p := path.Clean("/" + r.URL.Path)
	if strings.HasSuffix(r.URL.Path, "/") && p != "/" {
		p += "/"
	}

	if p == "/healthz" {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write([]byte("ok\n"))
		return
	}

	// First path segment decides: model route or aggregator.
	trimmed := strings.TrimPrefix(p, "/")
	seg, rest := trimmed, ""
	if i := strings.IndexByte(trimmed, '/'); i >= 0 {
		seg, rest = trimmed[:i], trimmed[i+1:]
	}

	if s.models[seg] {
		if rest == "" && !strings.HasSuffix(p, "/") {
			// /<id> -> /<id>/ (Caddy redir default: 302, query preserved)
			target := "/" + seg + "/"
			if r.URL.RawQuery != "" {
				target += "?" + r.URL.RawQuery
			}
			http.Redirect(w, r, target, http.StatusFound)
			return
		}
		s.serveStatic(w, r, filepath.Join(s.modelsDir, seg), rest, false)
		return
	}

	if p == "/models.json" {
		s.serveFile(w, r, filepath.Join(s.aggregatorDir, "models.json"))
		return
	}
	if seg == "aggregator" {
		s.serveStatic(w, r, s.aggregatorDir, rest, false)
		return
	}

	// Aggregator SPA: static file if it exists, else index.html.
	s.serveStatic(w, r, s.aggregatorDir, trimmed, true)
}

// serveStatic serves rel (slash-separated, may be "") from dir. Directories
// resolve to their index.html. With spaFallback, a missing file falls back
// to dir/index.html instead of 404.
func (s *server) serveStatic(w http.ResponseWriter, r *http.Request, dir, rel string, spaFallback bool) {
	rel = path.Clean("/" + rel)
	full := filepath.Join(dir, filepath.FromSlash(rel))

	// Refuse anything escaping dir (path.Clean already collapses .., this is
	// belt and braces against symlinks baked into a dist folder).
	if full != dir && !strings.HasPrefix(full, dir+string(os.PathSeparator)) {
		http.NotFound(w, r)
		return
	}

	info, err := os.Stat(full)
	if err == nil && info.IsDir() {
		full = filepath.Join(full, "index.html")
		info, err = os.Stat(full)
	}
	if err != nil || info.IsDir() {
		if spaFallback {
			s.serveFile(w, r, filepath.Join(dir, "index.html"))
			return
		}
		http.NotFound(w, r)
		return
	}
	s.serveFile(w, r, full)
}

func (s *server) serveFile(w http.ResponseWriter, r *http.Request, full string) {
	f, err := os.Open(full)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}
	if ct := mime.TypeByExtension(filepath.Ext(full)); ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	http.ServeContent(w, r, info.Name(), info.ModTime(), f)
}
