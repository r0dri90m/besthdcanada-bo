# Segurança

## Onde ficam as chaves
- Chave do Buffer (`BUFFER_API_KEY`): só em GitHub > Settings > Secrets. Nunca no código, no deals.json nem no chat.
- O robô não usa chave da Amazon nem token da Meta.
- .gitignore bloqueia .env, node_modules, *.token e public/.

## Por que é seguro
- O robô só cria **rascunhos** no Buffer (`saveToDraft`). Nada vai ao ar sem você aprovar.
- O repositório pode ser privado: as artes sobem direto para o Buffer.
- O workflow roda só pelo botão manual (agendamento desligado), não por pull request.
- O robô só baixa fotos por https dos servidores de imagem da Amazon.
- A mensagem de erro nunca mostra a chave.

## Bookmarklet e gerador
- O favorito lê só título, preço, preço antigo, foto e ASIN da página do produto. Não lê cookies, conta, endereço nem carrinho, e o resultado vai só para a sua área de transferência.
- O gerador roda só no navegador. Tracking ID, @ e logo ficam salvos nesse navegador.

## Recomendado
- Usar verificação em duas etapas no GitHub, no Buffer e na Amazon Associates.
- Se a chave vazar: apague em Buffer > Settings > API, crie outra e atualize o secret.
