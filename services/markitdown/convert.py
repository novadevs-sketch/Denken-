#!/usr/bin/env python3
"""
Denken+ — Ponte oficial para Microsoft MarkItDown (github.com/microsoft/markitdown)
Converte documentos PDF, DOCX, PPTX, XLSX e HTML em Markdown estruturado.

Uso via CLI:
  python3 convert.py caminho/do/arquivo.pdf

Uso como microserviço HTTP (opcional, via MARKITDOWN_SERVICE_URL):
  uvicorn convert:app --host 0.0.0.0 --port 8081
"""

import sys
import json
import tempfile
import os

try:
    from markitdown import MarkItDown
except ImportError as exc:
    sys.stderr.write(
        "Pacote 'markitdown' não instalado. Execute: pip install -r requirements.txt\n"
    )
    sys.exit(2)


def convert_file(file_path: str) -> dict:
    md = MarkItDown()
    result = md.convert(file_path)
    return {
        "markdown": result.text_content or "",
        "title": getattr(result, "title", None) or os.path.basename(file_path),
        "engine": "microsoft-markitdown",
    }


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.stderr.write("Uso: python3 convert.py <arquivo>\n")
        sys.exit(1)
    output = convert_file(sys.argv[1])
    print(json.dumps(output, ensure_ascii=False))
