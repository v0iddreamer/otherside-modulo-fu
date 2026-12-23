# Laboratório da HUD 2.0

Abra `index.html` no navegador. Não há dependências externas nem necessidade de iniciar o Foundry.

- Troque o **tema** sem mudar a posição dos componentes.
- Compare as perspectivas de **jogador**, **mestre** e **transmissão**.
- Em **Combate**, abra Atacar e selecione o alvo. Escape ou Voltar retornam aos comandos.
- Em **Exploração** e **Interlúdio**, o jogador pode simular voto e preparação do descanso.
- Ative **Simular chat** e use a **escala** para verificar o espaço restante.

Tudo é fictício. Nenhum controle altera atores, cenas, regras ou dados da mesa. O protótipo não faz parte do manifesto nem do ZIP de instalação.

## Checagem do laboratório

Com Playwright e Chromium disponíveis: `node prototype/hud-2/verify.cjs`.
`PLAYWRIGHT_MODULE` e `CHROMIUM_PATH` permitem apontar para instalações locais,
sem mudar as dependências do módulo. A suíte cobre as duas resoluções de desktop,
três escalas, três contextos, três papéis, presença/ausência do chat, um viewport
móvel e os fluxos simulados. A inspeção não substitui um teste no Foundry.
