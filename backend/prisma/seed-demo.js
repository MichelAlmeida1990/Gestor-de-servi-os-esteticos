/**
 * Seed EXCLUSIVO da demo pública do BeautyFlow.
 *
 * - Cria um salão fictício de apresentação (dados inventados, nenhum dado real).
 * - A senha do login demo vem da variável DEMO_ADMIN_PASSWORD (mín. 12
 *   caracteres), definida no painel da hospedagem. Nada de senha no código.
 * - Idempotente: pode rodar de novo sem duplicar salão, serviços,
 *   profissionais, clientes ou agendamentos de exemplo.
 * - Nunca rode isto num banco de cliente real.
 */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const DEMO_SLUG = 'studio-bella-demo';
const MARKER = '[demo-seed]';

function atDayOffset(days, hourUtc, minute = 0) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hourUtc, minute, 0, 0);
  return date;
}

async function main() {
  const email = (process.env.DEMO_ADMIN_EMAIL || 'demo@beautyflow.app').trim().toLowerCase();
  const password = process.env.DEMO_ADMIN_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error(
      'DEMO_ADMIN_PASSWORD ausente ou curta demais (mínimo 12 caracteres). ' +
        'Defina a senha do login demo no painel da hospedagem antes de rodar o seed.',
    );
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await prisma.user.upsert({
    where: { email },
    update: { password: hashedPassword, name: 'Dona do Studio Bella (demo)' },
    create: {
      email,
      password: hashedPassword,
      name: 'Dona do Studio Bella (demo)',
      role: 'OWNER',
    },
  });

  let establishment = await prisma.establishment.findUnique({ where: { slug: DEMO_SLUG } });
  if (!establishment) {
    establishment = await prisma.establishment.create({
      data: {
        name: 'Studio Bella Unhas & Beleza',
        slug: DEMO_SLUG,
        phone: '(11) 97777-0000',
        email: 'contato@studiobella.demo',
        city: 'São Paulo',
        state: 'SP',
        ownerId: user.id,
      },
    });
  } else if (establishment.ownerId !== user.id) {
    establishment = await prisma.establishment.update({
      where: { id: establishment.id },
      data: { ownerId: user.id },
    });
  }

  const servicesData = [
    { name: 'Manicure completa', duration: 60, price: 45, category: 'Unhas' },
    { name: 'Pedicure completa', duration: 60, price: 50, category: 'Unhas' },
    { name: 'Mão e pé', duration: 90, price: 80, category: 'Unhas' },
    { name: 'Esmaltação em gel', duration: 90, price: 75, category: 'Unhas' },
    { name: 'Alongamento em fibra', duration: 150, price: 160, category: 'Unhas' },
    { name: 'Manutenção de alongamento', duration: 90, price: 95, category: 'Unhas' },
    { name: 'Design de sobrancelhas', duration: 30, price: 40, category: 'Estética' },
    { name: 'Limpeza de pele', duration: 90, price: 130, category: 'Estética' },
    { name: 'Corte feminino', duration: 60, price: 85, category: 'Cabelo' },
    { name: 'Escova', duration: 45, price: 55, category: 'Cabelo' },
  ];

  const services = {};
  for (const data of servicesData) {
    let service = await prisma.service.findFirst({
      where: { establishmentId: establishment.id, name: data.name },
    });
    if (!service) {
      service = await prisma.service.create({
        data: {
          ...data,
          description: `${data.name} no Studio Bella (serviço fictício da demo).`,
          establishmentId: establishment.id,
        },
      });
    }
    services[data.name] = service;
  }

  const professionalsData = [
    { name: 'Camila Duarte', specialty: 'Manicure e alongamento', commission: 40 },
    { name: 'Juliana Prado', specialty: 'Unhas em gel e pedicure', commission: 35 },
    { name: 'Renata Alves', specialty: 'Cabelo e estética', commission: 45 },
  ];

  const professionals = {};
  for (const data of professionalsData) {
    let professional = await prisma.professional.findFirst({
      where: { establishmentId: establishment.id, name: data.name },
      include: { workSchedules: true },
    });
    if (!professional) {
      professional = await prisma.professional.create({
        data: {
          ...data,
          phone: '(11) 96666-0000',
          establishmentId: establishment.id,
          workSchedules: {
            create: [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
              dayOfWeek,
              startTime: '09:00',
              endTime: '18:00',
            })),
          },
        },
        include: { workSchedules: true },
      });
    } else if (professional.workSchedules.length === 0) {
      await prisma.workSchedule.createMany({
        data: [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          professionalId: professional.id,
          dayOfWeek,
          startTime: '09:00',
          endTime: '18:00',
        })),
      });
    }
    professionals[data.name] = professional;
  }

  const clientsData = [
    { name: 'Fernanda Costa', phone: '(11) 95555-1001' },
    { name: 'Mariana Lopes', phone: '(11) 95555-1002' },
    { name: 'Beatriz Santos', phone: '(11) 95555-1003' },
    { name: 'Aline Ferreira', phone: '(11) 95555-1004' },
    { name: 'Patrícia Gomes', phone: '(11) 95555-1005' },
  ];

  const clients = {};
  for (const data of clientsData) {
    let client = await prisma.client.findFirst({
      where: { establishmentId: establishment.id, phone: data.phone },
    });
    if (!client) {
      client = await prisma.client.create({
        data: { ...data, establishmentId: establishment.id, notes: `${MARKER} cliente fictícia` },
      });
    }
    clients[data.name] = client;
  }

  // Agendamentos de exemplo em horários de Brasília (UTC-3): 13h UTC = 10h BRT.
  const appointmentsData = [
    {
      key: 'amanha-mao-e-pe',
      client: 'Fernanda Costa',
      service: 'Mão e pé',
      professional: 'Camila Duarte',
      start: atDayOffset(1, 13),
      status: 'CONFIRMED',
      source: 'WIDGET',
    },
    {
      key: 'amanha-gel',
      client: 'Mariana Lopes',
      service: 'Esmaltação em gel',
      professional: 'Juliana Prado',
      start: atDayOffset(1, 16),
      status: 'PENDING',
      source: 'WIDGET',
    },
    {
      key: 'depois-alongamento',
      client: 'Beatriz Santos',
      service: 'Alongamento em fibra',
      professional: 'Camila Duarte',
      start: atDayOffset(2, 14),
      status: 'CONFIRMED',
      source: 'WHATSAPP',
    },
    {
      key: 'ontem-manicure',
      client: 'Aline Ferreira',
      service: 'Manicure completa',
      professional: 'Juliana Prado',
      start: atDayOffset(-1, 15),
      status: 'COMPLETED',
      source: 'MANUAL',
    },
  ];

  for (const item of appointmentsData) {
    const service = services[item.service];
    const notes = `${MARKER} ${item.key}`;
    const existing = await prisma.appointment.findFirst({
      where: { establishmentId: establishment.id, notes },
    });
    if (!existing) {
      await prisma.appointment.create({
        data: {
          clientId: clients[item.client].id,
          serviceId: service.id,
          professionalId: professionals[item.professional].id,
          establishmentId: establishment.id,
          startTime: item.start,
          endTime: new Date(item.start.getTime() + service.duration * 60_000),
          status: item.status,
          source: item.source,
          price: service.price,
          notes,
        },
      });
    }
  }

  const incomeDescription = `${MARKER} manicure completa (exemplo)`;
  const existingIncome = await prisma.transaction.findFirst({
    where: { establishmentId: establishment.id, description: incomeDescription },
  });
  if (!existingIncome) {
    await prisma.transaction.create({
      data: {
        type: 'INCOME',
        amount: services['Manicure completa'].price,
        description: incomeDescription,
        paymentMethod: 'PIX',
        clientId: clients['Aline Ferreira'].id,
        professionalId: professionals['Juliana Prado'].id,
        establishmentId: establishment.id,
      },
    });
  }

  console.log('✅ Seed de demo concluído (dados fictícios).');
  console.log(`🔗 Página pública: /agendar/${DEMO_SLUG}`);
  console.log(`👤 Login demo: ${email} (senha definida em DEMO_ADMIN_PASSWORD)`);
  console.log('⚠️ Desligue DEMO_SEED e apague DEMO_ADMIN_PASSWORD após o primeiro deploy.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
