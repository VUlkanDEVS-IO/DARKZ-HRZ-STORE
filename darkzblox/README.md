# DARKZBLOX Web + DARK LOGIN API

Frontend estático no GitHub Pages, com backend próprio em Cloudflare Workers e dados persistentes no D1.

## Endpoints de produção

- Frontend: https://vulkandevs-io.github.io/DARKZ-HRZ-STORE/darkzblox/
- API: https://darkz-hrz-store-auth.enzolas140.workers.dev
- Health check: https://darkz-hrz-store-auth.enzolas140.workers.dev/api/health

## O que já funciona no servidor

- DARK LOGIN: cadastro/login por usuário e senha, sessões Bearer revogáveis e consulta da sessão atual.
- Perfil persistente: nome de exibição, nome de usuário, bio e avatar.
- Catálogo D1: seis conceitos iniciais, detalhe por slug, filtros/pesquisa pública e status de desenvolvimento.
- Favoritos: persistência por conta.
- Creator Studio: criação/listagem/edição/exclusão de projetos e publicação dos metadados no catálogo.
- Frontend: carrega catálogo, favoritos e projetos da API; login local fica como fallback quando API_BASE_URL estiver vazio.

## Rotas principais

| Método | Endpoint | Acesso |
|---|---|---|
| POST | /api/auth/register | Público |
| POST | /api/auth/login | Público |
| GET | /api/auth/me | Bearer |
| POST | /api/auth/logout | Bearer |
| POST | /api/profile/update | Bearer |
| POST | /api/profile/avatar | Bearer |
| GET | /api/catalog | Público |
| GET | /api/catalog/:slug | Público |
| POST/DELETE | /api/catalog/:slug/favorite | Bearer |
| GET | /api/profile/favorites | Bearer |
| GET/POST | /api/studio/projects | Bearer |
| GET/PATCH/DELETE | /api/studio/projects/:id | Bearer |
| POST | /api/studio/projects/:id/publish | Bearer |
| POST | /api/studio/projects/:id/package | Reservado para R2; retorna 503 enquanto R2 não estiver ativado |

## Dados do catálogo

Todos os seis conceitos iniciais estão marcados como não jogáveis no banco. O catálogo apresenta somente título, criador, categoria, descrição, tags e estado (Em desenvolvimento, Em breve ou Futuro lançamento). Não há contadores simulados de jogadores, likes, estrelas ou aprovação.

Conceitos iniciais: DARKDOORS, ZSAKEN, DARKBLOX FRUITS, DARKBROOKHAVEN, SHADOW MURDER e DARK TOWER.

## Studio R36S e formato .dzxp

O Studio guarda projetos no D1 e exporta um arquivo `.dzxp` em formato de manifesto JSON, com metadados, prompt e alvo R36S (640×480, ARM64/RK3326, Cortex-A35, 1 GB, Mali-G31, B para confirmar e A para voltar). **Esse arquivo ainda não é um jogo compilado ou instalável.** A geração de código por IA e a integração com o compilador/runtime DARKZ ainda não estão conectadas.

O endpoint de package está criado no Worker, mas devolve HTTP 503 porque R2 ainda não está ativado na conta Cloudflare. O site não declara uploads binários ativos enquanto o armazenamento não existir.

## Estrutura backend no GitHub

- `backend/worker.js`: fonte da versão publicada do Worker.
- `backend/README.md`: rotas, recursos e limitações.
- `backend/migrations/0001_catalog_projects.sql`: migração D1 e catálogo inicial. Já aplicada em produção em 27/12/2026; o `ALTER TABLE` é uma instrução de execução única.

## Segurança e configuração

- O frontend contém somente o endereço público da API em `config.js`; nenhum token Cloudflare é enviado ao navegador.
- Senhas são verificadas no Worker usando PBKDF2 e salt aleatório.
- A sessão usa token aleatório; o banco armazena hash do token.
- CORS do Worker está limitado ao host GitHub Pages da DARKZBLOX.
- Avatares enviados pela API são convertidos no navegador para WebP e validados no Worker; o limite atual é 64 KB.


## DARKZ Studio 3D (MVP)

The creator workspace is available at `/darkzblox/studio.html`. Engine preview 0.2.1 uses Three.js r170 for the viewport, Cannon-es for local rigid-body simulation, CodeMirror 6 with Lua tokenization/autocomplete, and `luau-web` for local Luau compilation/execution in WebAssembly.

