# Ingresso Rápido

Plataforma de venda de ingressos para eventos locais, com pagamento via **Pix** integrado ao gateway **Pagsmile** em ambiente sandbox (sem movimentação de dinheiro real).

A pessoa escolhe um evento, informa a quantidade e o CPF, recebe um QR Code Pix e acompanha o status do pagamento na tela. Quando o pagamento é confirmado, recebe um código de ingresso para apresentar na entrada.

## Objetivo

Projeto desenvolvido para o desafio técnico de Desenvolvedor Full Stack Júnior. O foco foi entregar uma aplicação simples e completa, com uma integração de pagamento confiável: o valor é calculado só no servidor, os ingressos não são vendidos além do estoque e o mesmo aviso de pagamento nunca é processado duas vezes.

**Deploy:** <!-- PREENCHER: link da aplicação hospedada -->

## Tecnologias

| Camada | Tecnologias |
|---|---|
| Back-end | Node.js 22, NestJS 11, TypeScript |
| Banco de dados | PostgreSQL 16 com Prisma ORM |
| Validação | class-validator / class-transformer |
| Autenticação | JWT (@nestjs/jwt) + bcrypt |
| Segurança | helmet, CORS restrito, rate limit (@nestjs/throttler) |
| Documentação da API | Swagger (@nestjs/swagger), em `/docs` |
| Testes | Jest |
| Front-end | React 19, Vite, TypeScript, Tailwind CSS 4, React Router |
| Infra | Docker e Docker Compose |

## Gateway escolhido: Pagsmile

Escolhi a Pagsmile porque a documentação dela é pública e completa, com endpoints de sandbox, credenciais de teste e a especificação do webhook (incluindo a assinatura HMAC). Assim deu para começar a integração no primeiro dia, sem esperar aprovação de conta.

Método de pagamento implementado: **Pix** (`POST /trade/pay`), que é o mais comum no Brasil e permite acompanhar o status em tempo real.

## Como funciona a integração

```
 Front (React)          API (NestJS)                   Pagsmile (sandbox)
      │  POST /orders        │                                │
      │─────────────────────>│ 1. valida dados e CPF          │
      │                      │ 2. calcula o valor             │
      │                      │ 3. reserva ingressos (transação)│
      │                      │──── POST /trade/pay ──────────>│
      │                      │<─── trade_no + qr_code ────────│
      │<── pedido + Pix ─────│                                │
      │                      │                                │
      │  GET /orders/:id     │       (usuário paga o Pix)     │
      │  (a cada 4s)         │<── POST /webhooks/pagsmile ────│
      │─────────────────────>│ 4. confere assinatura          │
      │                      │ 5. registra aviso (idempotente)│
      │                      │──── POST /trade/query ────────>│
      │                      │<─── trade_status: SUCCESS ─────│
      │                      │ 6. marca PAID + gera ingresso  │
      │<── status PAID ──────│                                │
```

**Criação do pagamento.** O front envia apenas o evento, a quantidade e o CPF. O preço não é enviado pelo cliente: o servidor calcula `preço × quantidade` a partir do banco. Os ingressos são reservados dentro de uma transação com a condição `ticketsAvailable >= quantidade`, o que impede vender além do estoque mesmo com compras simultâneas. Se a Pagsmile recusar ou estiver fora do ar, o pedido é marcado como `FAILED` e os ingressos voltam ao estoque.

**Webhook.** A Pagsmile chama `POST /webhooks/pagsmile`. A API:

1. Confere o header `Pagsmile-Signature` (HMAC-SHA256 do corpo cru com a SecretKey). Essa verificação é ligada pela variável `PAGSMILE_WEBHOOK_SECRET`.
2. Registra o aviso na tabela `payment_events`. A chave única `(gateway, trade_no, trade_status)` faz um aviso repetido ser ignorado.
3. **Não confia no conteúdo do aviso:** consulta o pedido de volta em `POST /trade/query` e só então atualiza o status.
4. Responde `{"result":"success"}`, que é a resposta que a Pagsmile exige para não reenviar o aviso.

