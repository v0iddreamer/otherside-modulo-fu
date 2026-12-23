# HUD Cartografia · validação no Foundry 14

## Conferir a atualização

Em **Configuração → Módulos adicionais**, confira o cartão e a versão instalada antes de atualizar.

- **OtherSide Combat V2** (`otherside-combat-v2`) consulta o [manifesto estável](https://github.com/v0iddreamer/otherside-combat-v2/releases/latest/download/module.json). A versão 0.2.0 inclui Cartografia. Se o endereço ainda devolver 0.1.0, confira o [manifesto da versão 0.2.0](https://github.com/v0iddreamer/otherside-combat-v2/releases/download/v0.2.0/module.json).
- **Prévia HUD** (`otherside-combat-v2-preview`) consulta o [manifesto de prévia](https://raw.githubusercontent.com/v0iddreamer/otherside-combat-v2/hud-2-preview/foundry-preview/module.json).
- O módulo original usa `otherside-combat`. Cada ID mantém seus próprios dados. Atualizar um cartão não atualiza os demais. Ative apenas um por mundo.

## Como testar sem tocar no mundo principal

1. Use uma cópia de teste dos dados/mundo no **Foundry 14 + ProjectFU 5**. Mantenha backup.
2. Extraia a pasta `otherside-combat-v2` do ZIP na pasta `Data/modules` da instalação de teste, sem mesclar arquivos com uma cópia anterior. Não substitua a instalação que usa normalmente.
3. Reinicie o Foundry. No mundo de teste, ative **OtherSide Combat V2** e mantenha o OtherSide original desativado nesse mundo. Os dois não devem rodar juntos.
4. Em **Configurações do módulo**, escolha **Estilo da HUD → Cartografia** na V2 0.2.0. A opção é por cliente. Uma escolha anterior pode continuar ativa. Voltar a **HUD clássica** desfaz apenas a mudança visual.
5. Abra um combate. Confira rodada e lado da vez. Faça uma ação com pelo menos dois alvos se já tiver uma cena pronta; confira se o painel está legível, se **Ver no chat** abre o chat e se voltar à HUD clássica preserva o tema anterior. Se algo falhar, mande o sintoma e uma captura, sem precisar coletar log.

## Evidência e limites

- `npm run check` passou, incluindo três testes da seleção de tema e da faixa real do Shell.
- A checagem de navegador carregou Shell e Results reais com um ambiente Foundry simulado. Cobriu 12 combinações de resolução, chat e papel, lista longa, botão Ver no chat, fechamento, retorno à HUD clássica e perfil de transmissão.
- Não é release pública nem atualização da versão instalada. Não houve validação numa mesa real; ainda faltam a migração dos demais componentes e os testes das ações e da sincronização dentro do Foundry.

Para repetir a checagem visual automatizada com Playwright e Chromium:
`node prototype/hud-2/verify-foundry-shell.cjs`. Opcionalmente informe
`PLAYWRIGHT_MODULE` e `CHROMIUM_PATH` para usar instalações locais.

## Prévia 0.1.0-preview.2: Exploração

A prévia anterior só aplicava o tema ao Combate. Com Sinal partido ativo, a nova
Exploração mostra a cena e o período na faixa superior, um cartão de terreno e
teste à esquerda, e controles de **Viagem** e **Mapa** em grupos separados à
direita. Os botões longos quebram a linha sem recorte. A seleção da rota, as
regras de viagem, os dados e a exibição de controles por papel continuam iguais.

Em um mundo de teste onde a prévia já está instalada, use **Atualizar** no cartão
de **OtherSide Combat V2 — Prévia HUD**. O endereço do manifesto não muda.
Abra a Exploração com a barra lateral aberta: **Avançar período** e
**Ver como jogador** devem caber inteiros. Com a HUD clássica selecionada, a
aparência anterior é mantida.

A verificação no navegador usa Shell e CSS reais com Foundry simulado. Testa
seis combinações de largura/barra lateral em Exploração e preserva os doze
cenários de Combate. Ainda não substitui validação no mundo do usuário.

## Regressão da versão 0.4.0

Em **Ajustes → Personalizar → Estilo da HUD**, escolha **Cartografia** e salve. Confirme que a opção persiste ao reabrir o painel. A preferência é local.

O teste `CHROMIUM_PATH=/usr/bin/chromium node prototype/hud-2/verify-foundry-shell.cjs` usa Playwright com Foundry simulado. Exercita o interlúdio com cinco heróis, retratos ausentes, permissões, controles de perigo, a escolha de estilo e o cut-in de um herói. Usa uma montagem de três aliados para verificar o espaçamento e 32 linhas de resultado para forçar rolagem.

Na mesa, validar ainda o ciclo completo viagem → perigo → combate → interlúdio, incluindo chat do ProjectFU, atividade e laços de um jogador, imagens reais, movimento de tokens, permissões de aplicação e distribuição de experiência em cópia do mundo. Conferir também masmorra, NPC e assentamento com dados da campanha.