- Scene rendering uses the official Three.js import map for both `three` and `three/addons/`, pinned to r170 so core and control addons stay on the same version.\n- Play mode builds a local Cannon-es physics world with gravity, static colliders, optional dynamic bodies (`Anchored`) and collision toggles (`CanCollide`). The current collider generation uses box bounds; it is not yet a production-grade character controller or mesh-accurate physics system.\n- The Luau editor preview uses CodeMirror 6, Lua syntax highlighting and a basic completion list. It is not yet a full Luau language server, debugger, diagnostics engine or Roblox API implementation.\n- Imported source files can be included in local `.DZXP` exports. The cloud D1 manifest currently stores scene metadata and scripts; binary asset persistence and downloads still require the R2 bucket.
- Scene objects are saved in `Workspace` with transforms and materials.
- Server scripts are stored under `ServerScriptService`; client scripts under `StarterPlayerScripts`.
- World requirements currently persist network mode, max players, target device and data persistence settings.
- The `.dzxp` export is a ZIP containing `project.json`, scene data and Luau files. It is a project package, not a standalone runnable game binary.
- The in-browser Luau sandbox exposes basic logging. Server/client script folders are project organization only; separate VMs, a network message bus, authoritative multiplayer replication and Roblox service compatibility are not implemented yet.\n- There is no standalone R36S runtime binary yet. The R36S target remains a planned native ARM64 runtime using SDL2/OpenGL ES and a Luau VM, with package installation/sync to be implemented.

### Game package storage

The Worker package endpoints accept ZIP uploads at `POST /api/studio/projects/:id/package`, retrieve owner packages at `GET /api/studio/projects/:id/package`, and serve published packages at `GET /api/catalog/:slug/package`.

For binary storage, activate Cloudflare R2 in the account dashboard, create a bucket named `darkzblox-games`, and bind it to the Worker as `GAMES_BUCKET` (R2 bucket binding). The existing D1 binding remains `DB`. Until R2 is activated and the binding is attached, package uploads return HTTP 503 and publication remains blocked. R2 activation is an account-level dashboard step and may require completing Cloudflare's checkout flow.


## Portal social e cliente de lobby — fundação atual

A página /darkzblox/ agora inclui:
- painel Amigos conectado a GET /api/friends, envio de solicitações e ações de aceitar, recusar, cancelar e remover usando as rotas existentes do DARK LOGIN;
- estados de carregamento, erro, lista vazia e visitante sem sessão;
- atalho Lobby 3D no menu e na página inicial, abrindo /darkzblox/darkdoors/;
- área Studio 3D ligada a /darkzblox/studio.html.

A área de amigos mostra last_seen_at como último acesso registrado. Ela não finge presença online em tempo real. A presença de uma sala só é mostrada quando chega pelo WebSocket do servidor.

## Core UI e design tokens

- platform-ui/components.js: Topbar, chat, badge de mensagens não lidas, menu de pausa, lista da sala, configurações, ajuda e editor de aparência.
- platform-ui/theme.css: identidade glass escura, foco visível, transições, perfil Web e ajustes de leitura/controles para 640×480.
- platform-ui/tokens.json: tokens de cores, tipografia, espaçamentos, radii, motion e perfis Web/R36S.
- platform-ui/room-client.js: pedido de ticket, protocolo compartilhado e reconexão com backoff.
- platform-ui/avatar-renderer.js: preview 3D de avatar com materiais PBR, iluminação hemisférica/direcional e caminho de baixo consumo para o R36S.

As preferências locais de sensibilidade, volume, qualidade e tela cheia são guardadas por perfil de dispositivo no navegador. O runtime do jogo recebe eventos darkz:setting; o WebGL/gameplay ainda precisa aplicar cada preferência de forma completa para todos os jogos.

## Fluxo dos quatro pilares

~~~text
                 ┌───────────────────────────────┐
                 │        Portal DARKZBLOX       │
                 │ catálogo · perfil · amigos    │
                 │ inventário · DARKZ Studio     │
                 └───────────────┬───────────────┘
                                 │ HTTPS / Bearer
                                 ▼
                 ┌───────────────────────────────┐
                 │ DARK LOGIN Worker + D1        │
                 │ auth · perfis · favoritos     │
                 │ amigos · metadados de projetos│
                 └───────────────┬───────────────┘
                                 │ ticket de sala
            ┌────────────────────┴───────────────────┐
            ▼                                        ▼
   ┌───────────────────┐                   ┌───────────────────┐
   │ Web 3D Client     │                   │ Cliente Godot     │
   │ Three.js          │                   │ ARM64 / R36S      │
   │ mouse · toque     │                   │ gamepad · 640×480 │
   └─────────┬─────────┘                   └─────────┬─────────┘
             └────────────────┬──────────────────────┘
                              │ WSS · websocket-v1
                              ▼
                 ┌───────────────────────────────┐
                 │ DARKZ Game Runtime Worker     │
                 │ Durable Object por sala       │
                 │ estado autoritativo · Luau    │
                 │ movimento 12 Hz · chat        │
                 └───────────────┬───────────────┘
                                 │
                                 ▼
                     snapshots / eventos / chat
