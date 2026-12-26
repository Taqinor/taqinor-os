#!/usr/bin/env python3
"""Assemble les maquettes : sources/<Nom>.html -> <Nom>.dc.html. Usage : python3 construire.py [Nom ...]
Raccourcis dans une source :
  [[v:<genre>:<taille>]]   vignette dessinee d'un article (genres : cle de VIG)
  [[i:<icone>:<taille>]]   icone de trait, couleur du texte (icones : cle de ICO)
  [[bandeau:<titre>|<sous-titre>|<texte du bouton bleu nuit ou vide>]]   bandeau de bureau
  [[rail:<vue active>]]    menu de gauche (Aujourd'hui, Produits, Achats, Mouvements, Inventaire, Plus)
  [[onglets:<onglet>]]     barre du bas du telephone (Accueil, Chercher, Chargements, Plus)
  [[onglets:<onglet>:tech]] la meme, planche d'un technicien : « Accueil » ouvre TelAccueilTech
Premiere ligne d'une source : <!-- titre | largeur | hauteur -->"""
import re,sys,pathlib
D=pathlib.Path(__file__).parent
VIG={ # dessins 48x48
"panneau":'<path d="M12 7h27l-4 32H6z" fill="#16255e"/><path d="M12 7h27l-4 32H6z" fill="none" stroke="#c9cfdf" stroke-width="1.6"/><path d="M21 7l-5 32M30 7l-4 32M10.800 15h27M9.300 23h27M7.700 31h27" stroke="#6f83c9" stroke-width=".9"/><path d="M13 8l14 0-8 14-8 0z" fill="#fff" opacity=".13"/>',
"onduleur":'<rect x="11" y="6" width="26" height="33" rx="4" fill="#f7f8fb" stroke="#b9bfd2" stroke-width="1.400"/><rect x="16" y="12" width="16" height="8" rx="1.500" fill="#0c1335"/><path d="M18 17l3-3 3 2 5-3" stroke="#3dbe8b" stroke-width="1.300" fill="none"/><circle cx="24" cy="27" r="1.600" fill="#1e7a57"/><path d="M17 39v4M24 39v4M31 39v4" stroke="#4a5072" stroke-width="2"/>',
"batterie":'<rect x="12" y="5" width="24" height="12" rx="2.500" fill="#e9ecf4" stroke="#aab1c8" stroke-width="1.200"/><rect x="12" y="18" width="24" height="12" rx="2.500" fill="#e9ecf4" stroke="#aab1c8" stroke-width="1.200"/><rect x="12" y="31" width="24" height="12" rx="2.500" fill="#e9ecf4" stroke="#aab1c8" stroke-width="1.200"/><path d="M16 11h9M16 24h9M16 37h9" stroke="#1e7a57" stroke-width="2.400" stroke-linecap="round"/><circle cx="32" cy="11" r="1.300" fill="#0c1335"/><circle cx="32" cy="24" r="1.300" fill="#0c1335"/><circle cx="32" cy="37" r="1.300" fill="#0c1335"/>',
"cable":'<circle cx="24" cy="24" r="17" fill="#2a2f45"/><circle cx="24" cy="24" r="13.500" fill="none" stroke="#596080" stroke-width="1.600"/><circle cx="24" cy="24" r="10" fill="none" stroke="#596080" stroke-width="1.600"/><circle cx="24" cy="24" r="6.500" fill="#f5f4f0"/><path d="M39 31c4 3 4 8 1 12" stroke="#2a2f45" stroke-width="3" fill="none" stroke-linecap="round"/>',
"coffret":'<rect x="8" y="9" width="32" height="30" rx="4" fill="#eef0f5" stroke="#aeb5ca" stroke-width="1.400"/><rect x="12" y="16" width="24" height="13" rx="2" fill="#cfd5e4"/><path d="M15 17.500v10M20 17.500v10M25 17.500v10M30 17.500v10" stroke="#fff" stroke-width="3.600"/><path d="M15 20v3M20 20v3M25 20v3M30 20v3" stroke="#c2410c" stroke-width="2"/><path d="M13 34h9" stroke="#8087a9" stroke-width="1.600" stroke-linecap="round"/>',
"rail":'<path d="M6 34L36 10l6 4-30 24z" fill="#c4cad9"/><path d="M6 34l6 4v4l-6-4z" fill="#8f97b0"/><path d="M12 38l30-24v4L12 42z" fill="#a4acc2"/><path d="M12 32L38 11.500" stroke="#eef0f6" stroke-width="1.500"/>',
"connecteur":'<rect x="4" y="20" width="12" height="8" rx="3" fill="#2a2f45"/><rect x="15" y="17" width="9" height="14" rx="2" fill="#434a68"/><rect x="27" y="17" width="9" height="14" rx="2" fill="#434a68"/><rect x="35" y="20" width="10" height="8" rx="3" fill="#2a2f45"/><path d="M24 24h3" stroke="#e2b54a" stroke-width="3"/>',
"pompe":'<rect x="18" y="4" width="12" height="17" rx="3" fill="#c9cfdd" stroke="#99a1b8" stroke-width="1.200"/><rect x="19" y="21" width="10" height="5" fill="#0c1335"/><rect x="17" y="26" width="14" height="18" rx="3" fill="#dfe3ed" stroke="#99a1b8" stroke-width="1.200"/><path d="M21 8v9M24 8v9M27 8v9" stroke="#8d95ad" stroke-width="1.200"/><path d="M33 12c5 2 5 8 8 9" stroke="#1f4fd8" stroke-width="2.200" fill="none" stroke-linecap="round"/>',
"variateur":'<rect x="13" y="5" width="22" height="37" rx="3" fill="#39415f"/><rect x="17" y="10" width="14" height="8" rx="1.500" fill="#b9e4cf"/><circle cx="24" cy="25" r="3.500" fill="#e2b54a"/><path d="M18 33h12M18 36.500h12" stroke="#7a83a6" stroke-width="1.400"/>',
"crochet":'<path d="M9 39V29h9V17c0-5 4-8 8-8h13v5H27c-2 0-4 1.500-4 4v16H14v5z" fill="#b8bfd1" stroke="#8d95ad" stroke-width="1.200"/><circle cx="12" cy="34" r="1.500" fill="#4a5072"/><circle cx="35" cy="11.500" r="1.300" fill="#4a5072"/>'}
ICO={
"soleil":'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600l1.400 1.400M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>',
"boite":'<path d="M12 3l8.500 4.500v9L12 21l-8.500-4.500v-9z"/><path d="M3.500 7.500L12 12l8.500-4.500M12 12v9"/>',
"panier":'<path d="M4 5h2.500l2 10.500h9.500L20 8H7.200"/><circle cx="10" cy="19.500" r="1.300"/><circle cx="17" cy="19.500" r="1.300"/>',
"fleches":'<path d="M4 8.500h14M14 4.500l4 4-4 4M20 15.500H6M10 11.500l-4 4 4 4"/>',
"liste":'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3v2.500h6V3M8.500 11.500l1.500 1.500 3-3M8.500 17h7"/>',
"loupe":'<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4 4"/>',"plus":'<path d="M12 5v14M5 12h14"/>',"moins":'<path d="M5 12h14"/>',
"scan":'<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.500 9v6M16 9v6"/>',"coche":'<path d="M20 6L9 17l-5-5"/>',
"camion":'<path d="M3 6h11v10H3zM14 9.500h4l3 3.500v3h-7z"/><circle cx="7.500" cy="17.500" r="1.800"/><circle cx="17" cy="17.500" r="1.800"/>',
"depot":'<path d="M3 10l9-6 9 6v10H3z"/><path d="M7 20v-7h10v7M7 16.500h10"/>',"maison":'<path d="M3.500 11L12 4l8.500 7M6 9.500V20h12V9.500"/>',
"haut":'<path d="M12 19V6M6.500 11.500L12 6l5.500 5.500M5 4h14"/>',"droite":'<path d="M9 6l6 6-6 6"/>',"gauche":'<path d="M15 6l-6 6 6 6"/>',"bas":'<path d="M6 9l6 6 6-6"/>',"croix":'<path d="M6 6l12 12M18 6L6 18"/>',
"alerte":'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.1"/>',"horloge":'<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
"photo":'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>',"retour":'<path d="M9 7L4 12l5 5M4 12h10a5 5 0 015 5v1"/>',
"nuage":'<path d="M7 18.500a4.500 4.500 0 01-.6-8.960A6 6 0 0118 9.500a4.500 4.500 0 01-.5 9z"/><path d="M9 14l2 2 4-4"/>',
"imprimer":'<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/>',"telecharger":'<path d="M12 4v11M7.500 11l4.500 4.500L16.500 11M5 20h14"/>',
"message":'<path d="M4 5h16v11H10l-4 4v-4H4z"/>',"facture":'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
"etiquette":'<path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.500" cy="8.500" r="1.200"/>',"crayon":'<path d="M5 19l1-4L16 5l3 3L9 18z"/>',
"filtre":'<path d="M4 6h16M7 12h10M10 18h4"/>',"reglages":'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
"bouclier":'<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>',
"personnes":'<circle cx="9" cy="8.500" r="3.500"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5.500a3.500 3.500 0 010 6M17.500 14.500c2.500.6 3.500 2.500 3.500 5"/>',
"points":'<g fill="CCC" stroke="none"><circle cx="5" cy="12" r="1.800"/><circle cx="12" cy="12" r="1.800"/><circle cx="19" cy="12" r="1.800"/></g>'}
def ico(n,t,c="currentColor",w=1.9):
    return ICO_(n,t,c,w).replace('fill="CCC"',f'fill="{c}"')
