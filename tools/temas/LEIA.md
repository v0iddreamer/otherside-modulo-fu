# Geradores das texturas

Rodar de dentro desta pasta, com Python 3, numpy, scipy e Pillow. A mesa nunca roda isto: só usa as imagens prontas de `styles/leque/`.

- `tinta.py` e depois `tinta-pecas.py [seca aquarela giz spray]`: Pinceladas (`tinta-*.webp`). `tinta.py` grava as peças da tinta seca em `t/`.
- `manga.py` e depois `manga-grandes.py`: Olhar, variação Mangá (`manga-*.svg`).
- `colagem.py`: Creme, Caderno e Jornal (`creme-*.svg`, `caderno-*.svg`, `jornal-*.svg`).
- `noite-branca.py`: Terror, variação Noite Branca (`terror-branca-*.webp`). Precisa das duas fotos do Open Images em `fotos/`, com o código no começo do nome: 7c22b71cb35fa07b e a380a6252de777fd (créditos no README).
