"""Gera os dados de alimentos do app a partir da TBCA e da TACO.

Uso:
  python3 -I scripts/gerar-dados.py <tbca.jsonl> <TACO.json> public/dados

Saídas:
  tbca.json        lista compacta usada na busca (TBCA + itens da TACO que a TBCA não tem)
  nutrientes.json  tabela nutricional completa por alimento (carregada só nos detalhes)

Linha de tbca.json: [codigo, descricao, grupo, kcal, prot, carb, gord, fibra, medidas, marca, fonte]
  medidas = [[nome, gramas, ml_ou_0], ...]; fonte = "TBCA" ou "TACO"
Itens da TACO têm código "TACO<n>".
"""
import json
import re
import sys
import unicodedata

entrada_tbca, entrada_taco, pasta = sys.argv[1], sys.argv[2], sys.argv[3]

CAMPOS = [
    # chave no app, nome na TBCA, nome na TACO
    ("kj", "Energia|kJ", "energy_kj"),
    ("carbDisp", "Carboidrato disponível|g", None),
    ("acucarAdic", "Açúcar de adição|g", None),
    ("saturada", "Ácidos graxos saturados|g", "saturated_g"),
    ("mono", "Ácidos graxos monoinsaturados|g", "monounsaturated_g"),
    ("poli", "Ácidos graxos poliinsaturados|g", "polyunsaturated_g"),
    ("trans", "Ácidos graxos trans|g", None),
    ("colesterol", "Colesterol|mg", "cholesterol_mg"),
    ("sodio", "Sódio|mg", "sodium_mg"),
    ("calcio", "Cálcio|mg", "calcium_mg"),
    ("ferro", "Ferro|mg", "iron_mg"),
    ("potassio", "Potássio|mg", "potassium_mg"),
    ("magnesio", "Magnésio|mg", "magnesium_mg"),
    ("zinco", "Zinco|mg", "zinc_mg"),
    ("vitA", "Vitamina A (RAE)|mcg", "rae_mcg"),
    ("vitC", "Vitamina C|mg", "vitaminC_mg"),
    ("vitD", "Vitamina D|mcg", None),
    ("vitB12", "Vitamina B12|mcg", None),
    ("folato", "Equivalente de folato|mcg", None),
    ("alcool", "Álcool|g", None),
]


def num(v):
    """Número, ou None quando a fonte não traz o valor. 'Tr' (traços) vira 0."""
    if v is None or v == "" or v == "NA" or v == "*":
        return None
    if isinstance(v, str) and v.strip().lower() in ("tr", "traços"):
        return 0.0
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f else None


def z(v):
    x = num(v)
    return 0.0 if x is None else x


def arred(v):
    if v is None:
        return None
    return round(v, 2) if abs(v) < 10 else round(v, 1)


# ---------- TBCA ----------
itens = []
nutr = {}
vistos = set()
tbca_raw = []
pulados = 0
with open(entrada_tbca, encoding="utf-8") as f:
    for linha in f:
        if not linha.strip():
            continue
        x = json.loads(linha)
        tbca_raw.append(x)
        tipo = x.get("tipo") or ""
        desc = re.sub(r"\s+", " ", (x.get("descricao") or "").strip()).rstrip(",").strip()
        # Preparações com textura alterada (papas, purês hospitalares) atrapalham a busca.
        if tipo.startswith("E -") or desc.lower().startswith("papa "):
            pulados += 1
            continue
        n = x.get("nutrientes") or {}
        kcal = z(n.get("Energia|kcal"))
        prot = z(n.get("Proteína|g"))
        carb = z(n.get("Carboidrato total|g"))
        gord = z(n.get("Lipídios|g"))
        fibra = num(n.get("Fibra alimentar|g"))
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
            q = z(m.get("quantidade"))
            un = (m.get("unidade") or "g").lower()
            if not nome or q <= 0 or nome in nomes:
                continue
            gramas = q
            ml = 0
            if un == "ml":
                ml = q
                vk = z((m.get("valores") or {}).get("Energia|kcal"))
                if kcal > 0 and vk > 0:
                    gramas = round(vk / kcal * 100, 1)
            nomes.add(nome)
            medidas.append([nome, round(gramas, 1), ml])
        grupo = (x.get("grupo") or "?")[:1]
        itens.append([x["codigo"], desc, grupo, round(kcal), arred(prot), arred(carb), arred(gord), arred(fibra or 0), medidas, marca, "TBCA"])
        nutr[x["codigo"]] = [arred(num(n.get(c[1]))) for c in CAMPOS] + [arred(fibra)]

# ---------- TACO: só o que a TBCA não tem ----------
def norm(s):
    return re.sub(r"[^a-z0-9 ]", " ", unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower())