def ICO_(n,t,c="currentColor",w=1.9): return f'<svg width="{t}" height="{t}" viewBox="0 0 24 24" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex: none">{ICO[n]}</svg>'
def vig(n,t):
    t=int(t);d=round(t*.82);r=max(8,round(t*.24))
    return f'<span aria-hidden="true" style="flex: none; width: {t}px; height: {t}px; display: flex; align-items: center; justify-content: center; border-radius: {r}px; background: #eceef4"><svg width="{d}" height="{d}" viewBox="0 0 48 48">{VIG[n]}</svg></span>'
OMB="0 8px 24px rgba(12,19,53,0.07), 0 1px 2px rgba(12,19,53,0.06)";HK="'Hanken Grotesk', sans-serif";AR="'Archivo', sans-serif"
def bandeau(a):
    t,s,b=(a.split("|")+["",""])[:3]
    ic="plus"
    if b.startswith("="): ic="";b=b[1:]
    bt=f'<button type="button" style="height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 16px; border: 0; border-radius: 11px; background: #0c1335; color: #ffffff; font: 600 13px {HK}; box-shadow: 0 2px 6px rgba(12,19,53,0.24)">{ico(ic,16,"#e2b54a",2.6) if ic else ""}{b}</button>' if b else ""
    return f'''<header style="position: absolute; left: 16px; right: 16px; top: 16px; height: 56px; box-sizing: border-box; display: flex; align-items: center; gap: 14px; padding: 0 10px 0 18px; border-radius: 16px; background: #ffffff; box-shadow: {OMB}">
<span style="font: 600 16px/1.2 {AR}; letter-spacing: -0.01em">{t}</span><span style="font-size: 13px; color: #4a5072">{s}</span><div style="flex: 1"></div>
<label style="width: 360px; height: 44px; box-sizing: border-box; display: flex; align-items: center; gap: 10px; padding: 0 12px; border-radius: 11px; background: #f5f4f0; color: #656b8c">{ico("loupe",18,"currentColor",2)}<input aria-label="Rechercher dans le stock" placeholder="Article, référence ou numéro de série" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: 400 14px {HK}; color: #0c1335"></label>
{bt}</header>'''
VUES=[("Aujourd'hui","soleil","Main"),("Produits","boite","Produits"),("Achats","panier","Achats"),("Mouvements","fleches","Mouvements"),("Inventaire","liste","Inventaire"),("Plus","points","Plus")]
def rail(a):
    o=f'<nav aria-label="Vues du module" style="position: absolute; left: 16px; top: 88px; bottom: 16px; width: 88px; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 0; border-radius: 20px; background: #ffffff; box-shadow: {OMB}">'
    for n,i,f in VUES:
        if n=="Plus": o+='<div style="flex: 1"></div>'
        on=n==a;st=f"background: #0c1335; color: #ffffff; font: 600 12px {HK}; box-shadow: 0 6px 14px rgba(12,19,53,0.28)" if on else f"color: #4a5072; font: 500 12px {HK}"
        o+=f'<a href="{f}.dc.html"{" aria-current=page" if on else ""} style="position: relative; width: 76px; height: 64px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; border-radius: 14px; text-decoration: none; {st}">{ico(i,22,"#e2b54a" if on else "currentColor")}{n}</a>'.replace("aria-current=page",'aria-current="page"')
    return o+"</nav>"
