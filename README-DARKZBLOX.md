# DARKZBLOX — plataforma Web + R36S

Esta fundação adiciona um cliente de jogo modular, UI Core, biblioteca de assets CC0, schema de avatar compartilhado e um cliente nativo Godot para ArkOS/PortMaster. A autenticação existente DARK LOGIN e o Worker de salas existente são reutilizados; não existe um segundo sistema de contas ou protocolo paralelo.

## Arquitetura

- `darkzblox/`: portal, Studio, experiência Web e Worker DARK LOGIN existentes.
- `darkzblox/platform-ui/`: Topbar, Chat, menu, lista de jogadores, aparência, renderizador de avatar e SDK WebSocket com ticket.
- `darkzblox/assets/`: catálogo CC0 e pacotes de assets importados.
- `backend/game-runtime/`: Worker e Durable Objects existentes, servidor autoritativo por sala e Luau.
- `shared/protocol/`: contrato e validadores `websocket-v1` compartilhados.
- `shared/avatar/`: schema do loadout comum aos clientes e API.
- `r36s-client/`: cliente Godot 4 Compatibility, 640×480, controles nativos e launcher PortMaster.
- `tools/assets/`: validação de licença, hash, escala, triângulos e textura.
- `docs/`: arquitetura, limites, segurança e plano de evolução.

## Testes locais

Requer Node.js 22+ para os módulos de teste:

```sh
node --test \
  shared/protocol/protocol.test.mjs \
  shared/avatar/schema.test.mjs \
  tools/assets/validate-manifest.test.mjs \
  darkzblox/platform-ui/components.test.mjs \
  r36s-client/tests/project.test.mjs
```

Para executar checagens sintáticas de JavaScript:

```sh
node --check shared/protocol/index.mjs
node --check shared/avatar/schema.mjs
node --check darkzblox/platform-ui/room-client.js
node --check darkzblox/platform-ui/components.js
node --check darkzblox/platform-ui/avatar-renderer.js
node --check darkzblox/platform-ui/asset-library.js
node --check darkzblox/platform-ui/bootstrap.js
# Estes dois arquivos pertencem ao código-base existente e são validados no workflow após o patch automático:
# node --check darkzblox/studio-engine.js
# node --check darkzblox/backend/worker.js
```

## Aplicar migração no D1

Depois que o Worker DARK LOGIN com os novos endpoints for aprovado, copie `darkzblox/backend/wrangler.example.jsonc` para `wrangler.jsonc` na pasta do Worker e aplique a migração de forma aditiva:

```sh
cd darkzblox/backend
npx wrangler d1 migrations apply darkz-hrz-store-auth --remote
```

A migração `0002_avatar_assets.sql` cria `platform_assets` e `avatar_loadouts`, com catálogo inicial de metadados CC0. Ela não substitui contas, sessões ou amizades existentes.

Desenvolvimento local:

```sh
cd darkzblox/backend
cp .dev.vars.example .dev.vars
npx wrangler dev --local
```

Não coloque tokens, senhas, `APP_KEY` ou segredos no repositório. Segredos futuros devem ser configurados pelo `wrangler secret put NOME_DO_SECRET`; este código de autenticação usa PBKDF2 no Worker e sessões armazenadas como hashes no D1.

## Backend e D1

```sh
cd darkzblox/backend
npm install
cp wrangler.example.jsonc wrangler.jsonc
cp .dev.vars.example .dev.vars
npm run dev
# Depois da revisão e do backup da D1:
npm run d1:migrate:remote
# Deploy somente após confirmar a migração:
npm run deploy
```

A configuração-base não declara R2 porque a API da conta ainda retorna o erro 10042 ao listar buckets. Não há cobrança, assinatura ou binding R2 iniciado por esta fundação.

## Importar assets e exportar R36S

A importação deve ser executada em CI (ou localmente com Python 3.11+ e acesso HTTPS):

```sh
python3 tools/assets/import-kenney.py
python3 tools/assets/download-polyhaven.py
python3 tools/assets/prepare-r36s-assets.py
node --test shared/protocol/protocol.test.mjs shared/avatar/schema.test.mjs tools/assets/validate-manifest.test.mjs darkzblox/platform-ui/components.test.mjs r36s-client/tests/project.test.mjs
```

O importador Poly Haven utiliza User-Agent identificado, baixa GLTF 1K + buffers + texturas, registra SHA-256 e mantém os URIs relativos. O importador Kenney valida os caminhos do ZIP, preserva CC0 e só incorpora ficheiros 3D e dependências aprovadas. O pacote `.zip` original não é guardado no jogo.

Para gerar o cliente, instale Godot 4.8 e os templates oficiais Linux ARM64; o script `tools/build-r36s.sh` automatiza o export e a montagem PortMaster:

```sh
bash tools/build-r36s.sh
```

O pacote resultante contém `ports/DARKZBLOX.sh` e `ports/DARKZBLOX/DARKZBLOX.arm64`, `DARKZBLOX.pck` e `DARKZBLOX.gptk`. O launcher usa o InputMap nativo do Godot, sem camada de mouse/teclado emulada.

## Assets e licenças

A biblioteca inicial usa modelos Poly Haven CC0 em GLTF 1K. O pacote Kenney Blocky Characters é CC0 1.0, baixado da página oficial pelo workflow GitHub Actions, com `SHA256SUMS` e licença preservada no pacote. Não são usados modelos retirados do jogo DOORS nem do catálogo privado do Roblox.

Os GLTFs e as texturas CC0 são baixados pelo pipeline de CI usando um User-Agent identificável e armazenados no catálogo estático; Web, Studio e R36S usam os mesmos modelos aprovados. O cliente R36S empacota os modelos-base Kenney e Poly Haven no PCK e mantém `user://` como cache/fallback. O build deve falhar se os arquivos de modelo ou dependências do GLTF estiverem ausentes. O bucket R2 é opcional nesta entrega: a API da conta ainda não permite listar buckets (erro 10042), por isso nenhum asset nem pacote é afirmado como armazenado em R2.

## Limites conhecidos

Esta é uma fundação integrada, não uma implementação completa de todas as funções do Roblox. O runtime suporta tickets, salas Durable Objects, presença, movimento básico autoritativo, chat e mensagens de script. Faltam física 3D completa, matchmaking avançado, inventário econômico, revisão/moderação de UGC em escala, publicação real de jogos, e testes de dispositivos reais. DARKDOORS só poderá entrar numa sala online depois de publicar um pacote `.DZXP` executável e aprovado no catálogo.
