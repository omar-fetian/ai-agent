import { AppDataSource } from './data-source';

const firstCustomerId = '11111111-1111-4111-8111-111111111111';
const secondCustomerId = '22222222-2222-4222-8222-222222222222';

async function seedDemoData() {
  await AppDataSource.initialize();
  const queryRunner = AppDataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    await queryRunner.query(
      `INSERT INTO customers (id, phone_number)
       VALUES ($1, $2), ($3, $4)
       ON CONFLICT (phone_number) DO NOTHING`,
      [firstCustomerId, '+15550100001', secondCustomerId, '+15550100002'],
    );

    const customers: Array<{ id: string; phone_number: string }> =
      await queryRunner.query(
        'SELECT id, phone_number FROM customers WHERE phone_number = ANY($1::varchar[])',
        [['+15550100001', '+15550100002']],
      );
    const customerIdByPhone = new Map(
      customers.map((customer) => [customer.phone_number, customer.id]),
    );
    const firstId = customerIdByPhone.get('+15550100001');
    const secondId = customerIdByPhone.get('+15550100002');
    if (firstId !== firstCustomerId || secondId !== secondCustomerId) {
      throw new Error(
        'The demo phone numbers already belong to different customer IDs; refusing to change ownership.',
      );
    }

    const tickets = [
      [
        firstId,
        42,
        'Sample Ticket Title',
        'This is a sample ticket description.',
        'open',
        'John Doe',
        '2026-01-01T09:00:00Z',
      ],
      [
        firstId,
        43,
        'Low water pressure',
        'Water pressure is low in the mornings.',
        'in-progress',
        'Sarah Wilson',
        '2026-01-02T09:00:00Z',
      ],
      [
        firstId,
        44,
        'Water meter reading',
        'The customer requested a review of the latest meter reading.',
        'closed',
        'Omar Hassan',
        '2026-01-03T09:00:00Z',
      ],
      [
        secondId,
        45,
        'Water supply interruption',
        'The customer reported an interruption in the water supply.',
        'open',
        'Maya Patel',
        '2026-01-04T09:00:00Z',
      ],
    ];

    for (const [
      customerId,
      ticketNumber,
      title,
      description,
      status,
      assignee,
      createdAt,
    ] of tickets) {
      await queryRunner.query(
        `INSERT INTO tickets
           (customer_id, ticket_number, title, description, status, assignee, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (customer_id, ticket_number) DO UPDATE SET
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           status = EXCLUDED.status,
           assignee = EXCLUDED.assignee,
           created_at = EXCLUDED.created_at`,
        [
          customerId,
          ticketNumber,
          title,
          description,
          status,
          assignee,
          createdAt,
        ],
      );
    }

    await queryRunner.commitTransaction();
    process.stdout.write('Seeded demo customers and tickets.\n');
  } catch (error) {
    await queryRunner.rollbackTransaction();
    throw error;
  } finally {
    await queryRunner.release();
    await AppDataSource.destroy();
  }
}

void seedDemoData().catch((error: unknown) => {
  console.error('Could not seed demo data:', error);
  process.exitCode = 1;
});
