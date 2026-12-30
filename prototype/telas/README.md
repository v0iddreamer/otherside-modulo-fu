# Conferências de tela

Um Foundry mínimo e fictício, aberto no Chromium pelo Playwright. Nada aqui vai para o zip nem substitui um teste no Foundry de verdade.

```
NODE_PATH=$(npm root -g) node prototype/telas/verify-leque.cjs [trecho do nome]
```

- `leque-mesa.cjs`: a mesa simulada (heróis, criaturas, viagem, descanso, masmorra, conversa e Forja) que as outras usam.
- `verify-leque.cjs`: encaixe das peças nas cinco artes, papéis, sigilo, resultado, Aparência, cut-ins e retratos do OBS.
- `verify-menus.cjs`: menus que não se cobrem e que o mestre move.
- `verify-conversa.cjs`: cena de conversa com NPCs.
- `verify-loja.cjs`: loja do NPC, do estoque à compra, venda e desfazer.
- `verify-protect.cjs`: Proteger, efeito depois do dano e Guarda com cobertura.
- `verify-efeitos.cjs`: efeitos do texto do chat no painel, com escolha de quem recebe.
- `verify-classes.cjs [pasta] [filtro]`: características de classe, da lista de HABILIDADE até o efeito aplicado (`STYLE=pixel` troca o estilo).
- `verify-custo.cjs`: gastar recurso no painel, para o jogador e para o mestre.
- `verify-oportunidade.cjs`: oportunidade do crítico e da falha crítica.
- `verify-iniciativa.cjs`: teste de Iniciativa, do líder ao resultado, em cada papel.
- `verify-resumo.cjs`: resumo das rodadas, sigilo e encaixe acima do grupo.
- `verify-floor.cjs`: pisos e cenários de batalha.

`ART=pasta` usa artes de exemplo de fora do módulo.
