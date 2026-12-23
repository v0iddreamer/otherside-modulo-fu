# Auditoria de integração e regras · ciclo 0.9.3

**Versão estável 0.9.3** · Foundry 14 · ProjectFU 5.0.1

Esta revisão acompanha o caminho de uma sessão, da viagem ao pagamento de EXP. A versão 0.9.3 incorpora as mudanças da branch `audit/0.9.3-integracao` sobre a base 0.9.2.

## O que muda na mesa

- A HUD, os poderes da Forja e a resolução da batalha consultam as mesmas condições de Crise e saída de combate. O mestre continua decidindo como encerrar a cena.
- Cada turno tem uma identificação própria, inclusive se uma elite agir duas vezes seguidas. A seleção de alvos é conferida de novo ao confirmar. Um alvo sorteado que ficou indisponível exige nova escolha.
- Duas cópias independentes da mesma ficha conservam seus próprios PV, alvos e pontos de origem das animações. A escolha manual continua mostrando os dois lados.
- O mapa reconta os votos válidos antes de mover o grupo. A mensagem de Prático informa quantos PI realmente entraram. Refazer o teste por Cartografia não paga o benefício outra vez.
- O Interlúdio e a janela de fim de sessão usam o mesmo cálculo de EXP. A gravação rejeita a mesma ficha selecionada duas vezes, participantes ausentes, NPCs e valores inconsistentes. O recibo permite retomar uma distribuição interrompida.

## Conferência das regras

LB indica a paginação impressa do Livro Básico em português. B1 indica Fabula Ultima Bestiary, vol. I, em inglês. As referências abaixo delimitam a revisão. Os testes com objetos simulados verificam o código local. A conferência do ProjectFU foi feita no código da versão 5.0.1.

