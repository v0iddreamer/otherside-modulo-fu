# Forja de Criaturas

Escreva uma frase e receba um monstro pronto para o combate. Tudo é calculado no próprio Foundry, sem inteligência artificial, sem conta e sem internet.

## Criar

1. No menu do mestre, abra **Mesa → Forja de Criaturas**, ou use **Criar monstro** dentro do Preparar combate, no painel da arena ou na proposta de encontro da viagem.
2. Escreva o que a criatura é e o que ela faz. Exemplo: *cozinheiro louco que joga panelas quentes*. Se quiser, inclua "elite", "chefe", "vilão menor", o nível, o elemento ou "com aliados".
3. A Forja mostra três versões prontas, cada uma com um papel diferente na luta. Escolha uma.
4. Use **Colocar no combate** (há uma arena aberta), **Preparar combate com ela** (não há) ou **Só salvar a ficha**. As fichas ficam na pasta **OtherSide · Forja**.

O nível sugerido é o primeiro da tabela dentro da faixa do grupo, do nível dele até cinco acima (Livro Básico, p. 294).

**Palavra desconhecida.** A Forja diz quais palavras não entendeu e pergunta o que significam. A resposta vale para as próximas criaturas do mundo. Escolher "é só enfeite" ignora a palavra.

**Condições.** Cada ataque e feitiço da mesma criatura traz uma condição diferente. A que você pediu vem primeiro.

**O que não cabe.** Cada função e patente tem um número de escolhas. Quando um pedido fica de fora, a ficha mostra qual foi, em **Não coube na ficha**.

## Ajustar

Tudo é opcional, ao lado da ficha:

- **Quem ela é**: nome, espécie, função, patente, vilão, nível, elementos, arma e se luta sozinha ou com aliados.
- **O que ela faz**: os mesmos pedidos da frase, em botões. Botão tracejado não cabe junto com o resto.
- **Habilidades à mão**: escolhas de função e de espécie, 42 feitiços, 40 habilidades de chefe e 8 desvantagens.
- **Sorteio em viagem**: inclui a criatura na lista de um lugar ou de um tema.
- **Escolher outra arte**: a [biblioteca de arte](ORACULO.md) sugere imagens das coleções instaladas.

Para mudar depois, clique com o botão direito no NPC e use **Ajustar na Forja · OtherSide**. **Atualizar esta ficha** regrava só o que a Forja criou e mantém os itens que você acrescentou. Em um NPC feito fora da Forja, a mesma opção cria uma cópia em outro nível (Bestiário I, pp. 80–83).

## No combate

A HUD sugere a próxima ação da criatura, seguindo a rotina da ficha: pula o que ela não consegue pagar e reserva o começo ou o fim da rodada quando a habilidade de chefe pede. O mestre decide se segue.

Parte dos poderes acontece sozinha e parte é lembrete para o mestre. Veja a lista em [Regras](REGRAS.md#forja-de-criaturas-em-combate).

## De onde vêm as regras

- **Bestiário I, pp. 24–73**: criação rápida, com seis funções, oito espécies, níveis 5 a 60, soldado, elite e campeão, habilidades de chefe e desvantagens.
- **Livro Básico, pp. 293–311**: orçamento do encontro, espécies, vilões e Pontos de Ultima. A p. 300 pede que todo chefe seja pelo menos Vilão menor; a Forja avisa e oferece a troca.

Os textos da ficha são resumos escritos para o módulo. `tools/forja.test.mjs` sorteia 4.000 criaturas a cada conferência e compara números e limites com as tabelas do livro. `tools/forja-ficha.test.mjs` confere se o ProjectFU chega aos mesmos números a partir da ficha gravada.

## Limites

- Uma criatura por frase. A leitura é por palavras e classes de palavras, então ironia e frases muito longas podem precisar de ajuste.
- O Foundry real, com vários jogadores conectados, continua sendo a prova final de cada versão.
- Fichas criadas pela Forja antiga continuam funcionando, com os mesmos poderes. Ao abrir uma delas na Forja nova, a opção é mudar o nível em uma cópia.

## Créditos

O vocabulário usa classes de palavras do [OpenWordnet-PT](https://github.com/own-pt/openWordnet-PT), sob licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.pt-br), construído a partir do [Princeton WordNet 3.0](https://wordnet.princeton.edu/license-and-commercial-use). O módulo leva só listas de substantivos por classe, em `scripts/features/forge/vocabulario.mjs`, sem as definições.
