import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { SLUG_PATTERN } from '../lib/slug';

// ---------------------------------------------------------------------------
// API pública de agendamento (sem login) — página /agendar/<slug>
//
// Regras de negócio:
// - Antecedência mínima: 2 horas. Janela máxima: 60 dias.
// - Grade de horários a cada 30 minutos, respeitando a duração do serviço.
// - Horário de trabalho vem de WorkSchedule do profissional; profissional
//   sem grade cadastrada usa o padrão seg–sáb 09:00–18:00 (documentado).
// - Agendamentos que bloqueiam: qualquer status exceto CANCELLED/NO_SHOW.
// - Agendamento público nasce PENDING (aguardando confirmação do salão)
//   com source WIDGET.
// - Fuso: horários de parede do salão em America/Sao_Paulo; a API recebe e
//   devolve instantes ISO (UTC).
// ---------------------------------------------------------------------------

const TIME_ZONE = 'America/Sao_Paulo';
const MIN_LEAD_MS = 2 * 60 * 60 * 1000;
const MAX_DAYS_AHEAD = 60;
const SLOT_STEP_MIN = 30;
const DEFAULT_SCHEDULE = { startTime: '09:00', endTime: '18:00', days: [1, 2, 3, 4, 5, 6] };

// Rate-limit simples em memória por IP (mesmo padrão do login em auth.ts).
const hits = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > max;
}

/** Converte data (YYYY-MM-DD) + hora de parede (HH:MM) em America/Sao_Paulo para instante UTC. */
function zonedToUtc(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  // Chute inicial como se fosse UTC, depois corrige pelo offset do fuso.
  let utc = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(utc));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    const offset = asUtc - utc;
    const corrected = Date.UTC(y, m - 1, d, hh, mm) - offset;
    if (corrected === utc) break;
    utc = corrected;
  }
  return new Date(utc);
}

