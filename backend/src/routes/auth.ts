import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { hashPassword, comparePassword } from '../lib/auth';
import { generateUniqueSlug, SLUG_PATTERN } from '../lib/slug';

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(2),
  phone: z.string().optional(),
  establishmentName: z.string().min(2),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// Rate-limit simples em memória para login: 10 tentativas falhas por
// email+IP em 15 minutos. (Em produção com múltiplas instâncias, trocar
// por @fastify/rate-limit com store compartilhado.)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export async function authRoutes(fastify: FastifyInstance) {
  // Registro
  fastify.post('/auth/register', async (request, reply) => {
    try {
      const body = registerSchema.parse(request.body);

      // Verificar se email já existe
      const existingUser = await prisma.user.findUnique({
        where: { email: body.email },
      });

      if (existingUser) {
        return reply.status(400).send({
          error: 'Email já cadastrado',
        });
      }

      // Hash da senha
      const hashedPassword = await hashPassword(body.password);

      // Criar usuário e estabelecimento
      const user = await prisma.user.create({
        data: {
          email: body.email,
          password: hashedPassword,
          name: body.name,
          phone: body.phone || null,
          establishments: {
            create: {
              name: body.establishmentName,
              slug: await generateUniqueSlug(body.establishmentName),
            },
          },
        },
        include: {
          establishments: true,
        },
      });

      // Gerar token JWT
      const token = fastify.jwt.sign({
        userId: user.id,
        email: user.email,
        role: user.role,
      }, { expiresIn: '7d' });

      return reply.status(201).send({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
        establishment: user.establishments[0],
        token,
      });
    } catch (error) {
      console.error('Erro no registro:', error);
      
      // Tratamento específico para erros do Prisma
      if (error && typeof error === 'object' && 'code' in error) {
        const prismaError = error as { code: string; message: string };
        if (prismaError.code === 'P2002') {
          return reply.status(400).send({
            error: 'Email já cadastrado',
          });
        }
        if (prismaError.code === 'P1001') {
          return reply.status(500).send({
            error: 'Erro ao conectar com o banco de dados. Verifique se o banco está rodando.',
          });
        }
      }
      
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          error: 'Dados inválidos',
          details: error.errors,
        });
      }
      
      return reply.status(500).send({
        error: 'Erro ao criar conta',
        message: error instanceof Error ? error.message : 'Erro desconhecido',
      });
    }
  });

  // Login
  fastify.post('/auth/login', async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);

      const attemptKey = `${body.email.toLowerCase()}:${request.ip}`;
      const now = Date.now();
      const attempts = loginAttempts.get(attemptKey);
      if (attempts && attempts.resetAt > now && attempts.count >= LOGIN_MAX_ATTEMPTS) {
        return reply.status(429).send({
          error: 'Muitas tentativas de login. Tente novamente em alguns minutos.',
        });
      }
      const registerFailure = () => {
        const current = loginAttempts.get(attemptKey);
        if (!current || current.resetAt <= now) {
          loginAttempts.set(attemptKey, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
        } else {
          current.count += 1;
        }
      };

      // Buscar usuário
      const user = await prisma.user.findUnique({
        where: { email: body.email },
        include: {
          establishments: true,
        },
      });

      if (!user) {
        registerFailure();
        return reply.status(401).send({
          error: 'Email ou senha inválidos',
        });
      }

      // Verificar senha
      const isValidPassword = await comparePassword(body.password, user.password);

      if (!isValidPassword) {
        registerFailure();
        return reply.status(401).send({
          error: 'Email ou senha inválidos',
        });
      }

      loginAttempts.delete(attemptKey);

      // Gerar token JWT
      const token = fastify.jwt.sign({
        userId: user.id,
        email: user.email,
        role: user.role,
      }, { expiresIn: '7d' });

      return reply.send({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
        establishment: user.establishments[0] || null,
        token,
      });
    } catch (error) {
      console.error('Erro no login:', error);
      
      // Tratamento específico para erros do Prisma
      if (error && typeof error === 'object' && 'code' in error) {
        const prismaError = error as { code: string; message: string };
        if (prismaError.code === 'P1001') {
          return reply.status(500).send({
            error: 'Erro ao conectar com o banco de dados. Verifique se o banco está rodando.',
          });
        }
        if (prismaError.code === 'P2002') {
          return reply.status(400).send({
            error: 'Email já cadastrado',
          });
        }
      }
      
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          error: 'Dados inválidos',
          details: error.errors,
        });
      }
      
      // Log detalhado do erro para debug
      const errorMessage = error instanceof Error ? error.message : 'Erro desconhecido';
      const errorStack = error instanceof Error ? error.stack : undefined;
      console.error('Erro detalhado no login:', { errorMessage, errorStack, error });
      
      return reply.status(500).send({
        error: 'Erro ao fazer login',
        message: errorMessage,
      });
    }
  });

  // Verificar token (me)
  fastify.get('/auth/me', {
    preHandler: [fastify.authenticate],
  }, async (request, reply) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: request.user.userId },
        include: {
          establishments: true,
        },
      });

      if (!user) {
        return reply.status(404).send({
          error: 'Usuário não encontrado',
        });
      }

      return reply.send({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          phone: user.phone,
          role: user.role,
          establishments: user.establishments,
        },
        establishment: user.establishments[0] || null,
      });
    } catch (error) {
      console.error('Erro em /auth/me:', error);
      
      // Tratamento específico para erros do Prisma
      if (error && typeof error === 'object' && 'code' in error) {
        const prismaError = error as { code: string; message: string };
        if (prismaError.code === 'P1001') {
          return reply.status(500).send({
            error: 'Erro ao conectar com o banco de dados. Verifique se o banco está rodando.',
          });
        }
      }
      
      // Log detalhado do erro para debug
      const errorMessage = error instanceof Error ? error.message : 'Erro desconhecido';
      const errorStack = error instanceof Error ? error.stack : undefined;
      console.error('Erro detalhado em /auth/me:', { errorMessage, errorStack, error });
      
      return reply.status(500).send({
        error: 'Erro ao buscar usuário',
        message: errorMessage,
      });
    }
  });

  // Editar o slug público do salão (/agendar/<slug>)
  fastify.put('/auth/establishment/slug', {
    preHandler: [fastify.authenticate],
  }, async (request, reply) => {
    const body = z.object({
      slug: z.string().trim().toLowerCase().regex(SLUG_PATTERN).min(3).max(60),
    }).safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Slug inválido. Use letras minúsculas, números e hífens.' });
    }
    const user = await prisma.user.findUnique({
      where: { id: request.user.userId },
      include: { establishments: true },
    });
    if (!user || !user.establishments[0]) {
      return reply.status(404).send({ error: 'Estabelecimento não encontrado' });
    }
    const taken = await prisma.establishment.findUnique({ where: { slug: body.data.slug } });
    if (taken && taken.id !== user.establishments[0].id) {
      return reply.status(409).send({ error: 'Esse endereço já está em uso por outro salão.' });
    }
    const establishment = await prisma.establishment.update({
      where: { id: user.establishments[0].id },
      data: { slug: body.data.slug },
    });
    return reply.send({ establishment });
  });
}