**Polling (plano B).** Enquanto o pedido está pendente, a tela consulta `GET /orders/:id` a cada 4 segundos. Se o pedido está pendente há mais de 5 segundos sem atualização, a API pergunta o status à Pagsmile. Assim o status aparece mesmo se o webhook atrasar ou não chegar (por exemplo, rodando localmente sem URL pública).

**Uma única porta para mudar o status.** Toda mudança passa por `OrdersService.applyStatus`, que só altera pedidos ainda `PENDING`. Por isso um pedido pago nunca volta para expirado, e webhook e polling chegando juntos não geram dois ingressos.

**Mapa de status:**

| Pagsmile | Pedido |
|---|---|
| `SUCCESS` | `PAID` |
| `INITIAL`, `PROCESSING` | `PENDING` |
| `EXPIRED`, `CANCEL` | `EXPIRED` (ingressos voltam ao estoque) |
| `REFUSED` | `FAILED` (ingressos voltam ao estoque) |
| `REFUNDED` | `REFUNDED` |

**Troca de gateway.** O `OrdersService` depende só da classe abstrata `PaymentGateway`. Para adicionar a Juntos Se Faz, basta criar `JuntosSeFazGateway` com os mesmos métodos e registrá-la no `PaymentsModule`.

## Funcionalidades

- Cadastro e login com JWT
- Lista de eventos futuros, com aviso de "restam poucos" e "esgotado"
- Compra com validação de CPF (dígitos verificadores) e máscara no campo
- Pagamento Pix com QR Code e botão de copiar código
- Status do pagamento atualizado automaticamente
- Código de ingresso gerado após a confirmação
- Histórico de pedidos do usuário
- Mensagens de erro claras em todas as telas

## Endpoints

Documentação interativa completa em **http://localhost:3000/docs**.

| Método | Rota | Auth | Descrição |
|---|---|---|---|
| GET | `/health` | | Verifica se a API está no ar |
| POST | `/auth/register` | | Cria conta |
| POST | `/auth/login` | | Faz login e devolve o token |
| GET | `/events` | | Lista eventos futuros |
| GET | `/events/:id` | | Detalhe de um evento |
| POST | `/orders` | Sim | Cria pedido e cobrança Pix |
| GET | `/orders` | Sim | Histórico do usuário |
| GET | `/orders/:id` | Sim | Status de um pedido |
| POST | `/webhooks/pagsmile` | Assinatura | Recebe avisos da Pagsmile |

## Como rodar

### Com Docker (recomendado)

```bash
cp .env.example .env
# edite o .env: JWT_SECRET, PAGSMILE_APP_ID e PAGSMILE_SECURITY_KEY
docker compose up --build
```

- Front: http://localhost:5173
- API: http://localhost:3000
- Swagger: http://localhost:3000/docs

As migrations e os eventos de exemplo são criados automaticamente na subida.

### Sem Docker

Requisitos: Node 22 e PostgreSQL rodando.

```bash
cp .env.example .env            # ajuste o DATABASE_URL para o seu Postgres

cd api
npm install
npx prisma migrate deploy
npm run seed
npm run start:dev

# em outro terminal
cd web
npm install
npm run dev
```

### Testes

```bash
cd api
npm test
```

Os testes cobrem: validação de CPF, mapa de status, conversão de valores, verificação da assinatura do webhook (válida, adulterada, expirada e ausente) e as regras do pedido (valor calculado no servidor, limite de estoque, devolução ao estoque quando o gateway falha e pagamento aplicado uma única vez).

### Testando o webhook localmente

