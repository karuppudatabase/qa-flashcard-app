import struct
import zlib
from flask import Flask, Response, send_from_directory

app = Flask(__name__)

def generate_png(size):
    pad = size // 4
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            if pad <= x < size - pad and pad <= y < size - pad:
                raw.extend((255, 255, 255))  # White inner icon
            else:
                raw.extend((37, 99, 235))     # Blue (#2563eb) background

    def chunk(tag, data):
        return (
            struct.pack("!I", len(data))
            + tag
            + data
            + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack("!IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )

@app.route("/")
def home():
    return send_from_directory(".", "index.html")

@app.route("/style.css")
def style():
    return send_from_directory(".", "style.css", mimetype="text/css")

@app.route("/app.js")
def script():
    return send_from_directory(".", "app.js", mimetype="application/javascript")

@app.route("/manifest.json")
def manifest():
    return send_from_directory(".", "manifest.json", mimetype="application/manifest+json")

@app.route("/sw.js")
def sw():
    return send_from_directory(".", "sw.js", mimetype="application/javascript")

@app.route("/icon-512.png")
def icon_512():
    return Response(generate_png(512), mimetype="image/png")

@app.route("/icon-192.png")
def icon_192():
    return Response(generate_png(192), mimetype="image/png")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=10000)
