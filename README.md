# Daily Mood

Un petit journal d'humeur à remplir chaque soir, pour repérer ce qui rend les journées meilleures ou moins bonnes.

## Ce que fait l'application

- **Ce soir** : l'humeur sur 5 étoiles, puis chaque facteur de 0 à 3 étoiles (sommeil, énergie, alcool, stress, alimentation, météo, maladie, activité physique, vie sociale, réseaux sociaux) et le type de journée. Les jours oubliés se rattrapent à tout moment.
- **Analyse** : les facteurs qui font monter ou baisser l'humeur, la courbe des dernières semaines et les séries de jours d'affilée.
- **Année** : la moyenne par mois et une case colorée par jour.

## Utilisation

Tout tient dans un seul fichier, `index.html`, sans installation ni serveur : il suffit de l'ouvrir dans un navigateur.

## Données

Ce dépôt ne contient que le code. Par défaut, les notes saisies restent dans le navigateur de l'appareil utilisé (stockage local). Les chiffres affichés avant la première saisie sont des exemples inventés.

Le bloc **Mes données** (onglet Année) permet de copier ses notes et de les importer ailleurs.

## Synchronisation entre appareils (facultatif)

Le dossier `worker/` contient un petit serveur pour Cloudflare Workers. Une fois déployé dans votre propre compte, il conserve vos notes et les renvoie à chaque appareil relié.

1. Dans Cloudflare, créez un espace KV, par exemple `daily-mood`.
2. Créez un Worker et remplacez son code par celui de `worker/worker.js`.
3. Dans les réglages du Worker, ajoutez une liaison KV nommée `DAILY_MOOD` vers cet espace.
4. Ajoutez un secret nommé `SECRET` : un code de 16 caractères ou plus, que vous choisissez.
5. Déployez, puis ouvrez l'adresse du Worker : elle doit afficher « serveur de synchronisation en ligne ».
6. Dans l'application, onglet Année, bloc **Synchronisation** : saisissez l'adresse du Worker et le code.

Le serveur n'accepte par défaut que les appels venant de `https://wassupprod.github.io`. Pour une autre adresse, ajoutez une variable `ALLOWED_ORIGINS` (adresses séparées par des virgules).

Une corrélation n'est pas une preuve : comptez trois à quatre semaines de notes avant de vous fier aux tendances.