A Pagsmile precisa de uma URL pública para enviar o aviso. Com o [ngrok](https://ngrok.com/):

```bash
ngrok http 3000
# copie a URL https gerada para PUBLIC_API_URL no .env e reinicie a API
```

Sem isso, o pagamento continua funcionando pelo polling.

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | Sim | Conexão com o PostgreSQL |
| `JWT_SECRET` | Sim | Segredo do token (mínimo de 32 caracteres) |
| `JWT_EXPIRES_IN` | Não | Validade do token (padrão `1d`) |
| `CORS_ORIGIN` | Não | Origens permitidas, separadas por vírgula |
| `PUBLIC_API_URL` | Sim | URL pública da API, usada para montar o `notify_url` |
| `PAGSMILE_BASE_URL` | Não | Padrão: `https://gateway-test.pagsmile.com` |
| `PAGSMILE_APP_ID` | Sim | App ID da Pagsmile |
| `PAGSMILE_SECURITY_KEY` | Sim | Security key da Pagsmile |
| `PAGSMILE_WEBHOOK_SECRET` | Não | SecretKey para conferir a assinatura do webhook |
| `VITE_API_URL` | Não | URL da API usada pelo front (no build) |

A API valida essas variáveis ao subir e não inicia se faltar alguma obrigatória.

## Decisões de segurança

- **Credenciais** apenas em variáveis de ambiente; `.env` no `.gitignore` e `.env.example` só com placeholders.
- **Preço calculado no servidor**; o cliente não tem como alterar o valor.
- **Validação estrita:** campos não previstos no DTO são rejeitados; CPF validado pelos dígitos verificadores.
- **Webhook:** assinatura HMAC conferida e status sempre reconsultado na Pagsmile.
- **Senhas** com bcrypt; mensagem de login igual para e-mail inexistente e senha errada.
- **Rate limit:** 100 requisições por minuto por IP e 10 tentativas de login por minuto.
- **Privacidade:** pedido de outro usuário devolve 404; CPF mascarado nas respostas.
- **Erros:** respostas padronizadas; detalhes internos ficam só no log.
- **Valores em centavos** (inteiros), sem erro de arredondamento.

## Estrutura do projeto

```
api/src/
├── auth/        cadastro, login e guard JWT
├── events/      eventos
├── orders/      pedidos e regras de negócio
├── payments/    contrato PaymentGateway + implementação Pagsmile
├── webhooks/    recebimento dos avisos de pagamento
├── common/      filtro de erros e validador de CPF
├── config/      validação das variáveis de ambiente
└── prisma/      conexão com o banco
web/src/
├── pages/       Eventos, Login, Checkout, Pedido e Histórico
├── api.ts       cliente HTTP e tipos
├── auth.tsx     contexto de autenticação
└── ui.tsx       componentes visuais
```

## Uso de inteligência artificial

**Ferramentas utilizadas:** Claude (Anthropic), no chat do claude.ai.

**Etapas em que foram usadas:**
- Planejamento: usei a IA para comparar os dois gateways e discutir a stack. A decisão por Pagsmile, NestJS, Prisma e PostgreSQL foi minha, com base na documentação pública da Pagsmile e no que eu já conhecia de Node e Postgres.
- Implementação: usei a IA como pair programming para acelerar a escrita da estrutura dos módulos, dos DTOs, da integração com a Pagsmile e das telas do front.
- Testes: a IA ajudou a escrever os testes unitários a partir dos cenários que eu defini.
- Documentação: a IA ajudou a montar este README, que revisei e ajustei.

**Funcionalidades ou trechos desenvolvidos com auxílio:**
- Estrutura inicial da API (módulos auth, events, orders, payments e webhooks) e do front (páginas, cliente HTTP e componentes).
- Classe `PagsmileGateway`: montagem das requisições `/trade/pay` e `/trade/query` e verificação da assinatura HMAC do webhook.
- Regras do `OrdersService`: reserva de ingressos em transação, devolução ao estoque e mudança de status idempotente.
- Testes em `*.spec.ts`, Dockerfiles e `docker-compose.yml`.

**Finalidade:** ganhar velocidade dentro do prazo de 3 dias úteis. A IA cuidou da parte repetitiva (boilerplate, tipagens, estilização), e eu concentrei meu tempo nas decisões de arquitetura, nas regras de negócio e em validar a integração de ponta a ponta.

**Como o código foi revisado, validado e testado:**
- Li cada arquivo antes de incluir no projeto e ajustei o que não fazia sentido para a regra de negócio.
- Conferi os campos enviados e recebidos com a documentação oficial da Pagsmile (criação de Pix, consulta, notificação e status).
- Rodei os testes automatizados (`npm test`) e o build da API e do front.
- Testei manualmente o fluxo completo no sandbox: cadastro, login, compra, geração do QR Code, mudança de status e histórico.
- Testei os casos de erro: CPF inválido, quantidade acima do limite, campo de preço enviado pelo cliente, acesso ao pedido de outro usuário, gateway fora do ar e webhook repetido ou com assinatura inválida.


