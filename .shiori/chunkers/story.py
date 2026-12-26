"""Stories in YAML: one chunk for every definition, and one for every node of a dialogue.

Reads lines, not YAML, because a chunker only has Python's standard library.
"""
import json, re, sys

FIELD = re.compile(r"""\b(?:summary|name|text|journal|because|where): *(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|(.+))""")

def words(text):
    """What a human would read, without IDs and conditions."""
    found = []
    for line in text.split("\n"):
        for m in FIELD.finditer(line):
            plain = m[3] or ""
            if "{" in line[: m.start()]:  # inside of { } a value without quotes ends at a comma
                plain = re.split(r", |,$| ?}", plain)[0]
            found.append((m[1] or m[2] or plain).replace('\\"', '"').strip())
    return " ".join(found)

for row in sys.stdin:
    file = json.loads(row)
    if re.search(r"^[^#\n]*\b(?:summary|text|journal): *[|>][+-]? *$", file["content"], re.M):
        print(json.dumps({"path": file["path"], "error": "summary, text and journal have to be on one line, not behind | or >"}))
        continue
    line = 1
    for part in re.split(r"(?<=\n)(?=---\n)", file["content"]):
        start, line = line, line + part.count("\n")
        id = re.search(r"^id: *(\S+)", part, re.M)
        if not id or id[1] == "settings" or id[1].startswith("playthrough."):
            continue
        summary = words("\n".join(re.findall(r"^summary: .*", part, re.M)))
        nodes = re.search(r"^nodes: *\n((?:(?: .*|#.*)?\n)*)", part + "\n", re.M)
        head = part[: nodes.start()] + part[nodes.end() :] if nodes else part
        chunks = [(id[1], words(head), head, id.start())]
        if nodes:
            for node in re.finditer(r"^( *)- .*\n(?:\1 +.*\n|\n)*", nodes[1], re.M):
                name = re.search(r"\bid: *([^\s,}]+)", node[0])[1]
                chunks.append((f"{id[1]}/{name}", f"{summary} {words(node[0])}", node[0], nodes.start(1) + node.start()))
        for anchor, embed, text, at in chunks:
            print(json.dumps({"path": file["path"], "anchor": anchor, "embed": embed, "payload": text.strip("-\n"), "line": start + part[:at].count("\n")}))
