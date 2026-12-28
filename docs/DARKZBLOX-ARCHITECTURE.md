# DARKZBLOX — arquitetura e limites por camada

## Repositório

```text
/backend
  /game-runtime            Worker de salas autoritativas + Durable Objects
/backend/README.md         Mapa dos serviços implantados
/darkzblox                 Raiz Pages existente (portal + Studio + cliente Web)
  /backend                 Worker DARK LOGIN, migrações D1 e configuração exemplo
  /platform-ui             Topbar, chat, menu, avatar renderer, WebSocket client, asset library
  /assets                  Catálogo de modelos e assets CC0 aprovados
  /darkdoors               Experiência Web de exemplo
/shared
  /protocol                Contrato websocket-v1 e validadores
  /avatar                  Schema compartilhado de loadout
/r36s-client               Cliente ARM64 Godot 4 / OpenGL Compatibility / PortMaster
/tools/assets              Validação de licença, limites e importação de pacotes
/docs                      Arquitetura, limites e operação
/web                       Boundary documental da raiz Pages atual
```

## Fluxo de sessão e salas

1. O Portal Web e o cliente R36S autenticam-se no mesmo Worker `darkz-hrz-store-auth`; senha é processada pelo Worker com PBKDF2 e a sessão é persistida como hash no D1.
2. Cada cliente pede um ticket de curta duração ao Worker `darkz-game-runtime`, autenticando com o bearer DARK LOGIN.
3. O Worker de runtime valida a sessão e a publicação do jogo, emite ticket de uso único e encaminha o upgrade WebSocket ao Durable Object da sala.
4. O Durable Object controla presença, movimento autoritativo e chat da sala. Os clientes publicam movimento até 12 Hz e interpolam posições remotas.
5. D1 contém contas, perfis, amizades, catálogo, loadouts e metadados de assets. R2 é o armazenamento pretendido para `.DZXP`, GLB e texturas; o binding é opcional até o produto ser ativado.

## Contrato de avatares

`shared/avatar/schema.mjs` define slots comuns e valida tons separados por parte do corpo. O loadout persistente é versionado em `avatar_loadouts`. IDs de cabelo, roupa, rosto e acessórios devem corresponder a assets aprovados no catálogo; não aceitar URLs arbitrárias como aparência.

## Assets e qualidade

`darkzblox/assets/catalog.json` lista modelos Poly Haven CC0. O Studio pré-visualiza em 360°, importa o modelo para a cena e anota no projeto `sourceId`, autor, licença, unidades, dimensões e orçamento de triângulos. O downloader `tools/assets/download-polyhaven.py` utiliza o User-Agent exigido pela API, materializa o glTF 1K e todos os buffers/texturas como caminhos relativos e gera hashes SHA-256. O importador `tools/assets/import-kenney.py` valida a estrutura ZIP antes de extrair os modelos CC0. O manifesto `tools/assets/validate-manifest.mjs` recusa licença desconhecida, unidade diferente de metros, assets sem origem/hash e assets acima dos limites definidos. O pacote Kenney Blocky Characters é CC0 e tem workflow que o baixa da fonte oficial, calcula SHA-256 e importa o conteúdo preservando paths. A cópia canônica fica em `darkzblox/assets`; o build copia para `r36s-client/assets` temporariamente, sem duplicar o acervo no Git.

## R36S

O alvo definido é 640×480, renderer Compatibility, movimento por analógico esquerdo/D-Pad e câmera orbital por analógico direito; input B=confirmar, A=voltar, X=interagir, Y=ação, Start=menu e Select=chat. O workflow inclui modelos CC0 no PCK, usa o exportador Linux ARM64 do Godot e gera layout PortMaster. Isto ainda exige smoke test real no R36S: o suporte a OpenGL ES, drivers Mali, áudio, gamepad e uso de RAM não pode ser certificado por testes estáticos de CI.

## Segurança

- Nunca colocar tokens, app keys ou senhas em HTML, JavaScript versionado ou `wrangler` vars.
- Usar `wrangler secret put` para secrets futuros.
- Não aceitar uploads ou assets de terceiros sem validação de licença, tipo, tamanho, hash e revisão.
- Chat passa pelo servidor da sala; o cliente não fabrica mensagens de presença nem confirma envio antes de o WebSocket aceitar o pacote.

## Cloudflare e custo

Workers, D1 e Durable Objects continuam sendo os serviços ativos. R2 ainda precisa de assinatura/ativação no painel. A documentação oficial de R2 exige adicionar uma assinatura pelo fluxo de checkout e informa que o produto inclui franquia mensal gratuita, com cobrança por uso acima dela; portanto, a meta é *free tier*, não custo zero garantido. Consulte https://developers.cloudflare.com/r2/get-started/ e https://developers.cloudflare.com/r2/pricing/ antes de ativar.

## Local tunnels (development only)

```sh
# Run the existing auth Worker locally
cd darkzblox/backend && npx wrangler dev --local --port 8787
# In another terminal, expose it temporarily for a device test
cloudflared tunnel --url http://localhost:8787
```

Use Tailscale for private PC↔R36S troubleshooting on the same tailnet. Pinggy/ngrok can be substituted for temporary HTTP/WebSocket forwarding. Do not promote tunnel URLs to production configuration.

## Current acceptance boundary

The Web/R36S clients share DARK LOGIN, D1 appearance storage, room tickets and `websocket-v1` room messages. The Web lobby uses bundled CC0 GLTF assets and sends movement at 12 Hz; R36S is a separate Godot Compatibility client at 640×480 with native gamepad focus. The R36S client and room protocol are implemented, but the general `.DZXP` game-package downloader/runtime and production matchmaking/DataStore are not part of this delivery. DARKDOORS remains local until a reviewed package is published and the room runtime accepts it.
