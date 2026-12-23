# Oráculo da Forja · OtherSide V2

Na preparação do combate, abra **Forja → Nova criatura → Oráculo · descrever criatura**. O mestre pode testar com **Usar exemplo** ou escrever uma descrição curta.

> Um cavaleiro morto-vivo que protege ruínas congeladas. Usa ataques de gelo. Chefe para quatro heróis de nível 6, agressivo em Crise.

1. Use **Gerar proposta**. O Oráculo interpreta palavras-chave em português e monta um rascunho de Criação rápida. O exemplo sugere uma Sentinela de nível 10, o patamar seguinte ao nível 6 do grupo. Confira a ameaça no encontro.
2. Leia as pistas e os avisos. Revise as escolhas sugeridas, inclusive as que você deixou em aberto. O termo “chefe” sozinho não concede Pontos Ultima. Restrições e frases ambíguas podem exigir ajustes manuais.
3. Confira os quatro traços, poderes, ataques e arte. A proposta preserva o retrato, o tema e o lugar. **Restaurar rascunho anterior** desfaz a última proposta enquanto ela estiver disponível.
4. Use **Criar ficha** depois da revisão. A inclusão nas listas de encontros é opcional.

## Criaturas e ambientes

O catálogo tem 123 perfis nas oito espécies da Forja, com nomes alternativos em português e alguns termos em inglês. As associações entre criatura, função, golpes e ambiente são sugestões do módulo. A Criação rápida continua calculando os valores e verificando o orçamento de poderes.

| Texto para testar | O que conferir |
|---|---|
| Dragão de gelo vulnerável a fogo, elite | Dano de gelo e vulnerabilidade a fogo. O filtro restrito pode deixar as sugestões vazias. |
| Aranha gigante venenosa | Sabotador com Envenenado. O tamanho não força a função Brutamontes. |
| Xamã orc que conjura Barreira | Suporte com Barreira. As imagens dependem das coleções ativas. |
| Golem de ferro vulnerável a veneno | A imunidade obrigatória da espécie é mantida. O pedido incompatível aparece como aviso. |
| Criatura de um lugar frio e esquecido | Gere novamente para percorrer os perfis de inverno. |
| Criatura do mar | As propostas incluem sereia, kraken, tubarão e outras criaturas marinhas. |

Para um pedido genérico, o Oráculo usa o ambiente descrito, depois o tema selecionado e, por fim, o lugar do encontro. Um pedido específico como “lobo” mantém a criatura. O texto não altera a opção de publicar nas listas de encontro. O gerador é local e interpreta palavras-chave. Frases ambíguas, negações e pedidos com várias criaturas podem precisar de revisão.

## Biblioteca visual

Em **Forja → Gerenciar coleções** ou **Configurações do módulo → Forja · Biblioteca visual**, clique em **Salvar e conferir pastas**. O mestre também pode usar esse botão para atualizar a lista depois de copiar novas artes.

O caminho padrão é `otherside-art`, relativo à pasta Data do Foundry. O mestre pode guardar as coleções originais descompactadas nesta estrutura. Todas são opcionais.

```text
Data/otherside-art/
  Azure/
    beasts/
    ...
  Aekashics Librarium Static Battlers/
    Sideview Batch Battlers/
    Frontview Batch Battlers/
  Tyler Favorites Pack/
    1st 50/
      420 MV Large/
      Faces/Individual/
      Raw Full Resolution/
    ...
```

O Azure ativo fornece 253 caminhos de arte conferidos na versão de referência, sem depender do Sequencer. Se um caminho não existir na sua versão, confira a prévia e prefira a coleção local. O leitor reconhece também a cópia em `Azure/tokens/`. A busca particular aceita uma pasta adicional com até 100 diretórios, incluindo a própria pasta. Use arquivos locais aos quais os jogadores tenham acesso. Mantenha os caminhos estáveis após salvar fichas.

Com os três acervos da auditoria, são **904 opções** com a coleção CC0 desligada. As 253 entradas do Azure vêm primeiro. Outras 621 vêm do Librarium e 30 do Tyler Warren. A leitura agrupa originais pelo nome do arquivo nas coleções conhecidas. As verificações SHA-256 foram feitas na auditoria. Renomear ou substituir os originais pode afetar o agrupamento. Não há análise visual automática, geração de imagens nem consulta ao Drive durante a sessão.

### Escolher uma proposta

- **Descrição**. Digite “Lobo de gelo” e use **Gerar proposta**. A escolha da arte é opcional e os caminhos atuais ficam preservados.
- **Ambiente**. Escolha **Frio** e use **Gerar pelo ambiente**. Repita para percorrer os perfis disponíveis. Quando faltarem perfis locais compatíveis, o Oráculo tenta a tabela de ambientes. Isso não publica a ficha em encontros.
- **Imagem**. Abra **Explorar coleção**, escolha uma miniatura e confira o conceito editável. Se faltar uma sugestão, descreva a criatura. Use **Gerar proposta com esta arte** para passar pelo mesmo cálculo da Forja. **Aplicar arte** altera apenas os campos visuais.
- **Desfazer**. A última troca de arte pode ser desfeita no rascunho. A opção de restaurar a proposta anterior também recupera os três caminhos.

