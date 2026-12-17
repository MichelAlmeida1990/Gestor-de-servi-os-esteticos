import { prisma } from './prisma';

/**
 * Garante que toda referência (FK) enviada pelo cliente pertence ao
 * estabelecimento do usuário autenticado. Sem isso, um salão consegue
 * apontar agendamento/transação para cliente, profissional, serviço ou
 * agendamento de outro salão e receber os dados dele na resposta (IDOR).
 * Retorna o nome do recurso inválido, ou null se estiver tudo certo.
 */
export async function findForeignReference(
  establishmentId: string,
  refs: {
    clientId?: string | null;
    professionalId?: string | null;
    serviceId?: string | null;
    appointmentId?: string | null;
  },
): Promise<string | null> {
  if (refs.clientId) {
    const found = await prisma.client.findFirst({
      where: { id: refs.clientId, establishmentId },
      select: { id: true },
    });
    if (!found) return 'Cliente';
  }
  if (refs.professionalId) {
    const found = await prisma.professional.findFirst({
      where: { id: refs.professionalId, establishmentId },
      select: { id: true },
    });
    if (!found) return 'Profissional';
  }
  if (refs.serviceId) {
    const found = await prisma.service.findFirst({
      where: { id: refs.serviceId, establishmentId },
      select: { id: true },
    });
    if (!found) return 'Serviço';
  }
  if (refs.appointmentId) {
    const found = await prisma.appointment.findFirst({
      where: { id: refs.appointmentId, establishmentId },
      select: { id: true },
    });
    if (!found) return 'Agendamento';
  }
  return null;
}
