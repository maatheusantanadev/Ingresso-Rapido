import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const count = await prisma.event.count();
  if (count > 0) {
    console.log('Eventos já existem, seed ignorado.');
    return;
  }

  const inDays = (d: number) => new Date(Date.now() + d * 24 * 60 * 60 * 1000);

  await prisma.event.createMany({
    data: [
      {
        title: 'Noite de Forró no Centro',
        description: 'Trio pé de serra ao vivo, das 20h à meia-noite.',
        venue: 'Centro de Abastecimento, Feira de Santana',
        startsAt: inDays(10),
        priceCents: 3000,
        ticketsAvailable: 150,
      },
      {
        title: 'Workshop: APIs com NestJS',
        description: 'Quatro horas de prática construindo uma API do zero.',
        venue: 'Online',
        startsAt: inDays(15),
        priceCents: 4990,
        ticketsAvailable: 40,
      },
      {
        title: 'Stand-up na Praça',
        description: 'Três comediantes locais, entrada com ingresso numerado.',
        venue: 'Teatro Municipal',
        startsAt: inDays(21),
        priceCents: 2500,
        ticketsAvailable: 5,
      },
    ],
  });
  console.log('Seed concluído.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
