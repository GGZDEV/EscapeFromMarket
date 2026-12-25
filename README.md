# Escape From Market

Un caddie, un hypermarché géant, aucune intention de payer. Remplis ton panier, bats-toi pour les trois objets rares de la partie, évite les vigiles et sors avant la fermeture.

Jeu 3D dans le navigateur, sans compilation : Three.js 0.170 et modules JavaScript.

## Lancer le jeu

```sh
npm start
```

Puis ouvre http://localhost:8000. Il faut Python 3 et une connexion : Three.js et les polices viennent d'un CDN. Ouvrir `index.html` directement ne marche pas, il faut passer par le serveur.

## Mise en production

https://escapefrommarket.ggz.ovh, publié par Deployer (identifiant `escapefrommarket`) avec `deploy/application.json`, `compose.yaml` et `Dockerfile` : nginx sert `site/` sur `192.168.1.236:3600`.

Le jeu n'a ni serveur applicatif, ni base, ni secret : aucun volume à sauvegarder, les records restent dans le navigateur.

Pour essayer l'image sans toucher à la production :

```sh
APP_PORT=3601 APP_IMAGE=escapefrommarket:essai docker-compose -p essai-efm up -d --build
docker-compose -p essai-efm down --rmi all
```

## Commandes

| Action | Clavier | Manette |
| --- | --- | --- |
| Déplacement | ZQSD ou flèches | Stick gauche, gâchettes |
| Saut | Espace | A |
| Dash | E | X ou LB |
| Drift | Maj | B ou RB |
| Pause | Échap ou P | |

Sur téléphone, le caddie avance tout seul : le pouce gauche tourne, vers le bas il freine.

## Organisation

| Dossier | Contenu |
| --- | --- |
| `site/` | Le jeu, prêt à héberger tel quel |
| `site/js/game.js` | Règles, conduite, rivaux, vigiles, interface |
| `site/js/crowd.js` | Clients et ruées |
| `site/js/world.js`, `models.js`, `assets.js` | Magasin, caddies et produits, chargement et éclairage |
| `site/js/fx.js`, `audio.js` | Effets et sons |
| `site/a/` | Modèles, textures et lumière précalculée |
| `build/` | Scripts Blender (Python) qui génèrent `site/a/` |
| `tests/` | Parties simulées et captures (Playwright) |

## Régénérer les décors

À lancer depuis la racine, avec `npm install` et `pip install bpy numpy pillow opencv-python-headless fonttools brotli` :

```sh
python3 build/world.py          # magasin et objets
ONLY=f python3 build/bake.py    # lumière du sol, environ 10 min
ONLY=p python3 build/bake.py    # lumière ambiante
```

`build/people.py` a aussi besoin des avatars Microsoft Rocketbox dans `/tmp/rb/Assets/`. Ils ne sont pas inclus.

## Tests

```sh
npm install && pip install playwright && playwright install chromium
python3 tests/commandes.py   # touches et demi-tour
python3 tests/parties.py     # trois parties complètes
python3 tests/sorties.py     # efficacité des vigiles à chaque sortie
```

## Crédits

Personnages : Microsoft Rocketbox, licence MIT (`site/a/ROCKETBOX-LICENSE.txt`).
