# Deploy da demo pública — Netlify + Render + Neon (grátis)

Objetivo: colocar uma demo do BeautyFlow no ar para apresentar a salões,
sem custo e sem cartão. São três contas gratuitas, todas com login pelo
GitHub. Nenhum segredo vai para o código: tudo é variável de ambiente nos
painéis.

| Camada | Serviço | Arquivo no repo |
| --- | --- | --- |
| Frontend (Next.js) | Netlify Free | `netlify.toml` |
| Backend (Fastify) | Render Free | `render.yaml` (Blueprint) |
| Banco (PostgreSQL) | Neon Free | migrations em `backend/prisma/migrations/` |

> ⚠️ O backend gratuito do Render "dorme" após ~15 minutos sem tráfego e
> leva cerca de 1 minuto para acordar. Antes de apresentar, abra o link da
> demo uns 2 minutos antes. O primeiro upgrade que vale a pena, quando
> houver cliente pagante, é o Render Starter (US$ 7/mês), que elimina o sono.

## Ordem de criação (importante)

A ordem abaixo evita retrabalho: primeiro o banco, depois a API, depois o
front, e por último um ajuste de CORS na API com a URL final do front.

### 1. Neon — banco PostgreSQL

1. Crie a conta em https://neon.com (login com GitHub).
2. Crie um projeto novo, escolhendo a região da América do Sul
   (São Paulo), se estiver disponível no plano gratuito.
3. Na tela do projeto, copie a **connection string** (começa com
   `postgresql://`). Ela é a variável `DATABASE_URL` do Render.
   Não compartilhe nem commite essa string.
   Guia oficial: https://neon.com/docs/get-started/signing-up

### 2. Render — API pelo Blueprint

1. Crie a conta em https://render.com (login com GitHub) e autorize o
   acesso ao repositório `Gestor-de-servi-os-esteticos`.
2. Em **New → Blueprint**, selecione o repositório. O Render lê o
   `render.yaml` da raiz e propõe o serviço `beautyflow-api-demo`.
3. Preencha as variáveis pedidas:
   - `DATABASE_URL`: a connection string do Neon.
   - `FRONTEND_URL`: por enquanto `http://localhost:3000`
     (será trocada no passo 4 pela URL do Netlify).
   - `DEMO_SEED`: mude para `true` **só neste primeiro deploy**.
   - `DEMO_ADMIN_PASSWORD`: invente uma senha forte para o login demo
     (mínimo 12 caracteres) e guarde-a. O login demo é
     `demo@beautyflow.app`.
   - `JWT_SECRET` é gerado automaticamente pelo Render.
4. Confirme a criação. No primeiro start, a API roda
   `prisma migrate deploy` (cria as tabelas no Neon) e o seed de demo
   (salão fictício Studio Bella, página pública
   `/agendar/studio-bella-demo`).
5. Quando o deploy ficar verde, abra
   `https://beautyflow-api-demo.onrender.com/health` e confira
   `{"status":"ok",...}`. Copie a URL pública da API (sem barra final).
   Docs oficiais: https://render.com/docs/infrastructure-as-code

### 3. Netlify — frontend

1. Crie a conta em https://www.netlify.com (login com GitHub).
2. **Add new site → Import an existing project → GitHub** e selecione o
   repositório. O `netlify.toml` já define pasta (`frontend`), comando de
   build e o plugin do Next.js.
3. Antes do primeiro deploy (ou em **Site settings → Environment
   variables**), crie:
   - `NEXT_PUBLIC_API_URL` = URL pública da API no Render, sem barra no
     final (ex.: `https://beautyflow-api-demo.onrender.com`).
4. Faça o deploy e copie a URL final do site
   (ex.: `https://beautyflow-demo.netlify.app`).

### 4. Fechar o CORS e desligar o seed

1. Volte ao Render, em **Environment**, troque `FRONTEND_URL` pela URL
   final do Netlify (sem barra no final) e salve — isso dispara um novo
   deploy.
2. No mesmo painel, volte `DEMO_SEED` para `false` e **apague**
   `DEMO_ADMIN_PASSWORD`. O salão demo já está criado; o seed não precisa
   rodar de novo.
3. Teste no celular:
   - Página pública: `https://<site>.netlify.app/agendar/studio-bella-demo`
     — escolha serviço, profissional e horário e envie um pedido.
   - Painel: entre com `demo@beautyflow.app` e a senha que você definiu;
     o pedido deve aparecer na agenda como pendente.

## Cuidados

- O seed de demo cria **dados fictícios** e um login conhecido por quem
  tiver a senha. Ele serve para apresentação, não para cliente real.
  Nunca rode `prisma:seed:demo` (nem o seed de desenvolvimento) num banco
  de salão pagante.
- Se um dia o banco já tiver sido criado via `prisma db push` (sem
  migrations), marque as migrations como aplicadas antes do deploy:
  `npx prisma migrate resolve --applied 20261217000000_init` e
  `npx prisma migrate resolve --applied 20261217120000_add_establishment_slug`.
  Num Neon novo, isso não é necessário.
- Custos: R$ 0 nos planos gratuitos. Se estourar o free do Netlify, o site
  pausa até o próximo ciclo, sem cobrança surpresa.
