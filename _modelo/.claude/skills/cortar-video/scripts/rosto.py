"""
Acha o rosto nos quadros de cada corte do /cortar-video, pra o recorte em pe seguir a pessoa. Pra cada trecho
INI:FIM, amostra --amostras quadros espalhados no trecho, roda o YuNet do motor (o mesmo modelo do
editar-video, MIT) e guarda o centro do maior rosto de cada quadro, ou null quando nao ha rosto. Quem decide o
recorte e o enquadrar.mjs da skill, pela mediana; este script so mede. Tudo local, sem rede e sem custo.

O quadro sai como a tela mostra (o ffmpeg ja gira o video do celular) e reduzido a 640 de largura.
O centro do rosto segue o caixa_rosto do motor (editar-video/motor/scripts/emendas.py).

Uso: rosto.py VIDEO SAIDA.json INI:FIM [INI:FIM ...] --modelo YUNET.onnx [--amostras 12]
Saida JSON: {"largura": L, "altura": A, "cortes": [{"trecho": "INI:FIM", "centros": [[cx, cy, larg] | null, ...]}]}
com cx, cy e larg de 0 a 1 (fracao da largura e da altura do quadro). Codigo 2: video ou modelo que falta.
"""
import argparse, json, os, subprocess, sys
import cv2
import numpy as np

LARG = 640
PRAZO_QUADRO = 120  # segundos por quadro: buscar no meio de um video de horas pode demorar


def sondar(video):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height:stream_side_data=rotation", "-of", "json", video],
                       capture_output=True, text=True, timeout=60).stdout
    s = (json.loads(o or "{}").get("streams") or [None])[0]
    if not s: sys.exit(f"nao achei video em {video}")
    w, h = int(s["width"]), int(s["height"])
    rot = next((int(d["rotation"]) for d in s.get("side_data_list", []) if "rotation" in d), 0)
    if abs(rot) % 180 == 90: w, h = h, w   # como a tela mostra (montar-blocos.py, sondar)
    return w, h


def tamanho_de_trabalho(w, h):
    lw = min(LARG, w) // 2 * 2
    return lw, max(2, round(lw * h / w / 2) * 2)


def quadro(video, t, lw, lh):
    r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-ss", f"{t:.3f}", "-i", video, "-frames:v", "1",
                        "-vf", f"scale={lw}:{lh}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                       capture_output=True, timeout=PRAZO_QUADRO)
    if r.returncode != 0 or len(r.stdout) < lw * lh * 3: return None
    return np.frombuffer(r.stdout[:lw * lh * 3], np.uint8).reshape(lh, lw, 3).copy()


def centro(rostos, lw, lh):
    """[cx, cy, largura] do maior rosto, em fracao do quadro, ou None (caixa_rosto do emendas.py)."""
    if rostos is None or len(rostos) == 0: return None
    r = max(rostos, key=lambda x: x[2] * x[3])
    if r[2] < 1: return None
    return [round(float(r[0] + r[2] / 2) / lw, 4), round(float(r[1] + r[3] / 2) / lh, 4), round(float(r[2]) / lw, 4)]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("video"); p.add_argument("saida"); p.add_argument("trechos", nargs="+")
    p.add_argument("--modelo", required=True)
    p.add_argument("--amostras", type=int, default=12)
    a = p.parse_args()
    if not os.path.isfile(a.video):
        print(f"nao achei o video {a.video}"); return 2
    if not os.path.isfile(a.modelo):
        print(f"nao achei o modelo de rosto {a.modelo}: rode /configurar-video"); return 2
    w, h = sondar(a.video)
    lw, lh = tamanho_de_trabalho(w, h)
    yunet = cv2.FaceDetectorYN.create(a.modelo, "", (lw, lh), 0.6)
    cortes = []
    for t in a.trechos:
        ini, fim = (float(x) for x in t.split(":"))
        n = max(1, a.amostras)
        centros = []
        for k in range(n):
            img = quadro(a.video, ini + (k + 0.5) * (fim - ini) / n, lw, lh)
            centros.append(None if img is None else centro(yunet.detect(img)[1], lw, lh))
        cortes.append({"trecho": t, "centros": centros})
    os.makedirs(os.path.dirname(os.path.abspath(a.saida)), exist_ok=True)
    with open(a.saida, "w", encoding="utf-8") as f:
        json.dump({"largura": w, "altura": h, "cortes": cortes}, f)
    achados = sum(1 for c in cortes for x in c["centros"] if x)
    print(f"rosto: {len(cortes)} trechos, rosto em {achados} de {sum(len(c['centros']) for c in cortes)} quadros")
    return 0


if __name__ == "__main__":
    sys.exit(main())
