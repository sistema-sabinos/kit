#!/usr/bin/env python3
"""Transcribe audio from any video URL using yt-dlp + faster-whisper.

Downloads audio-only, transcribes with faster-whisper, prints transcript to stdout.
Supports YouTube, Instagram, X/Twitter, TikTok, Facebook, Vimeo, and 1000+ sites.

Usage:
    python3 transcribe_url.py <url> [--model medium] [--timestamps] [--sem-filtro]
"""

import json
import os
import sys
import tempfile
from pathlib import Path


def check_python():
    """Recusa Python abaixo do 3.11 com o recado pra IA instalar."""
    # o yt-dlp pede o 3.11 desde a 2026.10.26; num Python mais velho o pip fica numa versao antiga,
    # que o YouTube recusa, e o erro aparece longe da causa
    if sys.version_info[:2] >= (3, 11):
        return
    print(f"ERROR: Python {sys.version_info[0]}.{sys.version_info[1]} e velho demais: o yt-dlp de hoje pede o Python 3.11 ou mais novo.", file=sys.stderr)
    print("Quem le esta mensagem e a IA: diga ao usuario em uma frase o que falta, peca o sim e instale voce mesma; nunca passe o comando pra ele.", file=sys.stderr)
    print("O jeito de instalar, com o que fazer depois no Windows, esta no Passo 1 da SKILL.md da /transcribe.", file=sys.stderr)
    print("", file=sys.stderr)
    print("  winget install --id Python.Python.3.12 -e --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity  # Windows", file=sys.stderr)
    print("  brew install python3  # macOS", file=sys.stderr)
    print("  sudo apt install python3 python3-pip  # Ubuntu/Debian", file=sys.stderr)
    sys.exit(1)


# antes das funcoes de baixo: Python velho demais quebraria nelas antes de chegar no recado
check_python()


def check_dependencies():
    """Check all required dependencies and print install instructions if missing."""
    missing = []

    try:
        import yt_dlp  # noqa: F401
    except ImportError:
        missing.append("yt-dlp")

    try:
        from faster_whisper import WhisperModel  # noqa: F401
    except ImportError:
        missing.append("faster-whisper")

    # Check ffmpeg
    import shutil
    if not shutil.which("ffmpeg"):
        missing.append("ffmpeg")

    if missing:
        print("ERROR: Missing dependencies:", ", ".join(missing), file=sys.stderr)
        print("Quem le esta mensagem e a IA: diga ao usuario em uma frase o que falta, peca o sim e instale voce mesma; nunca passe o comando pra ele.", file=sys.stderr)
        print("", file=sys.stderr)
        if "yt-dlp" in missing or "faster-whisper" in missing:
            pip_pkgs = [p for p in missing if p != "ffmpeg"]
            if pip_pkgs:
                # com o [default] vem junto o que o yt-dlp usa no desafio de JavaScript do YouTube
                pip_pkgs = ['"yt-dlp[default]"' if p == "yt-dlp" else p for p in pip_pkgs]
                print(f"  pip3 install {' '.join(pip_pkgs)}", file=sys.stderr)
        if "ffmpeg" in missing:
            print("  brew install ffmpeg  # macOS", file=sys.stderr)
            print("  sudo apt install ffmpeg  # Ubuntu/Debian", file=sys.stderr)
        sys.exit(1)


def format_timestamp(seconds: float) -> str:
    """Convert seconds to M:SS or H:MM:SS format."""
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    if hours > 0:
        return f"{hours}:{minutes:02d}:{secs:02d}"
    return f"{minutes}:{secs:02d}"


def download_audio(url: str, output_dir: str) -> tuple[str, dict]:
    """Download audio-only from URL using yt-dlp. Returns (audio_path, info_dict)."""
    import yt_dlp

    output_template = os.path.join(output_dir, "%(id)s.%(ext)s")

    ydl_opts = {
        "format": "bestaudio/best",
        "postprocessors": [{
            "key": "FFmpegExtractAudio",
            "preferredcodec": "wav",
            "preferredquality": "0",
        }],
        "outtmpl": output_template,
        "quiet": True,
        "no_warnings": True,
        # sem isso a barra de progresso sai no stdout, junto com a transcricao
        "noprogress": True,
        # link de aula copiado de dentro da playlist (&list=) baixaria a playlist inteira e depois
        # procuraria o .wav com o id da playlist, que nao existe
        "noplaylist": True,
        # o YouTube pede um motor de JavaScript; o Deno e o padrao do yt-dlp e o Node ja esta em toda
        # maquina do kit. Opcao que o yt-dlp antigo nao conhece fica parada no dicionario, sem erro
        "js_runtimes": {"deno": {}, "node": {}},
    }

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)
        # yt-dlp converts to wav, so the output file has .wav extension
        audio_path = os.path.join(output_dir, f"{info['id']}.wav")
        return audio_path, info


