import re
src = open('json/constats-brouillon.md', encoding='utf-8').read()
blocs = {}
for m in re.finditer(r'^### (TCH-E0-(\d\d)).*?(?=^#{2,3} |^Ce qui marche sur ordinateur|\Z)', src, re.M | re.S):
    blocs[m.group(2)] = m.group(0).rstrip() + '\n'
assert sorted(blocs) == ['%02d' % i for i in range(1, 26)], sorted(blocs)

def ajoute(n, ligne):
    blocs[n] = blocs[n].rstrip() + '\n' + ligne + '\n'

ajoute('02', "- Ordinateur, même chose : « Reporter à sam. 2 » sur la fiche, puis « Demain n'est pas un jour travaillé. » et « Reporter à dim. 3 » (`desk-directeur-mes-05.png`, `-06.png`, `desk-directeur-bur-08.png`).")
ajoute('04', "- Ordinateur : même fiche sans le lead, alors que la ligne de résultat à côté le montre (`desk-directeur-bur-08.png`).")
ajoute('06', "- Ordinateur, même constat : « Tout est à jour » sous 8 lignes dont 7 « En retard » (`desk-technicien-burx-01.png`, bas de page).")
ajoute('11', "- Ordinateur, même message « Ajoutée » (`desk-directeur-bur-05.png`).")
ajoute('11', "- Atténuation : la puce montre le jour avant l'ajout (`tel-directeur-puce-01.png`) ; c'est après qu'on ne sait plus où est la tâche.")
ajoute('23', "- Téléphone : les titres tombent à 3 ou 4 lettres, « Rela… », « essa… », « Pose » (`tel-commercial-chem-05.png`, `tel-technicien-chem-05.png`).")

def bloc(n, gravite):
    t = blocs[n]
    tete, reste = t.split('\n', 1)
    tete = re.sub(r'^### (TCH-E0-\d\d)\s*(—|:)\s*', r'### \1 [' + gravite + '] — ', tete)
    return tete + '\n' + reste

graves = ['02', '06', '07', '03']
moyens = ['08', '17', '22', '21', '18', '20', '12', '04', '16', '23', '13']
mineurs = ['11', '09', '15', '25', '14', '24', '19', '05', '10']
assert len(graves + moyens + mineurs) == 24

out = []
out.append("""# L5 étape 0 — Tâches et agenda : constats à l'écran

Instrument `http://127.0.0.1:5261`, données de démonstration, date de l'instrument : ven. 1 janvier 2027, vers 17 h (samedi et dimanche non travaillés). Captures dans `captures/`, scripts dans `scripts/`, coût des tâches dans `cout.md`.

Bilan : 24 constats prouvés (4 graves, 11 moyens, 9 mineurs), plus une information d'activation (E0-01).

## Ce que voit chaque rôle (téléphone 390×844 et ordinateur 1440×900)

| Rôle | Tuile « Tâches » sur /apps | Les 13 routes `/taches…` (téléphone) | À la place |
|---|---|---|---|
| rev_directeur | oui | les 13 s'ouvrent (`/projets/1` : « Ce projet n'existe plus. », normal, aucun projet) | — |
| rev_responsable | non | les 13 → « Accès refusé (403) » | CRM > Mes activités, Calendrier |
| rev_commercial | non | les 13 → « Accès refusé (403) » | idem |
| rev_technicien | non | les 13 → « Accès refusé (403) » | idem |

Captures : `tel-<role>-recon-01…14.png`, `desk-<role>-burx-02.png` (ordinateur : `/taches` refusé, avec « Retour à l'accueil »).

Menus du directeur, au téléphone : les 13 routes sont joignables par la barre du bas (Aujourd'hui, À trier, Projets, Agenda), la loupe (Recherche) et le « ⋯ » de chaque onglet (Revue, Rythme, Supprimées, Réglages ; Archive et Modèles depuis Projets seulement). Captures `tel-directeur-deplacer-07…09.png`, `filtres-03.png`.

""")
info = blocs['01'].replace('### TCH-E0-01 — ', '### TCH-E0-01 [information, pas un défaut] — ')
out.append(info + '\n')
for titre, liste, g in (('Graves', graves, 'grave'), ('Moyens', moyens, 'moyen'), ('Mineurs', mineurs, 'mineur')):
    out.append('## ' + titre + '\n\n')
    for n in liste:
        out.append(bloc(n, g) + '\n')

