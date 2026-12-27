# DARKDOORS — Protótipo 001

Experiência original de terror para DARKZBLOX Studio. O lobby usa câmera orbital em terceira pessoa; ao entrar no hotel, a câmera muda para primeira pessoa para a exploração e a sequência de terror.

## Como testar
1. Abra a página DARKDOORS 001 no DARKZBLOX.
2. Clique em **Entrar no lobby**.
3. No lobby, mova com **WASD**; arraste o mouse/toque no cenário para orbitar a câmera e use a roda do mouse para aproximar/afastar.
4. Pressione **/** ou clique no botão de chat para abrir o campo de mensagem.
5. Aproxime-se do elevador e pressione **E** para iniciar o hotel.
6. No hotel, clique no cenário para capturar o mouse; use WASD, mouse, E e Shift.

## Lobby e HUD
- Câmera orbital em terceira pessoa, com distância ajustável e limites de inclinação.
- Avatar 3D visível e movimento relativo à orientação da câmera.
- Topbar translúcida com menu/configurações rápidas e alternância de chat.
- Chat flutuante com envio de mensagens na prévia local.
- Área de espera decorada, iluminação ambiente, assentos, plantas e painel de boas-vindas.
- No lobby, o cursor permanece livre; o pointer lock só é solicitado ao entrar na experiência em primeira pessoa.

## Chat: limitação atual
O chat implementado nesta versão é **local ao navegador**: permite digitar e visualizar mensagens na interface, mas ainda não transmite mensagens a outros jogadores. O protótipo continua single-player e não está conectado ao serviço de salas multiplayer do DARKZ Game Runtime. Não são exibidas mensagens falsas de outros jogadores.

## Hotel e perseguição
- Hotel procedural de dez portas, com molduras, rodapés, quadros, arandelas, lustres, mesas e armários detalhados.
- Portas e portas de armário com animação suave de dobradiça.
- Áudio procedural local via Web Audio: ambiência grave, rangidos, passos, aviso, corrida, batimentos e impacto.
- Perseguição com entidade 3D articulada, aproximação acelerada, animação de corrida e janela para esconder-se.
- Condição de vitória ao alcançar a porta 10.

## Controles
- Lobby: WASD mover; arrastar mouse/toque orbita; scroll ajusta distância; E entra no elevador.
- Menu: botão superior esquerdo; Esc fecha menu/chat.
- Chat: botão superior esquerdo ou /; Enter envia.
- Hotel: WASD mover; mouse olhar; E interagir; Shift correr; Esc libera o mouse.
- Celular: controles de movimento e interação na tela; arraste no cenário para orbitar no lobby.

## Requisitos e limitações
- WebGL, acesso ao CDN do Three.js e suporte a Web Audio.
- Geometria e áudio são gerados em tempo real; sem assets externos de DOORS.
- Single-player local; sem salvamento persistente ou chat multiplayer.
