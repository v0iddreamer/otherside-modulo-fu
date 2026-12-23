# Isolamento da versão OtherSide Combat V2

Origem: [OtherSide Combat](https://github.com/v0iddreamer/otherside-combat), versão `0.28.0`, commit `94921c3fdd9602aacbb52da44589965875c4351a`.

## Separação técnica
- Repositório: `v0iddreamer/otherside-combat-v2`.
- Identificador Foundry: `otherside-combat-v2`.
- Pasta: `Data/modules/otherside-combat-v2`.
- Canal de atualização e releases: repositório V2; versão inicial `0.1.0`.
- Fontes, scripts, CSS e arquivos de configuração são duplicados. Fontes têm blobs binários idênticos aos da origem.
- Arquivos de texto foram atualizados para usar `otherside-combat-v2` onde constava o identificador original. Código de automação não foi intencionalmente alterado nesta cópia.

## Limitações conhecidas
- Flags de `Actor` e `Scene`, configurações do mundo, preferências pessoais e bindings de socket armazenados sob o ID original não são migrados automaticamente. Para comparar no mesmo mundo, configurar a V2 novamente ou criar uma migração explícita autorizada após backup.
- Não executar os dois módulos simultaneamente no mesmo mundo: ambos registram hooks de combate, alteram UI do Foundry e integram o mesmo sistema.
- A cópia isolada precisa passar por teste no Foundry VTT 14 + projectfu 5.x. A verificação de integridade do repositório não substitui esse teste.
- A reconstrução estética da HUD não foi realizada nesta etapa.

## Próximos passos
1. Validar `npm run check` na pipeline de Actions.
2. Criar a nova camada de apresentação opt-in; preservar configurações e fluxos originais para comparação.
3. Testar sessões com jogador, mestre e OBS; testar o fallback de imagens e o layout em 1920×1080 e 2560×1600.
4. Preparar estratégia de migração de flags, com consentimento explícito e backup, antes de utilizar dados de mundo existentes.