TEL=[("Accueil","maison","TelAccueil"),("Chercher","loupe","TelProduit"),("Chargements","camion","TelCharger"),("Plus","points","TelAccueil")]
def onglets(a):
    a,_,role=a.partition(":")
    o='<nav aria-label="Onglets" style="position: absolute; left: 0; right: 0; bottom: 0; height: 64px; display: flex; background: #ffffff; box-shadow: 0 -1px 0 rgba(12,19,53,0.10)">'
    for n,i,f in TEL:
        on=n==a.replace("Mes chargements","Chargements")
        if role=="tech" and n=="Accueil": f="TelAccueilTech"
        o+=f'<a href="{f}.dc.html" style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; text-decoration: none; color: {"#0c1335" if on else "#4a5072"}; font: {700 if on else 500} 13px {HK}"><span aria-hidden="true" style="width: 56px; height: 28px; display: flex; align-items: center; justify-content: center; border-radius: 14px{"; background: #0c1335" if on else ""}">{ico(i,20,"#e2b54a" if on else "currentColor")}</span>{n}</a>'
    return o+"</nav>"
def page(p):
    s=p.read_text(encoding="utf-8");m=re.match(r"<!--\s*(.*?)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*-->",s);ti,w,h=m.groups();s=s[m.end():]
    s=re.sub(r"\[\[v:(\w+):(\d+)\]\]",lambda m:vig(m[1],m[2]),s);s=re.sub(r"\[\[i:(\w+):(\d+)\]\]",lambda m:ico(m[1],m[2]),s)
    s=re.sub(r"\[\[bandeau:(.*?)\]\]",lambda m:bandeau(m[1]),s);s=re.sub(r"\[\[rail:(.*?)\]\]",lambda m:rail(m[1]),s);s=re.sub(r"\[\[onglets:(.*?)\]\]",lambda m:onglets(m[1]),s)
    reste=re.findall(r"\[\[.*?\]\]",s)
    if reste: sys.exit(f"{p.name} : raccourci inconnu {reste[:3]}")
    out=f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>{ti}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700&family=Hanken+Grotesk:wght@400;500;600;700&display=swap">
<style>
body{{margin:0}}
input::placeholder{{color:#656b8c;opacity:1}}
a{{color:#1f4fd8}}a:hover{{color:#0c1335}}
</style>
</helmet>
<div style="position: relative; width: {w}px; height: {h}px; overflow: hidden; background: #f5f4f0; color: #0c1335; font-family: 'Hanken Grotesk', system-ui, sans-serif; font-size: 14px; font-variant-numeric: tabular-nums">
{s.strip()}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
'''
    (D/f"{p.stem}.dc.html").write_text(out,encoding="utf-8");print(p.stem,len(out))
noms=sys.argv[1:]
for p in sorted((D/"sources").glob("*.html")):
    if not noms or p.stem in noms: page(p)
