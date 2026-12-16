"""Transcreve em lote os audios de dentro de um zip (ou de uma pasta), no computador e de graca.

Feito pra conversa exportada com audio, sem saber de onde ela veio. O zip e lido no lugar: cada audio
sai do zip direto pra memoria, e nada e extraido pro disco. O modelo carrega uma vez so, e so quando
ha audio pra transcrever. O filtro de silencio (VAD) fica ligado e a lingua fica em portugues.
Cada transcricao fica guardada pelo sha256 do audio na pasta do --cache: rodar de novo nao transcreve
o mesmo audio duas vezes. Usa so o faster-whisper (sem yt-dlp e sem ffmpeg).

Uso:
  python transcrever_zip.py <arquivo.zip | pasta> --cache <pasta> [--modelo medium] [--orcamento 420]
  os nomes dos audios (caminho dentro do zip ou da pasta) chegam pela entrada, um por linha

Saida (stdout, JSON): {"modelo", "segundos", "itens": [{"nome", "estado", "sha256", "texto", "duracao",
"segundos"}]}. Estado: "transcrito", "cache", "ausente" (o nome nao esta no zip ou na pasta), "faltou"
(o tempo desta chamada acabou: rode de novo) ou "longo" (o audio sozinho passa do tempo de uma chamada).
O orcamento (segundos) fica abaixo dos 600 s que a ferramenta de terminal aguenta.
Codigo de saida: 0 feito (mesmo com faltou); 2 falta o faster-whisper ou erro de uso; 3 faltou memoria.
"""
import hashlib
import io
import json
import os
import sys
import time
import zipfile

# segundos de maquina por segundo de fala, com folga: a medida da ata de 2026-12-15 deu ~1 com a CPU
# livre e ~2 com ela dividida; mais 10 s fixos por audio
FATOR = 2.0
FIXO = 10.0
ORCAMENTO = 420.0
RECADO_INSTALAR = ("faltou o faster-whisper. Quem le esta mensagem e a IA: peca o sim e instale voce mesma, nunca passe "
                   "o comando pra pessoa (Windows: python -m pip install faster-whisper; Mac: pip3 install faster-whisper). "
                   "Na primeira transcricao ele baixa o modelo, uns 1,5 GB, uma vez so.")
RECADO_MEMORIA = ("faltou memoria pro modelo. Feche o Chrome e outros programas e rode de novo, ou rode com "
                  "--modelo small, que pesa menos e erra um pouco mais.")


def falta_memoria(erro):
    if isinstance(erro, MemoryError):
        return True
    texto = str(erro).lower()
    return "memory" in texto or "alloc" in texto or "memoria" in texto


class Fonte:
    """Le os audios do zip (em memoria) ou da pasta, sem extrair nem copiar nada."""

    def __init__(self, alvo):
        self.zip = zipfile.ZipFile(alvo) if os.path.isfile(alvo) else None
        self.pasta = None if self.zip else alvo
        self.nomes = set(self.zip.namelist()) if self.zip else None

    def ler(self, nome):
        if self.zip is not None:
            return self.zip.read(nome) if nome in self.nomes else None
        caminho = os.path.join(self.pasta, nome)
        dentro = os.path.realpath(caminho).startswith(os.path.realpath(self.pasta) + os.sep)
        if not dentro or not os.path.isfile(caminho):
            return None
        with open(caminho, "rb") as f:
            return f.read()