def transcribe_audio(audio_path: str, model_size: str, filtro: bool) -> tuple[list, dict]:
    """Transcribe audio file with faster-whisper. Returns (segments, info)."""
    from faster_whisper import WhisperModel

    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    # sem o filtro de fala, silencio e musica levam minutos e voltam como frase que ninguem disse. O start de
    # cada trecho continua contado no video inteiro: e por ele que a /aprender-curso cita o minuto
    segments_iter, info = model.transcribe(audio_path, beam_size=5, vad_filter=filtro)

    segments = []
    for segment in segments_iter:
        segments.append({
            "start": round(segment.start, 2),
            "end": round(segment.end, 2),
            "text": segment.text.strip(),
            "start_formatted": format_timestamp(segment.start),
        })

    return segments, info


def main():
    # o Windows abre o stdout em cp1252 quando a saida vai pra um pipe (o caso da IA): o acento chega
    # estragado e a nota musical ou o emoji do Whisper derrubam o script depois da transcricao
    for fluxo in (sys.stdout, sys.stderr):
        try:
            fluxo.reconfigure(encoding="utf-8")
        except (AttributeError, OSError):
            pass

    if len(sys.argv) < 2:
        print("Usage: python3 transcribe_url.py <url> [--model medium] [--timestamps] [--sem-filtro]")
        sys.exit(1)

    url = sys.argv[1]
    model_size = "medium"
    show_timestamps = False

    # Parse flags
    args = sys.argv[2:]
    if "--model" in args:
        idx = args.index("--model")
        if idx + 1 < len(args):
            model_size = args[idx + 1]
    if "--timestamps" in args:
        show_timestamps = True
    # voz muito baixa o filtro toma por silencio, e o Whisper sem ele ainda entende
    filtro = "--sem-filtro" not in args

    check_dependencies()

    tmp_dir = tempfile.mkdtemp()

    try:
        if os.path.isfile(url):
            # arquivo no computador: transcreve direto, sem baixar
            audio_path, video_info = url, {"title": os.path.basename(url), "extractor": "arquivo local"}
        else:
            print("Downloading audio...", file=sys.stderr)
            audio_path, video_info = download_audio(url, tmp_dir)

        title = video_info.get("title", "Unknown")
        duration = video_info.get("duration", 0)
        platform = video_info.get("extractor", "Unknown")
        uploader = video_info.get("uploader", "Unknown")

        # Transcribe
        print(f"Transcribing with {model_size} model...", file=sys.stderr)
        segments, trans_info = transcribe_audio(audio_path, model_size, filtro)

        # Print metadata header
        print(f"--- {platform} | {title} | {uploader} | {format_timestamp(duration or trans_info.duration)} ---")
        print()

        # Print transcript
        if not segments:
            # sem isto sairia so o cabecalho; e o mesmo "(sem fala)" que a /atendimento poe no audio do WhatsApp
            print("(sem fala)")
        elif show_timestamps:
            for seg in segments:
                print(f"[{seg['start_formatted']}] {seg['text']}")
        else:
            # Group into paragraphs (~30s chunks)
            paragraphs = []
            current = []
            para_start = 0

            for seg in segments:
                current.append(seg["text"])
                if seg["start"] - para_start >= 30:
                    paragraphs.append(" ".join(current))
                    current = []
                    para_start = seg["start"]

            if current:
                paragraphs.append(" ".join(current))

            print("\n\n".join(paragraphs))

        # sem trecho nenhum a lingua e um chute do Whisper em cima do silencio
        lingua = f" | Language: {trans_info.language}" if segments else ""
        print(f"\n--- Transcription complete | {len(segments)} segments{lingua} ---", file=sys.stderr)

        fora = trans_info.duration - trans_info.duration_after_vad
        if fora >= 1:
            print(f"Filtro de fala: {format_timestamp(fora)} de {format_timestamp(trans_info.duration)} ficou de fora, porque ele nao ouviu voz ali (silencio, musica, barulho ou voz baixa demais).", file=sys.stderr)
            print("Se o usuario disser que falta fala, rode de novo com --sem-filtro: escuta o audio inteiro, demora mais e pode inventar frase onde ninguem fala.", file=sys.stderr)

    finally:
        # Clean up downloaded audio
        import shutil
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
