"""Make a standalone, offline review of the real UI with an in-memory example."""
import base64
from hashlib import sha256
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
OUT = ROOT / "packages" / "太太助手-交互预览.html"


def digest(source):
    return "'sha256-" + base64.b64encode(sha256(source.encode()).digest()).decode() + "'"


def embed(text):
    for name, mime in (("emblem.svg", "svg+xml"), ("lexington.png", "png")):
        path = "assets/" + name
        if path in text:
            data = base64.b64encode((WEB / path).read_bytes()).decode()
            text = text.replace(path, "data:image/" + mime + ";base64," + data)
    return text


def main():
    html = (WEB / "index.html").read_text("utf8")
    css = re.compile(r'<link rel="stylesheet" href="([\w-]+\.css)">')
    scripts = re.compile(r'<script defer src="([\w-]+\.js)"></script>')
    style = "\n".join((WEB / file).read_text("utf8") for file in css.findall(html))
    # Large PNG data URLs exceed Chromium's limit for CSS custom properties.
    style = embed(style) + """
#example-label{background:#e6f3ff;color:#174d7a;font-weight:600;font-size:13px;padding:8px 10px;text-align:center}
[data-action="import"],[data-action="export"],[data-action="copyCode"],[data-action="copyPlan"]{display:none}
"""
    js = ["""(function(){
'use strict';
const memory=new Map(), localStorage={
  getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v))
};
"""]
    files = scripts.findall(html)
    if files.count("ui.js") != 1 or files[-1:] != ["app.js"]:
        raise ValueError("Review the script order before rebuilding the example")
    for file in files:
        text = (WEB / file).read_text("utf8")
        if file == "ui.js":
            js.append(Path(__file__).with_name("example.js").read_text("utf8"))
            text = text.replace("window.chrome?.webview||null", "null")
            text = text.replace("window.LadyAndroid||null", "null")
        if any(token in text for token in ("window.LadyAndroid", "window.chrome", "window.localStorage", "indexedDB")):
            raise ValueError("Unexpected access to a device or database in " + file)
        js.append(text)
    js.append("UI.V.device.text='示例港区';UI.draw();\n})();")
    code = re.sub(r"</script", r"<\\/script", embed("\n;\n".join(js)), flags=re.I)
    policy = ("default-src 'none'; img-src data:; script-src " + digest(code)
              + "; style-src " + digest(style) + "; connect-src 'none'; "
              + "base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'")
    html = re.sub(r'(<meta http-equiv="Content-Security-Policy" content=")[^"]+', lambda m:m[1]+policy, html)
    html = embed(css.sub("", scripts.sub("", html)))
    html = html.replace("<title>太太", "<title>示例港区 · 太太")
    html = html.replace("</head>", "<style>" + style + "</style></head>")
    html = html.replace('<main id="main">', '<div id="example-label">示例港区 · 使用虚拟资料，刷新还原，不连接游戏</div><main id="main">')
    html = html.replace("</body>", "<script>"+code+"</script></body>")
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, "utf8", newline="\n")
    print(OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()
