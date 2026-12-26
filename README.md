# Robô de ofertas do @besthdcanada (via Buffer)

O robô lê a fila de ofertas (`deals.json`), desenha o post e o stories no visual do Gerador de ofertas e manda tudo para o Buffer como **rascunho**. Nada é publicado sozinho: você abre o Buffer, revisa e aprova.

Por enquanto roda só pelo botão "Run workflow". O agendamento de hora em hora (8h às 18h, Toronto) está desligado em `.github/workflows/postar.yml`.

## Como ligar (uma vez só, uns 15 minutos)

1. **Subir os arquivos no GitHub**
   - Abra https://github.com/r0dri90m/besthdcanada-bo > **Add file > Upload files**.
   - Arraste todo o conteúdo da pasta `automacao` e clique em **Commit changes**.
   - O repositório pode ficar **privado**: as artes vão direto para o Buffer.

2. **Criar a chave da API do Buffer**
   - No Buffer, logado, vá em **Settings > API** (ajuda: https://support.buffer.com/en-us/articles/how-to-create-your-buffer-api-key-ShIgYVwM6j).
   - Crie uma chave com acesso a posts e a mídia (`assets:write` e `assets:read`). Ela aparece uma vez só: copie na hora e não mande para ninguém, nem no chat.

3. **Guardar a chave no GitHub (nunca no código)**
   - https://github.com/r0dri90m/besthdcanada-bo/settings/secrets/actions > **New repository secret**
   - Nome: `BUFFER_API_KEY`. Valor: a chave.

4. **Testar**
   - Troque a oferta de exemplo do `deals.json` (data 2099, nunca vai) por uma oferta real, com horário já passado.
   - Aba **Actions** > "Ofertas para o Buffer" > **Run workflow**.
   - Verde: abra o Buffer > Instagram > **Drafts**. O post e o stories estão lá para você aprovar.
   - Vermelho: abra o erro e mande o print para o Claude (sem a chave).

## Uso no dia a dia

- **Adicionar oferta:** no GitHub, abra `deals.json` > lápis > copie um bloco e troque os dados:
  - `asin`, `title`, `price`, `old` (preço antes), `series` (hot, daily, ate25, casa, tech, familia, menor, datas), `why` (uma frase), `image` (link da foto, começa com `https://m.media-amazon.com/`), `at` (a partir de quando mandar, ex.: `2026-12-26T09:00:00-05:00`), `post` e `story` (true ou false).
  - **Commit changes**. Na próxima rodada, os rascunhos aparecem no Buffer.
- **Formato do preço:** alterna sozinho a cada oferta: "~$45", "Under $45", "Only $44.99" e "$44.99". Para escolher um, ponha `priceStyle` no bloco da oferta: `approx`, `under`, `only` ou `exact`.
- **Direto da Amazon:** o favorito "Oferta → Buffer" (botão no Gerador de ofertas) abre uma issue preenchida. Clique em **Create**: o robô (`.github/workflows/oferta.yml`) cria os rascunhos e fecha a issue com o link de afiliado. Só vale para issues do dono do repositório.
- **Várias de uma vez:** o favorito "Juntar ofertas" guarda cada produto numa lista e manda até 10 numa issue só. Uma com erro não para as outras.
- **Sem abrir o GitHub:** a extensão do Chrome/Edge em `extensao/` junta as ofertas e cria a issue sozinha, com uma chave fine-grained só deste repositório e só de Issues. A chave fica no armazenamento da extensão, nunca no código. Sem chave, ela abre o GitHub para você clicar em Create.
- **Atalho:** o favorito "Oferta → Gerador" copia `asin`, `title`, `price`, `old` e `imgUrl` (use esse como `image`).
- **Trocar a logo:** substitua `logo.png` (quadrada).
- **"Link in bio":** está desligado na arte e na legenda. Para religar, mude `linkInBio` para `true` no `config.json`.
- **Stories e link:** se quiser a figurinha de link, publique o stories pelo app do Instagram com a arte do Gerador.
- **Plano grátis do Buffer:** até 600 chamadas por dia e uma chave de API. Cada oferta usa umas 6 chamadas, então sobra muito. O grátis também limita quantos posts ficam na fila por canal: aprove ou apague os rascunhos para não encher.
- **Chave vencida ou apagada:** o robô fica vermelho com "Chave do Buffer recusada". Crie outra e atualize o secret.

## Arquivos

- `src/render.mjs`: desenha as artes. `src/buffer.mjs`: manda para o Buffer. `src/run.mjs`: junta tudo.
- `.github/workflows/postar.yml`: execução do robô (agendamento desligado).
- `config.json`: @ do perfil, idioma, logo, máximo de ofertas por rodada.
- `posted.json`: o que já foi mandado (o robô atualiza sozinho).
- `SEGURANCA.md`: onde ficam as chaves e cuidados.

Teste local sem mandar nada: `npm ci` e depois `DRY_RUN=1 node src/run.mjs` (as artes saem em `public/`).
