# BeautyFlow — Gestão para Salões de Beleza

Sistema web de agendamento e gestão para salões de beleza e manicure:
agenda, clientes, profissionais, serviços e financeiro em um só lugar,
com dados isolados por estabelecimento.

> **Estado atual:** MVP funcional em evolução. As funcionalidades abaixo
> são as que existem hoje no código. Itens de roadmap estão separados no
> final, sem promessa de entrega.

## O que funciona hoje

- **Conta e acesso** — registro do salão, login com JWT (expira em 7 dias),
  rate-limit de tentativas de login, senha com hash bcrypt
- **Agenda** — agendamentos por dia/mês, filtro por profissional, status
  (pendente, confirmado, em atendimento, concluído, cancelado, falta),
  encaixes permitidos; ao concluir, gera histórico da cliente e lança a
  receita no financeiro automaticamente
- **Clientes** — cadastro, histórico de atendimentos e anotações,
  estatísticas por cliente
- **Profissionais** — cadastro com especialidade e percentual de comissão
- **Serviços** — cadastro com categoria, duração e preço, com catálogo
  inicial de serviços de salão/manicure
- **Financeiro** — receitas e despesas, totais e saldo do período,
  filtro por profissional
- **Dashboard** — contadores, receita do mês e o link público de
  agendamento do salão (copiar/compartilhar no WhatsApp)
- **Página pública de agendamento** — cada salão tem um endereço próprio
  (`/agendar/<slug>`, gerado do nome no registro e editável via API):
  a cliente escolhe serviço, profissional (ou qualquer um), dia e horário
  livre de verdade (grade de trabalho do profissional, duração do serviço,
  agendamentos existentes e antecedência mínima de 2 horas) e envia o
  pedido com nome e telefone. O agendamento nasce **pendente** na agenda do
  salão, vinculado à cliente pelo telefone. Sem login, com rate-limit e sem
  expor dados internos ou de outros salões
- **Isolamento multi-salão** — cada estabelecimento só acessa os próprios
  dados, incluindo validação de todas as referências entre registros

## Stack

| Camada | Tecnologia |
| --- | --- |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Node.js, Fastify 5, TypeScript, Zod |
| Banco | PostgreSQL via Prisma 6 |
| Auth | JWT + bcrypt, helmet, CORS restrito ao frontend |

## Como rodar localmente

Pré-requisitos: Node.js 20+ e PostgreSQL.

```bash
# Backend
cd backend
cp .env.example .env        # preencha DATABASE_URL e JWT_SECRET
npm install
npx prisma db push          # cria as tabelas
npm run prisma:seed         # opcional: salão demo + 31 serviços
npm run dev                 # API em http://localhost:3001

# Frontend (outro terminal)
cd frontend
cp .env.example .env.local  # NEXT_PUBLIC_API_URL=http://localhost:3001
npm install
npm run dev                 # http://localhost:3000
```

> ⚠️ O seed cria um usuário de demonstração com senha conhecida.
> **Nunca rode o seed em produção.**

## Estrutura

```
backend/    API Fastify + Prisma (rotas: auth, clients, professionals,
            services, appointments, transactions, public)
frontend/   Next.js (landing/login, registro, dashboard e /agendar/<slug>)
docs/       Documentação de processo, deploy e decisões técnicas
```

## Roadmap (ainda não existe)

- Lembretes e confirmações automáticas (WhatsApp/e-mail)
- Fechamento de atendimento com forma de pagamento, desconto e comissão calculada
- Caixa do dia (abertura/fechamento) e contas a pagar/receber
- Controle de produtos/estoque e pacotes de sessões
- Login da equipe com permissões por papel
- Relatórios (serviços mais vendidos, clientes para reativar)
- Recuperação de senha

O schema do banco já prevê produtos, pacotes e caixa, mas essas áreas
ainda não têm rotas nem telas. Horários de trabalho são usados pela página
pública de agendamento (profissional sem grade cadastrada usa o padrão
seg–sáb 09h–18h); a tela para editar a grade ainda não existe.

## Demo pública (deploy gratuito)

A demo de apresentação roda em Netlify (frontend) + Render (API) + Neon
(PostgreSQL), tudo nos planos gratuitos. A configuração já está no repo
(`netlify.toml` e `render.yaml`); o passo a passo completo, na ordem certa
de criação das contas, está em [`docs/DEPLOY_DEMO.md`](docs/DEPLOY_DEMO.md).

O seed exclusivo da demo (`npm run prisma:seed:demo`, em `backend/`) cria um
salão fictício de apresentação com página pública
`/agendar/studio-bella-demo`. A senha do login demo vem da variável
`DEMO_ADMIN_PASSWORD` — nunca fica no código — e o seed só roda quando
`DEMO_SEED=true`. Não use esse seed em banco de cliente real.

## Licença

Proprietário — todos os direitos reservados.
