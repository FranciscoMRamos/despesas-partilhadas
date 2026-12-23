"""Serve a versão Web exportada em /despesas-partilhadas, com index.html para qualquer rota (como o GitHub Pages)."""
import http.server, os, sys

ROOT, BASE = sys.argv[1], '/despesas-partilhadas'

class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        rel = path.split('?')[0].split('#')[0].removeprefix(BASE).lstrip('/')
        f = os.path.join(ROOT, rel)
        return f if os.path.isfile(f) else os.path.join(ROOT, 'index.html')
    def log_message(self, *a):
        pass

http.server.ThreadingHTTPServer(('127.0.0.1', 8766), H).serve_forever()