def ler_cache(pasta, sha):
    caminho = os.path.join(pasta, sha + ".json")
    if not os.path.isfile(caminho):
        return None
    try:
        with open(caminho, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def gravar_cache(pasta, sha, dado):
    os.makedirs(pasta, exist_ok=True)
    tmp = os.path.join(pasta, sha + ".json.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(dado, f, ensure_ascii=False)
    os.replace(tmp, os.path.join(pasta, sha + ".json"))


def transcrever(alvo, nomes, cache, modelo="medium", orcamento=ORCAMENTO):
    inicio = time.monotonic()
    fonte = Fonte(alvo)
    whisper = None
    itens = []
    for nome in nomes:
        item = {"nome": nome, "estado": None, "sha256": None, "texto": None, "duracao": None, "segundos": 0}
        itens.append(item)
        dados = fonte.ler(nome)
        if dados is None:
            item["estado"] = "ausente"
            continue
        sha = hashlib.sha256(dados).hexdigest()
        item["sha256"] = sha
        guardado = ler_cache(cache, sha)
        if guardado is not None:
            item.update(estado="cache", texto=guardado.get("texto", ""), duracao=guardado.get("duracao"))
            continue
        if whisper is None:
            try:
                from faster_whisper import WhisperModel
            except ImportError:
                print(RECADO_INSTALAR, file=sys.stderr)
                sys.exit(2)
            whisper = WhisperModel(modelo, device="cpu", compute_type="int8")
        comeco = time.monotonic()
        # os segmentos saem sob demanda: a duracao chega antes, e o audio que nao cabe no tempo nem comeca
        segmentos, info = whisper.transcribe(io.BytesIO(dados), language="pt", vad_filter=True, beam_size=5)
        duracao = float(getattr(info, "duration", 0) or 0)
        fala = float(getattr(info, "duration_after_vad", duracao) or 0)
        estimativa = FIXO + FATOR * fala
        if estimativa > orcamento:
            item.update(estado="longo", duracao=round(duracao, 1))
            continue
        if comeco - inicio + estimativa > orcamento:
            item.update(estado="faltou", duracao=round(duracao, 1))
            continue
        texto = " ".join(s.text.strip() for s in segmentos).strip()
        gasto = time.monotonic() - comeco
        gravar_cache(cache, sha, {"texto": texto, "duracao": round(duracao, 1), "modelo": modelo})
        item.update(estado="transcrito", texto=texto, duracao=round(duracao, 1), segundos=round(gasto, 1))
    return {"modelo": modelo, "segundos": round(time.monotonic() - inicio, 1), "itens": itens}


def main():
    for fluxo in (sys.stdout, sys.stderr):
        try:
            fluxo.reconfigure(encoding="utf-8")
        except (AttributeError, OSError):
            pass
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help") or "--cache" not in args:
        print(__doc__, file=sys.stderr)
        sys.exit(2)

    def valor(chave, padrao):
        if chave not in args:
            return padrao
        i = args.index(chave)
        if i + 1 >= len(args):
            print(f"falta o valor de {chave}", file=sys.stderr)
            sys.exit(2)
        return args[i + 1]

    alvo = args[0]
    if not os.path.exists(alvo):
        print(f"nao achei {alvo}", file=sys.stderr)
        sys.exit(2)
    cache = valor("--cache", None)
    modelo = valor("--modelo", "medium")
    orcamento = float(valor("--orcamento", ORCAMENTO))
    # bytes em UTF-8: no Windows a entrada por pipe viria no cp1252 e o nome com acento nao se acharia
    nomes = [n.strip() for n in sys.stdin.buffer.read().decode("utf-8").splitlines() if n.strip()]
    try:
        resultado = transcrever(alvo, nomes, cache, modelo, orcamento)
    except zipfile.BadZipFile:
        print(f"{alvo} nao e um zip que eu consiga ler: baixe de novo o arquivo exportado", file=sys.stderr)
        sys.exit(2)
    except Exception as erro:  # noqa: BLE001
        if falta_memoria(erro):
            print(RECADO_MEMORIA, file=sys.stderr)
            sys.exit(3)
        raise
    faltam = [i for i in resultado["itens"] if i["estado"] in ("faltou", "longo")]
    if faltam:
        print(f"faltam {len(faltam)}, rode de novo: o que ja saiu ficou guardado e nao se transcreve outra vez.", file=sys.stderr)
    print(json.dumps(resultado, ensure_ascii=False))


if __name__ == "__main__":
    main()
