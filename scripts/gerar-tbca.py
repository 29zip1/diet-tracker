"""Gera public/dados/tbca.json (compacto) a partir de um tbca.jsonl.

Uso: python3 -I scripts/gerar-tbca.py <caminho/tbca.jsonl> public/dados/tbca.json

O tbca.jsonl tem um alimento por linha, como coletado das páginas da TBCA
(Tabela Brasileira de Composição de Alimentos, USP/FoRC): descrição, grupo,
tipo, marca, nutrientes por 100 g e medidas caseiras.

Saída: {"versao": ..., "fonte": ..., "itens": [[codigo, descricao, grupo, kcal,
proteina, carboidrato_total, lipidios, fibra, medidas, marca], ...]}
medidas = [[nome, gramas, ml_ou_0], ...]
"""
import json
import re
import sys

entrada, saida = sys.argv[1], sys.argv[2]


def num(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return 0.0
    return f if f == f else 0.0


def arred(v):
    return round(v, 2) if v < 10 else round(v, 1)


itens = []
vistos = set()
pulados = 0
with open(entrada, encoding="utf-8") as f:
    for linha in f:
        if not linha.strip():
            continue
        x = json.loads(linha)
        tipo = x.get("tipo") or ""
        desc = re.sub(r"\s+", " ", (x.get("descricao") or "").strip()).rstrip(",").strip()
        # Preparações com textura alterada (papas, purês hospitalares) atrapalham a busca.
        if tipo.startswith("E -") or desc.lower().startswith("papa "):
            pulados += 1
            continue
        n = x.get("nutrientes") or {}
        kcal = num(n.get("Energia|kcal"))
        prot = num(n.get("Proteína|g"))
        carb = num(n.get("Carboidrato total|g"))
        gord = num(n.get("Lipídios|g"))
        fibra = num(n.get("Fibra alimentar|g"))
        if kcal == 0 and prot == 0 and carb == 0 and gord == 0 and "água" not in desc.lower() and "cafe" not in desc.lower():
            pass
        desc = re.sub(r",\s*Brasil$", "", desc)
        marca = (x.get("marca") or "").strip()
        chave = (desc, marca)
        if chave in vistos:
            desc = f"{desc} ({x['codigo']})"
        vistos.add((desc, marca))
        medidas = []
        nomes = set()
        for m in x.get("medidas") or []:
            nome = re.sub(r"\s*\(.*\)\s*$", "", (m.get("nome") or "").strip())
            q = num(m.get("quantidade"))
            un = (m.get("unidade") or "g").lower()
            if not nome or q <= 0 or nome in nomes:
                continue
            gramas = q
            ml = 0
            if un == "ml":
                ml = q
                vk = num((m.get("valores") or {}).get("Energia|kcal"))
                if kcal > 0 and vk > 0:
                    gramas = round(vk / kcal * 100, 1)
            nomes.add(nome)
            medidas.append([nome, round(gramas, 1), ml])
        grupo = (x.get("grupo") or "?")[:1]
        itens.append([x["codigo"], desc, grupo, round(kcal), arred(prot), arred(carb), arred(gord), arred(fibra), medidas, marca])

itens.sort(key=lambda i: i[1].lower())
dados = {
    "versao": "TBCA 7.x, coletada do site em 25/10/2026",
    "fonte": "Tabela Brasileira de Composição de Alimentos (TBCA). Universidade de São Paulo (USP). Food Research Center (FoRC). www.tbca.net.br",
    "itens": itens,
}
with open(saida, "w", encoding="utf-8") as f:
    json.dump(dados, f, ensure_ascii=False, separators=(",", ":"))
print(len(itens), "alimentos;", pulados, "pulados")
