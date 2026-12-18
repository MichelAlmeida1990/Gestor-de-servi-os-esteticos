import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma';

const createProfessionalSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().optional().nullable(),
  phone: z.string().min(10),
  specialty: z.string().optional().nullable(),
  commission: z.number().min(0).max(100).default(0),
});

const updateProfessionalSchema = createProfessionalSchema.partial();

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const workSchedulesSchema = z.object({
  schedules: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        startTime: z.string().regex(timePattern, 'Horário inicial inválido (HH:MM)'),
        endTime: z.string().regex(timePattern, 'Horário final inválido (HH:MM)'),
        isActive: z.boolean().default(true),
      }),
    )
    .max(7)
    .refine(
      (items) => new Set(items.map((i) => i.dayOfWeek)).size === items.length,
      { message: 'Dia da semana repetido na grade' },
    )
    .refine(
      (items) => items.every((i) => i.endTime > i.startTime),
      { message: 'Horário final deve ser depois do inicial' },
    ),
});

export async function professionalRoutes(fastify: FastifyInstance) {
  // Listar profissionais
  fastify.get('/professionals', {
    preHandler: [fastify.authenticate],
  }, async (request, reply) => {
    const userId = request.user.userId;
    
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { establishments: true },
    });

    if (!user || !user.establishments[0]) {
      return reply.status(404).send({ error: 'Estabelecimento não encontrado' });
    }

    const professionals = await prisma.professional.findMany({
      where: {
        establishmentId: user.establishments[0].id,
      },
      include: {
        workSchedules: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return reply.send({ professionals });
  });

  // Criar profissional
  fastify.post('/professionals', {
    preHandler: [fastify.authenticate],
  }, async (request, reply) => {
    try {
      const userId = request.user.userId;
      const body = createProfessionalSchema.parse(request.body);

      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { establishments: true },
      });

      if (!user || !user.establishments[0]) {
        return reply.status(404).send({ error: 'Estabelecimento não encontrado' });
      }

      const professional = await prisma.professional.create({
        data: {
          name: body.name,
          email: body.email || null,
          phone: body.phone,
          specialty: body.specialty || null,
          commission: body.commission,
          establishmentId: user.establishments[0].id,
        },
      });

      return reply.status(201).send({ professional });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          error: 'Dados inválidos',
          details: error.errors,
        });
      }
      return reply.status(500).send({ error: 'Erro ao criar profissional' });
    }
  });

  // Buscar profissional por ID
  fastify.get('/professionals/:id', {
    preHandler: [fastify.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.user.userId;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { establishments: true },
    });

    if (!user || !user.establishments[0]) {
      return reply.status(404).send({ error: 'Estabelecimento não encontrado' });
    }

    const professional = await prisma.professional.findFirst({
      where: {
        id,
        establishmentId: user.establishments[0].id,
      },
      include: {
        workSchedules: true,
        services: {
          include: {
            service: true,
          },
        },
      },
    });

    if (!professional) {
      return reply.status(404).send({ error: 'Profissional não encontrado' });
    }

    return reply.send({ professional });
  });

  // Atualizar profissional
  fastify.put('/professionals/:id', {
    preHandler: [fastify.authenticate],
  }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const userId = request.user.userId;
      const body = updateProfessionalSchema.parse(request.body);

      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { establishments: true },
      });

      if (!user || !user.establishments[0]) {
        return reply.status(404).send({ error: 'Estabelecimento não encontrado' });
      }

      const professional = await prisma.professional.updateMany({
        where: {
          id,
          establishmentId: user.establishments[0].id,
        },
        data: {
          ...(body.name && { name: body.name }),
          ...(body.email !== undefined && { email: body.email || null }),
          ...(body.phone && { phone: body.phone }),
          ...(body.specialty !== undefined && { specialty: body.specialty || null }),
          ...(body.commission !== undefined && { commission: body.commission }),
        },
      });

      if (professional.count === 0) {
        return reply.status(404).send({ error: 'Profissional não encontrado' });
      }

      const updatedProfessional = await prisma.professional.findUnique({
        where: { id },
      });

      return reply.send({ professional: updatedProfessional });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          error: 'Dados inválidos',
          details: error.errors,
        });
      }
      return reply.status(500).send({ error: 'Erro ao atualizar profissional' });
    }
  });

  // Substituir grade de horários do profissional
  // A página pública de agendamento usa esta grade; sem grade cadastrada,
  // vale o padrão seg–sáb 09:00–18:00 (ver routes/public.ts).
  fastify.put('/professionals/:id/work-schedules', {
    preHandler: [fastify.authenticate],
  }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const userId = request.user.userId;
      const body = workSchedulesSchema.parse(request.body);

      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { establishments: true },
      });

      if (!user || !user.establishments[0]) {
        return reply.status(404).send({ error: 'Estabelecimento não encontrado' });
      }

      // Isolamento: só edita profissional do próprio estabelecimento.
      const professional = await prisma.professional.findFirst({
        where: { id, establishmentId: user.establishments[0].id },
        select: { id: true },
      });

      if (!professional) {
        return reply.status(404).send({ error: 'Profissional não encontrado' });
      }

      const workSchedules = await prisma.$transaction(async (tx) => {
        await tx.workSchedule.deleteMany({ where: { professionalId: id } });
        if (body.schedules.length > 0) {
          await tx.workSchedule.createMany({
            data: body.schedules.map((s) => ({
              professionalId: id,
              dayOfWeek: s.dayOfWeek,
              startTime: s.startTime,
              endTime: s.endTime,
              isActive: s.isActive,
            })),
          });
        }
        return tx.workSchedule.findMany({
          where: { professionalId: id },
          orderBy: { dayOfWeek: 'asc' },
        });
      });

      return reply.send({ workSchedules });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          error: 'Dados inválidos',
          details: error.errors,
        });
      }
      return reply.status(500).send({ error: 'Erro ao salvar grade de horários' });
    }
  });

  // Deletar profissional
  fastify.delete('/professionals/:id', {
    preHandler: [fastify.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.user.userId;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { establishments: true },
    });

    if (!user || !user.establishments[0]) {
      return reply.status(404).send({ error: 'Estabelecimento não encontrado' });
    }

    const professional = await prisma.professional.deleteMany({
      where: {
        id,
        establishmentId: user.establishments[0].id,
      },
    });

    if (professional.count === 0) {
      return reply.status(404).send({ error: 'Profissional não encontrado' });
    }

    return reply.status(204).send();
  });
}








