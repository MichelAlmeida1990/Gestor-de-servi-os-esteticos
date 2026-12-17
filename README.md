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
- **Dashboard** — contadores e receita do mês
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
            services, appointments, transactions)
frontend/   Next.js (landing/login, registro e dashboard)
docs/       Documentação de processo, deploy e decisões técnicas
```

## Roadmap (ainda não existe)

- Página pública de agendamento online por salão (link para Instagram/WhatsApp)
- Lembretes e confirmações automáticas (WhatsApp/e-mail)
- Fechamento de atendimento com forma de pagamento, desconto e comissão calculada
- Caixa do dia (abertura/fechamento) e contas a pagar/receber
- Controle de produtos/estoque e pacotes de sessões
- Login da equipe com permissões por papel
- Relatórios (serviços mais vendidos, clientes para reativar)
- Recuperação de senha

O schema do banco já prevê produtos, pacotes, caixa e horários de
trabalho, mas essas áreas ainda não têm rotas nem telas.

## Licença

Proprietário — todos os direitos reservados.