out.append("""## Ce qui est bon et à ne pas casser

- Noter en trois touchers (tuile, +, Ajouter), curseur déjà dans le champ, « Ajoutée à Aujourd'hui · Annuler » ; à l'ordinateur « n », titre, Entrée.
- Dates en langage courant reconnues et montrées en puces avant d'ajouter : « demain 10h » → « sam. 2 janv. · 10:00 », « lundi prochain » → « lun. 4 janv. » (`tel-directeur-puce-01…03.png`, `desk-directeur-puce-01…03.png`, vérifié sans rien enregistrer) ; une date passée est signalée « Date passée. ».
- Cocher : cible de 44 px, « Faite · Annuler » ; sur une récurrente, « Faite · prochaine ven. 8 ».
- Appui long et balayage au téléphone, avec le jour écrit sur le bouton.
- Ajout hors ligne mis en attente puis bien envoyé au retour du réseau.
- Serveur en erreur : Aujourd'hui et Agenda gardent la liste en mémoire avec « Pas à jour · Réessayer ».
- Les lignes de recherche montrent le lead lié.
- « Planifier ma semaine » : toucher une tâche puis un jour, « Placée mer. 6 · Annuler ».
- Ordinateur : glisser depuis « À placer » (« Placée à 19:00 · Annuler »), fiche en panneau latéral qui laisse la liste visible.
- Supprimer demande confirmation ; « Supprimées » garde 30 jours avec « Restaurer ».
- Calendrier de l'ERP : glisser une activité ouvre « Déplacer … du 01/01 au 04/01 ? » avant d'agir (`desk-commercial-cal-02.png` ; j'ai annulé).
- Écrans vides clairs, avec l'action suivante proposée (« Colle ou dicte tes listes », « Rien à trier · Voir mes projets », « Aucun projet · Nouveau projet », « Rien ce jour-là », « Rien de supprimé »).

## À vérifier (vu, pas prouvé comme défaut)

- La liste « Assigné à » d'une activité propose `demo_portail` (`desk-directeur-assign-01.png`). Si c'est un compte client du portail, il n'a rien à y faire.
- La cloche du commercial affichait « 2 » avant et plus rien à la fin : les comptes sont partagés avec d'autres relecteurs, je n'en conclus rien.

## Pas essayé, et pourquoi

- « Mon iPhone » et les notifications poussées (plan du matin, revue du soir) : pas d'appareil réel.
- Copilote et dictée ; « Coller mes listes » (D-TCH-4) : non joués.
- Abonnement à un agenda externe : aucun agenda à brancher.
- Le module Tâches avec un autre rôle que directeur : 403, et changer un rôle était interdit.
- Partage de tâche entre personnes dans le module : il n'existe pas (D-TCH-1).
- Récurrence dans les « À faire » de l'ERP : non essayée.
- Les parcours au téléphone des « Mes activités » ont été joués avec le commercial et le technicien ; le responsable n'a été vu qu'à l'accès (téléphone) et sur ordinateur.
- Vitesse réelle : les secondes de `cout.md` sont des temps de script.

## Nettoyage

- 12 tâches d'essai du module supprimées par l'interface (recherche « essai-l5 » : « Rien pour »). Elles restent 30 jours dans « Supprimées » avec « Restaurer » ; l'historique « Derniers gestes » reste.
- Activité `essai-l5-etape0-assign` (lead Idrissi, n° 2398) supprimée ; la fiche dit « Sans prochaine action ».
- Restent : deux activités personnelles « faites » du commercial (`essai-l5-etape0-afaire-commercial` et `-2`), sans écran pour les retrouver ni les supprimer.
- Les éléments « essai-notif-… » vus à l'écran appartiennent à un autre relecteur : non touchés.
""")
open('constats.md', 'w', encoding='utf-8', newline='\n').write(''.join(out))