~~~

## Mapa do monorepo

~~~text
/
├── darkzblox/
│   ├── index.html, app.js, styles.css, config.js   # portal
│   ├── studio.html, studio-engine.js               # editor 3D
│   ├── darkdoors/                                  # experiência Web de lobby/jogo
│   ├── platform-ui/                                # Core UI, SDK WSS, avatar, assets
│   ├── assets/                                     # GLTF/GLB CC0 + manifests
│   └── backend/                                    # Worker DARK LOGIN, D1 migrations
├── backend/game-runtime/                            # Worker + Durable Objects + Luau
├── shared/
│   ├── protocol/                                   # websocket-v1 e validação
│   └── avatar/                                     # schema de aparência
├── r36s-client/                                    # projeto Godot, InputMap, PortMaster
├── tools/assets/                                   # importação, hash e validação
├── docs/                                           # arquitetura e runbooks
└── .github/workflows/                              # CI, Pages e builds do R36S
~~~

## Desenvolvimento local

Para executar o portal estático com Node.js instalado:

~~~sh
npx --yes http-server . -p 4173 -c-1
~~~

Abra http://localhost:4173/darkzblox/. Para a API e D1 locais, use o Worker:

~~~sh
cd darkzblox/backend
cp wrangler.example.jsonc wrangler.jsonc
cp .dev.vars.example .dev.vars
npx wrangler dev --local
~~~

Configure no darkzblox/config.js o endereço local de API e, quando aplicável, o endereço público/local do runtime. Nunca coloque CLOUDFLARE_API_TOKEN, senhas ou chaves de conta no frontend. Um Cloudflare Tunnel pode expor um servidor local de testes para um R36S conectado fora da mesma LAN; ele não substitui o deploy do Worker nem deve receber segredos do navegador.

## Estado real da entrega e bloqueios

- Portal atual: publicado no GitHub Pages a partir da main. As mudanças mais novas desta fundação estão em um PR de desenvolvimento; só irão ao site público após revisão e merge.
- API DARK LOGIN e D1: já existem e são usados pelo portal.
- Runtime WSS/Durable Objects: já existe, mas só aceita experiências com pacote .DZXP publicado e validado.
- DARKDOORS: experiência Web jogável como protótipo local; não é ainda uma experiência multiplayer publicada.
- Studio: editor Web funcional para criação/edição local e metadados de projeto; .DZXP continua sendo pacote de projeto, não binário executável.
- Assets: biblioteca CC0 e previews locais estão no repositório. O pipeline registra licença, origem, hashes, escala e orçamento geométrico; geração automática de LODs e variantes ASTC/ETC não estão concluídas.
- R2: não ativado na conta; upload/download binário e publicação de jogos estão bloqueados. O frontend não afirma que os pacotes estão na nuvem.
- R36S: existe cliente Godot ARM64 experimental. A compilação precisa ser validada com a versão real de glibc do ArkOS e smoke-test no dispositivo antes de declarar o pacote instalável.
- Plano gratuito: Workers/D1/DO e GitHub Pages têm limites de uso e disponibilidade próprios. Não existe garantia de custo zero ilimitado; não habilite produtos que peçam checkout sem revisão explícita.


### Túneis de desenvolvimento (não são infraestrutura de produção)

Com o portal/API local em execução, é possível testar a conexão de outro dispositivo sem publicar a aplicação:

~~~sh
# Cloudflare Tunnel: URL HTTPS temporária para o serviço local
cloudflared tunnel --url http://localhost:4173

# ngrok: endpoint HTTP/HTTPS de teste
ngrok http 4173

# Localtunnel: endpoint temporário
npx localtunnel --port 4173

# Pinggy: túnel SSH temporário
ssh -p 443 -R0:localhost:4173 a.pinggy.io

# Tailscale: conexão privada PC ↔ R36S; mostra o IP Tailscale do PC
tailscale ip -4
~~~

Cloudflare Tunnel, ngrok, Localtunnel e Pinggy expõem um serviço de teste por um endereço temporário, sujeito às políticas e limites próprios de cada fornecedor. Tailscale cria conectividade privada entre dispositivos e não publica o servidor na Internet. Não coloque credenciais no serviço local exposto; use contas de teste e encerre o túnel após a depuração. O cliente Web deve usar uma origem HTTPS/WSS compatível quando aberto em GitHub Pages.
