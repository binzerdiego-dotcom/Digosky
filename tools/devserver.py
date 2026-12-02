"""Lokaler Testserver für DigoSky: wie `python -m http.server`, aber ohne Browser-Cache,
damit geänderte JavaScript-Module sofort geladen werden.  Start: python tools/devserver.py [port]"""
import http.server
import os
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8347
    print(f'DigoSky läuft auf http://localhost:{port}/')
    http.server.ThreadingHTTPServer(('', port), NoCache).serve_forever()
