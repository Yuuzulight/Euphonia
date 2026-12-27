import ast
import json
from pathlib import Path

import nbformat
import numpy as np


def test_notebook(tmp_path, monkeypatch):
    path = Path(__file__).with_name("euphonia_pitch_formant_validation.ipynb")
    notebook = nbformat.read(path, as_version=nbformat.NO_CONVERT)
    assert notebook.nbformat == 4
    nbformat.validate(notebook)
    cells = [c.source for c in notebook.cells if c.cell_type == "code"]
    for cell in cells:
        ast.parse(cell)
    root = path.resolve().parents[2]
    monkeypatch.chdir(tmp_path)
    ns = {}
    exec(cells[0], ns)
    assert ns["STREAM"] is False
    ns["LOCAL"] = root
    for cell in cells[1:]:
        exec(cell, ns)
    out = ns["out"]
    data = json.loads((out / "results.json").read_text())
    assert "pink 5 dB" in (out / "results.md").read_text()
    results = data["synthetic"]
    assert len(results) == 7
    clean = results["clean"]
    assert clean["tp"] + clean["fn"] == 51
    assert clean["voicing_f1"] > .8 and clean["formants"][2]["n"] > 0
    assert all(not r["pitch_hz"] for r in clean["frames"] if r["kind"] == "silence")
    x = np.sin(2*np.pi*200*np.arange(640)/16000)
    assert abs(ns["measure"](x)[0] - 200) < 1
    ns["ACCENTS"]["1"] = "fixture"
    groups = ns["stability"]([("1", "a", x), ("2", "b", x)])
    assert groups["accent fixture"]["frames"] == groups["speaker 2"]["frames"] == 1