SIN = {
    "crua": "cru", "in": "", "natura": "cru", "bovina": "boi", "bovino": "boi", "cozido": "cozid", "cozida": "cozid",
    "frito": "frit", "frita": "frit", "fritas": "frit", "grelhado": "grelhad", "grelhada": "grelhad", "assado": "assad",
    "assada": "assad", "de": "", "do": "", "da": "", "e": "", "com": "", "c": "", "sem": "s", "em": "", "o": "", "a": "",
    "mingnon": "mignon", "minutos": "", "10minutos": "", "10": "", "galinha": "", "vaca": "", "ponca": "ponka",
    "tipo": "", "1": "", "2": "", "fresco": "", "fresca": "", "congelado": "congelad", "congelada": "congelad",
    "moido": "moid", "moida": "moid", "salgado": "salgad", "salgada": "salgad", "torrado": "torrad", "torrada": "torrad",
    "refogado": "refogad", "refogada": "refogad", "cruas": "cru", "crus": "cru", "temperada": "temperad",
}


def toks(s):
    r = set()
    for w in norm(s).split():
        w = SIN.get(w, w)
        if not w:
            continue
        if len(w) > 4 and w.endswith("s"):
            w = w[:-1]
        r.add(w)
    return r


tbt = [(toks(x["descricao"]), z((x.get("nutrientes") or {}).get("Energia|kcal"))) for x in tbca_raw]
with open(entrada_taco, encoding="utf-8") as f:
    taco = json.load(f)
GRUPO_TACO = {
    "Cereais e derivados": "A", "Verduras, hortaliças e derivados": "B", "Frutas e derivados": "C",
    "Gorduras e óleos": "D", "Pescados e frutos do mar": "E", "Carnes e derivados": "F", "Leite e derivados": "G",
    "Bebidas (alcoólicas e não alcoólicas)": "H", "Ovos e derivados": "J", "Produtos açucarados": "K",
    "Miscelâneas": "L", "Outros alimentos industrializados": "N", "Alimentos preparados": "P",
    "Leguminosas e derivados": "T", "Nozes e sementes": "U",
}
taco_add = 0
for t in taco:
    k = num(t.get("energy_kcal"))
    if k is None:
        continue
    tt = toks(t["description"])
    igual = False
    for s, kk in tbt:
        if not tt <= s:
            continue
        if k > 0 and kk > 0 and abs(kk - k) / max(k, kk) > 0.3:
            continue
        igual = True
        break
    if igual:
        continue
    codigo = f"TACO{t['id']}"
    desc = re.sub(r"\s+", " ", t["description"]).strip()
    itens.append([
        codigo, desc, GRUPO_TACO.get(t.get("category", ""), "?"), round(k),
        arred(z(t.get("protein_g"))), arred(z(t.get("carbohydrate_g"))), arred(z(t.get("lipid_g"))),
        arred(z(t.get("fiber_g"))), [], "", "TACO",
    ])
    nutr[codigo] = [arred(num(t.get(c[2]))) if c[2] else None for c in CAMPOS] + [arred(num(t.get("fiber_g")))]
    taco_add += 1

# ---------- Derivados: poucos itens que as tabelas não têm, calculados a partir delas ----------
# O nome diz de onde vêm os valores, para nunca parecer dado oficial de outro alimento.
por_codigo = {i[0]: i for i in itens}
DERIVADOS = [
    ("CALC001", "Crepioca, receita padrão (ovo mexido e tapioca), calculada com a TBCA", "J", [("BRC0065J", 50), ("BRC0906B", 30)]),
    ("CALC002", "Nectarina (valores do pêssego in natura, TBCA)", "C", [("BRC0031C", 100)]),
    ("CALC003", "Batata palha (valores da batata chips frita, TBCA)", "B", [("BRC0049B", 100)]),
]
for codigo, desc, grupo, partes in DERIVADOS:
    total = sum(g for _, g in partes)
    soma = [0.0] * 5
    extras = None
    for c, g in partes:
        base = por_codigo[c]
        for k in range(5):
            soma[k] += (base[3 + k] or 0) * g / total
    itens.append([codigo, desc, grupo, round(soma[0]), arred(soma[1]), arred(soma[2]), arred(soma[3]), arred(soma[4]), [], "", "CALC"])
    if len(partes) == 1:
        nutr[codigo] = nutr[partes[0][0]]

itens.sort(key=lambda i: i[1].lower())
dados = {
    "versao": "TBCA 7.x (coletada em 25/10/2026) + TACO 4ª edição (só itens que a TBCA não tem)",
    "fonte": "Tabela Brasileira de Composição de Alimentos (TBCA), USP/FoRC, www.tbca.net.br; Tabela Brasileira de Composição de Alimentos (TACO), 4ª ed., NEPA/UNICAMP, 2011",
    "itens": itens,
}
with open(f"{pasta}/tbca.json", "w", encoding="utf-8") as f:
    json.dump(dados, f, ensure_ascii=False, separators=(",", ":"))
with open(f"{pasta}/nutrientes.json", "w", encoding="utf-8") as f:
    json.dump({"campos": [c[0] for c in CAMPOS] + ["fibra"], "valores": nutr}, f, ensure_ascii=False, separators=(",", ":"))
print(len(itens), "alimentos;", taco_add, "da TACO;", pulados, "pulados")
