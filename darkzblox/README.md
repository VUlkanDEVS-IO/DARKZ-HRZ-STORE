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
