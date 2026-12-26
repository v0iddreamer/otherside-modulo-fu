# Biblioteca de arte da Forja

A Forja sugere imagens para a criatura nova. Para escolher outra, use **Escolher outra arte** na janela da Forja. Para indicar suas coleções, abra as configurações do módulo.

## Biblioteca visual

Em **Configurações do módulo → Forja · Biblioteca visual**, clique em **Salvar e conferir pastas**. O mestre também pode usar esse botão para atualizar a lista depois de copiar novas artes.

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

### Sugestões

**Preferir o tema** prioriza o ambiente. **Restrita ao tema** exige correspondência com o ambiente selecionado para sugerir imagens. **Livre** ignora o ambiente. O mestre pode habilitar combinações de coleções e sempre pode mudar os filtros na busca manual.

### Token, retrato e apresentação

O conjunto do Librarium usa a lateral no mapa e a frontal na ficha e na apresentação, quando disponível. O de Tyler Warren usa a versão de batalha, com rosto separado para a ficha. Para usar um original em alta resolução, selecione **Só apresentação** e depois **Original**. O tamanho mostrado é o do arquivo da prévia. Confira o resultado no cenário antes de salvar.

Token, retrato e apresentação podem ter imagens diferentes: escolha onde aplicar na própria biblioteca. O que não for escolhido segue a arte principal. As fichas já salvas não são migradas. A duplicação de NPCs externos continua usando a adaptação da ficha original.

### Autoria e licenças

- [Ækashics](https://www.akashics.moe/) · [Librarium Ultrapack](https://aekashics.itch.io/aekashics-librarium-librarium-static-batch-megapack). Mantenha o crédito e o link do artista.
- [Tyler Warren](https://tylerjwarren.itch.io/free-tyler-warren-rpg-battlers-favorites-30) · Favorites Pack.
- [Azure Fabula Compendia](https://github.com/Azurelol/fu-azure-compendia) · caminhos de referência para o acervo de Ækashics.

O módulo referencia os arquivos do mestre e do Azure. O download do OtherSide não contém as ilustrações desses pacotes. Observe os termos de cada distribuição.

### Coleção opcional em pixel art

Os 164 sprites CC0 de 32 × 32 px continuam disponíveis para as fichas anteriores. Habilite **Pixel art CC0** nessa mesma janela para incluí-los na busca e nas sugestões.

Os PNGs vêm do pacote **Dungeon Crawl Stone Soup Full**, publicado no OpenGameArt pela comunidade de artistas de RL Tiles, Crawl e Dungeon Crawl Stone Soup. A seleção usa os arquivos originais de 2017, sem geração de imagens por IA. O módulo inclui as imagens localmente. A galeria dispensa API, conta e conexão com o acervo durante a sessão.

- [Página do acervo](https://opengameart.org/content/dungeon-crawl-32x32-tiles) e [coleção suplementar](https://opengameart.org/content/dungeon-crawl-32x32-tiles-supplemental)
- [Créditos e origem de cada imagem](../styles/creatures-cc0/CREDITS.txt)
- [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br)

O pacote traz a dedicação CC0, que permite copiar, adaptar e redistribuir as obras sem atribuição obrigatória, inclusive em uso comercial, nos limites da legislação aplicável. A licença se refere às artes desse pacote. Outros arquivos do OpenGameArt e artes próprias têm condições independentes.