function dayOfWeek(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function timeOf(minutes: number): string {
  const h = Math.floor(minutes / 60).toString().padStart(2, '0');
  const m = (minutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

const slugParams = z.object({ slug: z.string().regex(SLUG_PATTERN).max(80) });

const availabilityQuery = z.object({
  serviceId: z.string().min(1),
  professionalId: z.string().min(1).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const createPublicAppointment = z.object({
  serviceId: z.string().min(1),
  professionalId: z.string().min(1).optional().nullable(),
  startTime: z.string().datetime(),
  clientName: z.string().trim().min(2).max(120),
  clientPhone: z.string().trim().min(8).max(20),
  notes: z.string().trim().max(500).optional().nullable(),
});

async function findSalon(slug: string) {
  return prisma.establishment.findUnique({ where: { slug } });
}

/** Profissionais ativos que podem fazer o serviço (vínculo, se existir). */
async function eligibleProfessionals(establishmentId: string, serviceId: string) {
  const links = await prisma.serviceProfessional.findMany({
    where: { serviceId },
    select: { professionalId: true },
  });
  const linkedIds = links.map((l) => l.professionalId);
  return prisma.professional.findMany({
    where: {
      establishmentId,
      isActive: true,
      ...(linkedIds.length > 0 ? { id: { in: linkedIds } } : {}),
    },
    include: { workSchedules: { where: { isActive: true } } },
    orderBy: { name: 'asc' },
  });
}

type ProfessionalWithSchedule = Awaited<ReturnType<typeof eligibleProfessionals>>[number];

function workWindow(professional: ProfessionalWithSchedule, date: string) {
  const dow = dayOfWeek(date);
  if (professional.workSchedules.length === 0) {
    return DEFAULT_SCHEDULE.days.includes(dow)
      ? { start: minutesOf(DEFAULT_SCHEDULE.startTime), end: minutesOf(DEFAULT_SCHEDULE.endTime) }
      : null;
  }
  const schedule = professional.workSchedules.find((s) => s.dayOfWeek === dow);
  if (!schedule) return null;
  return { start: minutesOf(schedule.startTime), end: minutesOf(schedule.endTime) };
}

interface Slot { startTime: string; professionalId: string }

/**
 * Calcula os horários livres de um dia para um serviço.
 * Se professionalId for informado, só aquele profissional; senão, qualquer
 * profissional elegível (o slot carrega o primeiro livre).
 */
async function computeSlots(
  establishmentId: string,
  service: { id: string; duration: number },
  date: string,
  professionalId?: string,
): Promise<Slot[]> {
  const professionals = (await eligibleProfessionals(establishmentId, service.id))
    .filter((p) => !professionalId || p.id === professionalId);
  if (professionals.length === 0) return [];

  const dayStart = zonedToUtc(date, '00:00');
  const dayEnd = zonedToUtc(date, '23:59');
  const blocking = await prisma.appointment.findMany({
    where: {
      establishmentId,
      status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      startTime: { lt: dayEnd },
      endTime: { gt: dayStart },
    },
    select: { professionalId: true, startTime: true, endTime: true },
  });

  const earliest = Date.now() + MIN_LEAD_MS;
  const byStart = new Map<string, Slot>();

  for (const professional of professionals) {
    const window = workWindow(professional, date);
    if (!window) continue;
    for (let start = window.start; start + service.duration <= window.end; start += SLOT_STEP_MIN) {
      const slotStart = zonedToUtc(date, timeOf(start));
      const slotEnd = new Date(slotStart.getTime() + service.duration * 60000);
      if (slotStart.getTime() < earliest) continue;
      const conflict = blocking.some(
        (a) =>
          (a.professionalId === professional.id || a.professionalId === null) &&
          a.startTime < slotEnd &&
          a.endTime > slotStart,
      );
      if (conflict) continue;
      const key = slotStart.toISOString();
      if (!byStart.has(key)) byStart.set(key, { startTime: key, professionalId: professional.id });
    }
  }

  return [...byStart.values()].sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export async function publicRoutes(fastify: FastifyInstance) {
  // Dados públicos do salão + serviços + profissionais
  fastify.get('/public/:slug', async (request, reply) => {
    if (rateLimited(`get:${request.ip}`, 120, 60 * 1000)) {
      return reply.status(429).send({ error: 'Muitas requisições. Tente novamente em instantes.' });
    }
    const parsed = slugParams.safeParse(request.params);
    if (!parsed.success) return reply.status(404).send({ error: 'Salão não encontrado' });

    const salon = await findSalon(parsed.data.slug);
    if (!salon) return reply.status(404).send({ error: 'Salão não encontrado' });

    const [services, professionals] = await Promise.all([
      prisma.service.findMany({
        where: { establishmentId: salon.id, isActive: true },
        select: { id: true, name: true, description: true, category: true, duration: true, price: true },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      prisma.professional.findMany({
        where: { establishmentId: salon.id, isActive: true },
        select: {
          id: true, name: true, specialty: true,
          services: { select: { serviceId: true } },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    return reply.send({
      salon: {
        name: salon.name,
        slug: salon.slug,
        phone: salon.phone,
        city: salon.city,
        state: salon.state,
        address: salon.address,
      },
      services,
      professionals: professionals.map((p) => ({
        id: p.id,
        name: p.name,
        specialty: p.specialty,
        serviceIds: p.services.map((s) => s.serviceId),
      })),
    });
  });

  // Horários disponíveis de um dia
  fastify.get('/public/:slug/availability', async (request, reply) => {
    if (rateLimited(`get:${request.ip}`, 120, 60 * 1000)) {
      return reply.status(429).send({ error: 'Muitas requisições. Tente novamente em instantes.' });
    }
    const params = slugParams.safeParse(request.params);
    const query = availabilityQuery.safeParse(request.query);
    if (!params.success) return reply.status(404).send({ error: 'Salão não encontrado' });
    if (!query.success) return reply.status(400).send({ error: 'Parâmetros inválidos' });

    const salon = await findSalon(params.data.slug);
    if (!salon) return reply.status(404).send({ error: 'Salão não encontrado' });

    const service = await prisma.service.findFirst({
      where: { id: query.data.serviceId, establishmentId: salon.id, isActive: true },
      select: { id: true, duration: true },
    });
    if (!service) return reply.status(404).send({ error: 'Serviço não encontrado' });

    const maxDate = new Date(Date.now() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000);
    if (zonedToUtc(query.data.date, '00:00') > maxDate) {
      return reply.send({ date: query.data.date, slots: [] });
    }

    const slots = await computeSlots(salon.id, service, query.data.date, query.data.professionalId);
    return reply.send({ date: query.data.date, slots });
  });

  // Criar agendamento público
  fastify.post('/public/:slug/appointments', async (request, reply) => {
    if (rateLimited(`post:${request.ip}`, 10, 10 * 60 * 1000)) {
      return reply.status(429).send({ error: 'Muitas tentativas. Tente novamente em alguns minutos.' });
    }
    const params = slugParams.safeParse(request.params);
    const body = createPublicAppointment.safeParse(request.body);
    if (!params.success) return reply.status(404).send({ error: 'Salão não encontrado' });
    if (!body.success) return reply.status(400).send({ error: 'Dados inválidos', details: body.error.errors });

    const phoneDigits = body.data.clientPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      return reply.status(400).send({ error: 'Telefone inválido. Informe DDD + número.' });
    }

    const salon = await findSalon(params.data.slug);
    if (!salon) return reply.status(404).send({ error: 'Salão não encontrado' });

    const service = await prisma.service.findFirst({
      where: { id: body.data.serviceId, establishmentId: salon.id, isActive: true },
    });
    if (!service) return reply.status(404).send({ error: 'Serviço não encontrado' });

    const startTime = new Date(body.data.startTime);
    if (startTime.getTime() < Date.now() + MIN_LEAD_MS) {
      return reply.status(400).send({ error: 'Escolha um horário com pelo menos 2 horas de antecedência.' });
    }
    if (startTime.getTime() > Date.now() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000) {
      return reply.status(400).send({ error: 'Agendamento disponível para os próximos 60 dias.' });
    }

    // Revalida o horário contra a grade real (passado, grade de trabalho,
    // conflito) em vez de confiar no que o navegador mandou.
    const dateInSalon = new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(startTime);
    const slots = await computeSlots(
      salon.id,
      service,
      dateInSalon,
      body.data.professionalId || undefined,
    );
    const slot = slots.find((s) => s.startTime === startTime.toISOString());
    if (!slot) {
      return reply.status(409).send({ error: 'Esse horário não está mais disponível. Escolha outro.' });
    }

    const endTime = new Date(startTime.getTime() + service.duration * 60000);

    const appointment = await prisma.$transaction(async (tx) => {
      // Última checagem de conflito dentro da transação (corrida entre
      // duas clientes pegando o mesmo horário).
      const conflict = await tx.appointment.findFirst({
        where: {
          establishmentId: salon.id,
          status: { notIn: ['CANCELLED', 'NO_SHOW'] },
          OR: [{ professionalId: slot.professionalId }, { professionalId: null }],
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
        select: { id: true },
      });
      if (conflict) return null;

      // Vincula cliente pelo telefone dentro deste salão (compara só dígitos,
      // pois cadastros antigos podem estar formatados).
      const candidates = await tx.client.findMany({
        where: { establishmentId: salon.id },
        select: { id: true, phone: true },
      });
      const existing = candidates.find((c) => c.phone.replace(/\D/g, '') === phoneDigits);
      const client = existing
        ? await tx.client.update({
            where: { id: existing.id },
            data: { isActive: true },
            select: { id: true, name: true },
          })
        : await tx.client.create({
            data: {
              name: body.data.clientName,
              phone: phoneDigits,
              establishmentId: salon.id,
            },
            select: { id: true, name: true },
          });

      return tx.appointment.create({
        data: {
          clientId: client.id,
          serviceId: service.id,
          professionalId: slot.professionalId,
          startTime,
          endTime,
          status: 'PENDING',
          source: 'WIDGET',
          notes: body.data.notes || null,
          price: service.price,
          establishmentId: salon.id,
        },
        include: {
          service: { select: { name: true, duration: true, price: true } },
          professional: { select: { name: true } },
        },
      });
    }, { isolationLevel: 'Serializable' }).catch((error: unknown) => {
      // Conflito de serialização = outra cliente pegou o horário junto.
      if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'P2034') {
        return null;
      }
      throw error;
    });

    if (!appointment) {
      return reply.status(409).send({ error: 'Esse horário acabou de ser reservado. Escolha outro.' });
    }

    return reply.status(201).send({
      appointment: {
        id: appointment.id,
        status: appointment.status,
        startTime: appointment.startTime,
        endTime: appointment.endTime,
        service: appointment.service,
        professional: appointment.professional,
        salon: { name: salon.name, slug: salon.slug },
      },
    });
  });
}
