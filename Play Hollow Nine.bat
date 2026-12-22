@echo off
rem Hollow Nine launcher: serves this folder on this PC only and opens the game in the default browser.
rem The models and sounds only load from a web address, not from a file opened by double-click.
rem Close this window when you finish playing: that stops the server.
cd /d "%~dp0"
where python >nul 2>nul || (echo Python was not found. Play online instead: https://igor-hoc-cruz.github.io/hollow-nine/ & pause & exit /b 1)
start "" "http://127.0.0.1:5737/"
echo Hollow Nine is running at http://127.0.0.1:5737/  (close this window to stop it)
rem A longer connection queue than Python's default of 5: the game asks for some fifty files at once.
python -c "import http.server as h, socketserver as s; s.TCPServer.request_queue_size = 128; h.test(HandlerClass=h.SimpleHTTPRequestHandler, ServerClass=h.ThreadingHTTPServer, port=5737, bind='127.0.0.1')" >nul 2>nul
