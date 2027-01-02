from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
import webbrowser
handler=partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parent))
with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
    url=f"http://127.0.0.1:{server.server_port}/"
    print(url)
    webbrowser.open(url)
    server.serve_forever()
