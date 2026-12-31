"""Acha a palavra combinada de erro ("corta, corta", referencias/receita-gravacao.md) que passou do corte e ficou na voz do
video. So acha e pergunta, nunca corta: numa receita "corta, corta" pode ser fala boa, e quem sabe e quem gravou.
Olhe a transcricao da voz, antes do alinhar.py: com a palavra vizinha ouvida errada, ele tira o "corta, corta" da legenda
e a voz continua dizendo.
Arquivo a parte porque o alinhar.py, o verificar-video.py e o fiscal.py usam.
Uso: `import corta_corta`; segundos(palavras) devolve o segundo de cada "corta, corta", e aviso(segundo) o recado."""
import re, unicodedata

def segundos(palavras):
    """palavras: a transcricao na ordem, [{ text, startMs }]. Le como a marcar_corta do blocos.py: caixa, acento e
    pontuacao nao contam, "cortar" e "corta" sozinho ficam de fora. Dita tres vezes seguidas, conta uma."""
    soltas = []
    for p in palavras:
        t = "".join(c for c in unicodedata.normalize("NFD", p["text"].lower()) if not unicodedata.combining(c))
        soltas += [(w == "corta", p["startMs"] / 1000) for w in re.findall(r"[a-z]+", t)]
    return [seg for k, (corta, seg) in enumerate(soltas)
            if corta and any(c for c, _ in soltas[k + 1:k + 2]) and not (k and soltas[k - 1][0])]

def aviso(seg):
    return (f'a voz diz "corta, corta" aos {seg:.1f} s. Pergunte ao aluno, uma vez só: essa fala faz parte do vídeo (numa receita, '
            "por exemplo) ou sobrou de um erro? Se sobrou, acerte o corte dali na decupagem e refaça do passo 3.3. Se faz parte, siga.")
