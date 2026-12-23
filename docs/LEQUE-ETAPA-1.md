# Leque · teste de conexão

> Registro da primeira etapa. A página de teste de conexão saiu; o que vale agora está em [LEQUE.md](LEQUE.md).

Base 0.9.14 (8d5e341). O seletor em Interface · HUD de combate inclui Leque. Ao escolher Leque, o mestre encontra estilo, textura e paleta em Ajustes → Aparência. A amostra mostra as cores. A composição da nova HUD e os retratos entram depois do teste. Original segue como padrão.

## Testar no Foundry v14 e no OBS

1. Com o Foundry fechado, use uma cópia separada dos dados do Foundry. Na cópia, mova a pasta anterior do módulo para fora de Data/modules e extraia o pacote de teste em Data/modules. Confira se o caminho termina em otherside-combat-v2/module.json. Abra o Foundry apontando para essa cópia.
2. Entre como mestre ativo em um mundo de teste ProjectFU com o módulo habilitado e abra Ajustes → Retratos para OBS. Também existe o botão Testar conexão nas configurações do módulo.
3. Grave 1 e copie o link. Mantenha a mesma sessão aberta. A página de teste só recebe um número público.
4. No OBS, crie uma fonte Navegador com o link, sem arquivo local. Confira se aparece 1 sobre fundo transparente, sem login.
5. Na mesma janela do mestre, grave 2. Aguarde alguns segundos sem recarregar a fonte. Informe se mudou para 2, se apareceu login ou se houve erro. Se falhar, indique o passo e a mensagem, sem enviar o link.

A chave muda ao recarregar o Foundry. Para voltar ao jogo habitual, feche o Foundry e selecione novamente a pasta de dados original.

## Conferência

A galeria compara combate em Chromium com dados simulados, nas duas resoluções e nas duas HUDs anteriores. Inclui 3, 4 e 6 heróis, texto ampliado, nome longo, arte ausente e barra lateral aberta e fechada. Em 84 pares a imagem é idêntica. Nos demais, até três pixels variam em até dois níveis de cor por canal. A Original já apresenta sobreposição entre comandos e cartão em 1920 × 1080 com a lateral aberta. Nomes longos aparecem abreviados. O menu aberto do mestre ganha uma opção para o teste.

Faltam validar a gravação persistente, a entrega anônima dos arquivos e a atualização no OBS no servidor real. As capturas não validam a mesa ao vivo.
