# Brief du vérificateur adverse — Chantiers L5, lot 3 (24/12/2026)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

Tu es un vérificateur NEUF, en LECTURE SEULE : tu ne modifies aucun fichier du produit, tu ne lances ni docker ni base de
test, tu ne fais aucun `git checkout`, `merge`, `fetch` ni `push` (d'autres agents lisent le même dossier). Tu écris UN
seul fichier : celui que ta mission nomme, dans `docs/audits/l5-chantiers/lot3/critique/`.

## Ce que tu lis
- Le dépôt tel qu'il est sur disque (branche `dev-l5-chantiers-lot3`). Le diff du lot : `git diff origin/main...HEAD -- <chemins>`.
- Les décisions de Reda : `docs/audits/l5-chantiers/lot3/DECISIONS-2312.md`. Les tâches : `lot3/TACHES.md` ; le texte complet
  d'une tâche : `grep -n "ACHT15xx —" docs/plans/PLAN_AUDIT_CHANTIERS.md docs/plans/PLAN_AUDIT_TRANSVERSE.md`.
- Le rapport du constructeur (`lot3/rapports/<lot>.md`) est une DÉCLARATION, pas une preuve : vérifie-la contre le code.

## Règles de la maison à tenir (toute violation = constat de correction)
- Multi-société : toute lecture et écriture filtrée par la société de l'utilisateur ; `company` jamais lue du corps de la requête.
- Entre applications métier (crm, ventes, stock, installations, sav) : jamais d'import de `models`/`views` d'une autre ;
  on passe par ses `selectors.py` / `services.py`.
- Aucun montant visible sans le droit ; AUCUN prix d'achat (`prix_achat`, coût, marge) dans une réponse lue par un écran
  d'équipe ou une page publique. Page publique : aucune donnée de prix, aucun nom de famille d'un employé hors décision.
- D-CHL5-18, 19, 20 ne se défont pas ; le Technicien coche et relève, il ne modifie ni n'émet. Le Directeur n'est jamais
  bloqué par un gel de statut (`core/passe_outre.py`, seule source), mais une règle qui n'est PAS un gel de statut tient pour lui aussi.
- Un chiffre sans donnée dit « à renseigner » ; rien n'est supprimé en base (retrait marqué) ; aucun envoi automatique vers un client.
- `test_gel_l5_chantiers.py` et `test_regime.py` non modifiés ; les 48 comportements figés tiennent
  (`docs/audits/l5-chantiers/` : cherche le fichier qui les liste).
- Numéros de référence : jamais `count()+1`. Étapes du pipeline commercial : jamais en dur (`STAGES.py`).

## Ce que tu rends
Seulement des constats de CORRECTION (un comportement faux, une règle violée, une tâche déclarée faite qui ne l'est pas, un
test qui ne prouve pas ce qu'il dit, une fuite de droit ou de société). Le style, le durcissement défensif et les cas
hypothétiques vont dans une section « OPTIONNEL » à part. Pour chaque constat : gravité (bloquant / sérieux / mineur),
`fichier:ligne`, ce que le code fait, ce qu'il devrait faire et d'après quelle décision ou tâche, et le scénario concret
qui le déclenche (entrées → sortie fausse). Un constat que tu n'as pas pu confirmer dans le code est marqué « à confirmer ».
Dis aussi ce que tu n'as PAS regardé. Au plus 70 appels d'outil ; rapport final de 12 à 25 lignes, le reste dans ton fichier.