**Preferir o tema** prioriza o ambiente. **Restrita ao tema** exige correspondência com o ambiente selecionado para sugerir imagens. **Livre** ignora o ambiente. O mestre pode habilitar combinações de coleções e sempre pode mudar os filtros na busca manual.

### Token, retrato e apresentação

O conjunto do Librarium usa a lateral no mapa e a frontal na ficha e na apresentação, quando disponível. O de Tyler Warren usa a versão de batalha, com rosto separado para a ficha. Para usar um original em alta resolução, selecione **Só apresentação** e depois **Original**. O tamanho mostrado é o do arquivo da prévia. Confira o resultado no cenário antes de salvar.

Os caminhos de token e apresentação podem ser definidos separadamente em **Caminhos de arte**. Quando vazios, seguem o retrato. As fichas já salvas não são migradas. A duplicação de NPCs externos continua usando a adaptação da ficha original.

### Autoria e licenças

- [Ækashics](https://www.akashics.moe/) · [Librarium Ultrapack](https://aekashics.itch.io/aekashics-librarium-librarium-static-batch-megapack). Mantenha o crédito e o link do artista.
- [Tyler Warren](https://tylerjwarren.itch.io/free-tyler-warren-rpg-battlers-favorites-30) · Favorites Pack.
- [Azure Fabula Compendia](https://github.com/Azurelol/fu-azure-compendia) · caminhos de referência para o acervo de Ækashics.

O módulo referencia os arquivos do mestre e do Azure. O download do OtherSide não contém as ilustrações desses pacotes. Observe os termos de cada distribuição.

### Coleção opcional em pixel art

Os 164 sprites CC0 de 32 × 32 px continuam disponíveis para as fichas anteriores. Habilite **Pixel art CC0** em **Gerenciar coleções** para incluí-los na busca e nas sugestões.

Os PNGs vêm do pacote **Dungeon Crawl Stone Soup Full**, publicado no OpenGameArt pela comunidade de artistas de RL Tiles, Crawl e Dungeon Crawl Stone Soup. A seleção usa os arquivos originais de 2017, sem geração de imagens por IA. O módulo inclui as imagens localmente. A galeria dispensa API, conta e conexão com o acervo durante a sessão.

- [Página do acervo](https://opengameart.org/content/dungeon-crawl-32x32-tiles) e [coleção suplementar](https://opengameart.org/content/dungeon-crawl-32x32-tiles-supplemental)
- [Créditos e origem de cada imagem](../styles/creatures-cc0/CREDITS.txt)
- [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br)

O pacote traz a dedicação CC0, que permite copiar, adaptar e redistribuir as obras sem atribuição obrigatória, inclusive em uso comercial, nos limites da legislação aplicável. A licença se refere às artes desse pacote. Outros arquivos do OpenGameArt e artes próprias têm condições independentes.

## Como comparar duas propostas

Com função e patente livres, experimente “lobo normal” e depois “lobo chefe de matilha”. A primeira proposta usa Caçador Soldado com Mordida, Emboscada e Isca. A segunda sugere Sentinela Campeão com Mordida Imobilizadora, Investida Alfa e aura. São escolhas editáveis de criação. Se o chefe lutar acompanhado, ajuste a equivalência em soldados. O nome de chefe por si só não dá Pontos Ultima.

Para pedir dois ataques a um Caçador, experimente “lobo caçador com dois ataques”. O ataque forte usa uma escolha de poder e impede ações e ataques livres até o fim do turno seguinte após o uso. A HUD aplica a restrição a criaturas da Forja. Confira ações disparadas diretamente pela ficha ou por macros. A opção **Adicionar ataque básico** fica no método **Livro Básico**. Gerar uma nova proposta pelo Oráculo volta à Criação rápida.

## Variações e exemplos de teste

Clique em **Gerar proposta** mais de uma vez na mesma janela. Uma função em aberto permite alternar perfis. Com a função definida, o Oráculo varia escolhas livres compatíveis, como afinidades secundárias e poderes. As possibilidades são finitas. Os números continuam vindo da Criação rápida. O Oráculo interpreta palavras-chave locais e não executa instruções livres como efeitos de ficha.

- **Soldado** alterna sentinela, caçador, brutamontes e mago sem promover a patente. Se houver espécie explícita, como em “rato soldado”, ela prevalece.
- **Fogo** sugere um elemental. Confira a afinidade e o tipo de dano na ficha. O mago recebe Ignis.
- **Rato de veneno** sugere uma fera sabotadora e aplica Envenenado ao acertar o ataque normal.
- **Gosma furtiva que derrete equipamentos e congela inimigos** usa gelo e Lento no ataque normal. O ataque forte corrosivo usa veneno quando disponível. A perda de equipamento fica a critério da mesa.

## Importação manual opcional

Em **Usar ChatGPT manualmente**, clique em **Copiar prompt**. Confira o texto antes de compartilhá-lo. Ele inclui a descrição e contexto do encontro. Se desejar, envie o texto ao ChatGPT, cole a resposta em **Resposta JSON** e use **Validar e importar**. O módulo não envia dados automaticamente e dispensa API e Ollama.

Exemplo para testar diretamente no campo de resposta com as escolhas livres

```json
{"name":"Vigia","traits":["frio","leal","solitário","antigo"],"role":"sentinel","species":"construct","rank":"elite","level":10,"damage":"ice","attack":"Lança","skills":["multi"]}
```

A Forja calcula os valores da ficha. Se a resposta incluir um campo como `hp` ou uma habilidade desconhecida, corrija a resposta antes de importar.

## Limites

Uma criatura por vez. O catálogo é parcial. O texto livre serve para sugerir escolhas e não cria efeitos mecânicos. Consulte [métodos, referências e limites da Forja](FORJA.md) para revisar a ficha antes da sessão.

## Testes com descrições de campanha

- “Lobo alfa” sugere Elite. Com a função Caçador fixada, o Oráculo tenta comprar o ataque forte antes dos demais poderes.
- “Alquimista enlouquecido, sacrificou a vila pela pedra filosofal, vilão menor, usa poções para atacar” sugere Humanoide Sabotador e preserva a classificação de Vilão. Os frascos usam ataques à distância. A pedra filosofal é uma motivação.
- “Cavaleiro morto vivo, guarda o cemitério e vê todos como seu carrasco, magia de sombra e veneno” sugere uma Sentinela com ataques de trevas e veneno. Confira os avisos se precisar de feitiços.
- Gere “robô” duas vezes no mesmo rascunho para variar nomes e ataques. Os repertórios locais são finitos.

Consulte as [automações e limitações](FORJA.md#automação-de-combate).

## 0.9.6 · Intenção e limites

O Oráculo local usa palavras-chave e regras. Uma função explícita tem prioridade sobre a sugerida por uma ação. Uma escolha fixada no formulário continua prevalecendo. A ficha discrimina alguns pedidos sem efeito automático. A ausência de um aviso não garante que todo o texto foi interpretado.

- “Fera que impede a cura, nível 20” prioriza Sabotador e o ataque forte que bloqueia a recuperação de PV.
- “Humanoide que contra-ataca, nível 20” prioriza Caçador e Isca. Confira as condições da reação.
- “Mago de fogo e gelo, nível 40” pode aprender Ignis e Glacies juntos. A lista inicial e o repertório adicional têm opções diferentes. Em cada lista, optar por um único feitiço concede 10 PM em vez do segundo feitiço. Alguns feitiços exigem nível 30 (Bestiário I, pp. 40–41).
- “Vilão maior” define a categoria narrativa. Indique “Campeão 4” para pedir a equivalência de quatro Soldados. Confira o orçamento do encontro.

A rotina e o relógio sugeridos servem de apoio ao mestre. Impedimento exige teste (Básico, p. 71). Um relógio pode ser retirado apagando seu nome. O aviso de perfil semelhante compara as principais características de combate com o rascunho anterior, sem considerar variações de nome, arte, afinidades ou rotina.

## 0.9.7 · Feitiços na ficha

O Oráculo trabalha localmente com 26 feitiços do ProjectFU. Confira a seção **Feitiços** na prévia. Na criação, a Forja consulta os compêndios do sistema e verifica os itens na ficha. Fichas criadas antes da atualização permanecem intactas. Para testar a geração nova, gere uma proposta nova.

- Experimente “mago, morto vivo, necromante, nível 10, vilão menor, campeão, veneno, escuridão”. A magia Umbra cobre trevas. Sopro Amaldiçoado e Roubo de Vida podem causar dano de veneno. Dano de veneno não aplica automaticamente Envenenado.
- Em **Dano dos sopros e roubos**, escolha o tipo usado por esses feitiços na ficha. Para Sopro Amaldiçoado, escolha também uma condição. Confira a aplicação da condição no alvo. Calcule manualmente a recuperação de Roubo de Vida e Roubo de Mana a partir dos PV efetivamente perdidos (Básico, p. 310).
- Magos e Suportes podem escolher dois feitiços iniciais ou um e mais 10 PM. Repertório adicional é um poder de Mago com lista própria (Bestiário I, pp. 40–41 e 52). Pedidos por nome respeitam essas restrições, inclusive nível mínimo. Um segundo elemento pode aparecer como magia sem exigir um segundo ataque básico.
