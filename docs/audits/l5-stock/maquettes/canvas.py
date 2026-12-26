"""Écrit canvas.json (planche du canevas de design) depuis la liste des écrans. Usage : python3 canvas.py"""
import json, os, datetime
ICI = os.path.dirname(os.path.abspath(__file__))
BUREAU = [("Main", "1 · Aujourd'hui (le gérant, chaque matin)"), ("Produits", "2 · Produits"),
          ("Fiche", "3 · Fiche d'un article"), ("Achats", "4 · Achats"), ("Reception", "5 · Recevoir une livraison"),
          ("Mouvements", "6 · Mouvements et chargement"), ("Inventaire", "7 · Inventaire"),
          ("Numero", "8 · Suivre un numéro de série"), ("Demarrage", "9 · Démarrage guidé"), ("Plus", "10 · Plus")]
TEL = [("TelAccueil", "11 · Téléphone : accueil du magasinier"), ("TelAccueilTech", "12 · Téléphone : accueil du technicien"),
       ("TelProduit", "13 · Téléphone : est-ce qu'on l'a ?"), ("TelCharger", "14 · Téléphone : charger la camionnette"),
       ("TelRendre", "15 · Téléphone : rendre du matériel"), ("TelReception", "16 · Téléphone : réception"),
       ("TelComptage", "17 · Téléphone : comptage"), ("TelNumero", "18 · Téléphone : numéro de série")]
boards, order, x = {}, [], 0
for nom, titre in BUREAU:
    boards[nom + ".dc.html"] = {"x": x, "y": 0, "w": 1440, "h": 900, "title": titre}; order.append(nom + ".dc.html"); x += 1520
large = x - 80
x = 0
for nom, titre in TEL:
    boards[nom + ".dc.html"] = {"x": x, "y": 1360, "w": 390, "h": 844, "title": titre}; order.append(nom + ".dc.html"); x += 470
manque = [f for f in order if not os.path.exists(os.path.join(ICI, f))]
assert not manque, manque
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")},
          "title": "Stock — maquettes L5", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order,
          "notes": {"titre": {"x": 0, "y": -300, "text": "Stock — maquettes L5 · au bureau", "kind": "title1", "maxW": large},
                    "tel": {"x": 0, "y": 1060, "text": "Au téléphone", "kind": "title1", "maxW": 3680}},
          "designSystems": []}
json.dump(canvas, open(os.path.join(ICI, "canvas.json"), "w"), ensure_ascii=False, indent=1)
print(len(order), "planches")
