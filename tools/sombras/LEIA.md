# Como as sombras são feitas

Fora do módulo publicado. Trabalha em `/tmp/mh`, com `makehuman-master/` (CC0) dentro.

1. `CABECA=giro,queda POSE=0,giro SOL=40,0,40 python base.py homem q/homem-l.png 8` faz a luz; o mesmo com `q/homem-id.png 6 id` separa pele e roupa. Precisa do pacote `bpy`.
2. `python figuras.py` desenha as figuras em `r/L-<nome>.png` e diz a altura dos olhos e do topo, que vão em `figuras.mjs`.