| Assunto e fonte | Comportamento conferido | Limite ou decisão da mesa |
|---|---|---|
| Iniciativa e turnos · LB 61–63, 294–295 | O ProjectFU fornece o lado e os turnos restantes. A recuperação de rodada ignora derrotados e exige que os demais tenham terminado. Só o mestre ativo a executa. | Uma ficha ausente ou uma contagem incompleta impede o avanço automático do módulo. Iniciativa, turnos adicionais e efeitos de transição pertencem ao sistema. |
| Guarda e cobertura · LB 71 | A HUD bloqueia a repetição de Guarda no mesmo turno e respeita o estado existente. O sorteio corpo a corpo exclui quem tem cobertura marcada. | O ProjectFU aplica o efeito. O mestre confere quem pode cobrir, o fim da cobertura, bônus de testes opostos e situações sem marcador. O bloqueio local de clique não controla macros externas. |
| Alvos · LB 71, 201, 297, 309 | Sorteio sem reposição entre oponentes de pé. Para ataque ou magia, uma origem elegível de Provocar reserva uma vaga. O alvo anterior pode concorrer em outra ação. | A seleção manual aceita exceções. Conferir voo, alcance, restrições do texto, incapacitados e origem desconhecida de Provocar. Uma habilidade de texto livre pode incluir um ataque que o sistema não identifica. |
| Estudo e Impedimento · LB 70–71, 319 | A ficha de NPC revela dados por faixas. Com a opção revisada, 7 revela patente, espécie e máximos, 10 acrescenta traços, atributos, defesas e afinidades, 13 inclui ataques e feitiços. Cancelar a janela descarta o alvo reservado. | Controlar uma tentativa por PJ e ficha, mesmo para outra cópia, com nova oportunidade após troca de ficha. Aplicar os modificadores a critério do mestre. Em Impedimento, resolver o teste oposto da p. 71 mesmo se a janela apresentar ND 10. |
| Crise, 0 PV e conclusão · LB 33, 84–89 | A ficha determina a Crise. Sem o valor do sistema, usa-se metade dos PV máximos arredondada para baixo. Com 51 PV, o limiar padrão é 25. A 0 PV, a HUD prioriza a saída de combate. Queda simultânea mantém o desfecho em aberto. | Conferir rendição, sacrifício, fuga, objetivos, Ultima e mudança de fase antes de concluir. |
| Encontros · LB 293–295 | O maior nível entre PJs define a referência. Abaixo dele a ameaça é muito fraca, até +5 é apropriada, de +6 a +10 é significativa e acima disso é excessiva. O orçamento em soldados é separado. | Incluir à parte aliados que tenham turno próprio. A equivalência numérica não garante equilíbrio diante de sinergias, recursos gastos ou objetivos especiais. |
| Viagem e perigos · LB 92–93, 106–109, 177 e B1 28 | Maior ameaça do trecho diário, descoberta com 1 antes dos modificadores e perigo a partir de 6. Dano fraco, forte e intenso de 10/30/40, a partir do nível 20 de 20/40/60 e a partir do 40 de 30/50/80. A afinidade afeta os PV efetivamente perdidos ou recuperados. | A escala do mapa é configurável. A votação é uma ferramenta do módulo. O mestre define consequências e seleciona os envolvidos. |
| Forja · B1 28, 32–33, 36–37, 49, 55–66 | Conferência por amostra das funções e poderes implementados. Emboscada usa a primeira rodada. Caçador verifica Crise do alvo. Isca considera a paridade do teste corpo a corpo mesmo no erro e usa RA zero. A ação forte restringe o turno seguinte. | Conferir reações sem mensagem de dano, escolhas de chefe e rolagens externas à HUD. Consulte a [matriz de poderes](REGRAS.md#forja-de-criaturas-em-combate) e os [limites da Forja](FORJA.md). |
| Descanso e EXP · LB 33, 90–91, 226–227 | Descanso e cobrança têm registro de progresso. Cada participante recebe 5 + Ultima gastos pelos vilões + parte inteira dos Fabula gastos pelo grupo divididos entre os PJs participantes. Com 3 PJs, 5 Fabula e 2 Ultima, cada um recebe 8 EXP. | Rever os gastos antes de confirmar. Uma edição manual no saldo pode imitar um gasto. A subida de nível é feita na ficha, observando o limite de uma por sessão e o excedente. |

## Como identificar divergências no mundo

Execute `game.modules.get('otherside-combat-v2').api.diagnose()` na instalação de trabalho. A seção **Regras** emite avisos se a opção de Estudo revisada estiver desligada ou se o multiplicador de Crise diferir de 0,5. A configuração alternativa de Estudo usa 10/13/16. O módulo mantém os valores do mundo e não altera preferências do ProjectFU.

## Evidência reproduzível

- `npm ci` e `npm run check` conferem o manifesto, os módulos, as configurações, os testes e a análise estática.
- [Casos de fronteira](../tools/audit.test.mjs) cobrem turnos, alvos, Guarda, Crise, ameaça, EXP, voto e diagnóstico.
- [Fluxo integrado](../tools/forge-roster.test.mjs) força 6 em d8, gera um rato de veneno, abre a espera em arena separada, libera a batalha, aplica perda de PV na cópia, volta ao mapa, descansa e tenta pagar EXP duas vezes. O teste simula o Foundry, a liberação e a perda de PV. A rolagem nativa de ataque precisa ser observada no sistema real.
- [Retomada de pagamentos e descanso](../tools/resume.test.mjs), [poderes](../tools/powers.test.mjs), [automações](../tools/forge-automation.test.mjs) e [impacto do Azure](../tools/azure-bridge.test.mjs) exercitam os respectivos pontos de integração.
- O [ensaio em Chromium](../prototype/hud-2/verify-combat.cjs) usa o ambiente simulado com `FIXES=1`, `HORIZON=1`, `ORIGINAL=1` e `REVIEW=1`, uma opção por execução. A revisão cobre as HUDs em 1366 e 1920 pixels, com e sem barra lateral de 310 pixels.

Consulte as [pendências priorizadas](PENDENCIAS-REGRAS.md) para os próximos testes em mesa. Esta auditoria não certifica o catálogo completo, suplementos, macros externas ou comportamento em rede.
