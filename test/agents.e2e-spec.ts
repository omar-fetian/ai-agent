import { INestApplication } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { generateKeyPairSync } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AgentsModule } from '../src/agents/agents.module';
import { LlmService } from '../src/llm/llm.service';

describe('Customer ticket access', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const signer = new JwtService({
    privateKey,
    signOptions: {
      algorithm: 'RS256',
      issuer: 'test-issuer',
      audience: 'test-api',
    },
  });
  const generate = jest.fn();
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), AgentsModule],
    })
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: string) =>
          ({
            CUSTOMER_AUTH_PUBLIC_KEY: publicKey.export({
              type: 'spki',
              format: 'pem',
            }),
            CUSTOMER_AUTH_ISSUER: 'test-issuer',
            CUSTOMER_AUTH_AUDIENCE: 'test-api',
          })[key],
      })
      .overrideProvider(LlmService)
      .useValue({ generateResponseWithTools: generate })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => generate.mockReset());

  function token(accountId: string, expiresIn = 60) {
    return signer.sign(
      { sub: 'test-user', account_id: accountId },
      { expiresIn },
    );
  }

  function lookup(ticketId: number | null) {
    const call = {
      type: 'function_call',
      name: 'get_ticket_details',
      call_id: 'ticket-call',
      arguments: JSON.stringify({ ticketId }),
    };
    generate.mockResolvedValueOnce({ output: [call], toolCalls: [call] });
  }

  it.each([
    ['1000000123', 44],
    ['1000000456', 45],
    ['1000000999', null],
  ])(
    'looks up the latest ticket under verified account %s when no number is given',
    async (accountId, expectedId) => {
      lookup(null);
      generate.mockResolvedValueOnce({
        model: 'test-model',
        content: 'Here is your ticket update.',
      });
      await request(app.getHttpServer())
        .post('/agents/chat')
        .set('Authorization', `Bearer ${token(accountId)}`)
        .send({
          message: 'Can you follow up on my ticket?',
          accountId: '1000000456',
        })
        .expect(201);
      const output = JSON.parse(generate.mock.calls[1][0][2].output);
      expect(output.result).toBe('latest_ticket');
      if (expectedId === null) {
        expect(output.latestTicket).toBeNull();
      } else {
        expect(output.latestTicket).toMatchObject({ Id: expectedId });
      }
    },
  );

  it('rejects missing, invalid, and expired credentials before calling the model', async () => {
    const chat = () =>
      request(app.getHttpServer())
        .post('/agents/chat')
        .send({ message: 'Ticket 42' });
    await chat().expect(401);
    await chat().set('Authorization', 'Bearer invalid').expect(401);
    await chat()
      .set('Authorization', `Bearer ${token('1000000123', -60)}`)
      .expect(401);
    expect(generate).not.toHaveBeenCalled();
  });

  it('supplies full numbered ticket details to the model for the verified owner', async () => {
    lookup(42);
    generate.mockResolvedValueOnce({
      model: 'test-model',
      content:
        '👋 أهلاً بيك!\n\n- رقم التذكرة: *42*،\\n- المسؤول عنها: **\\"جون دو\\"**، وحالتها "مفتوحة". 😊',
    });
    await request(app.getHttpServer())
      .post('/agents/chat')
      .set('Authorization', `Bearer ${token('1000000123')}`)
      .send({ message: 'Who is ticket 42 assigned to?' })
      .expect(201)
      .expect({
        model: 'test-model',
        content:
          '\u200F👋 أهلاً بيك! رقم التذكرة: 42، المسؤول عنها: «جون دو»، وحالتها «مفتوحة». 😊',
      });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          output: JSON.stringify({
            Id: 42,
            title: 'Sample Ticket Title',
            description: 'This is a sample ticket description.',
            status: 'open',
            assignee: 'John Doe',
          }),
        }),
      ]),
      expect.any(String),
      'none',
    );
  });

  it('rejects oversized messages before calling the model', async () => {
    await request(app.getHttpServer())
      .post('/agents/chat')
      .set('Authorization', `Bearer ${token('1000000123')}`)
      .send({ message: 'x'.repeat(2001) })
      .expect(400);
    expect(generate).not.toHaveBeenCalled();
  });

  it('limits model requests per verified account', async () => {
    const chat = (accountId: string) =>
      request(app.getHttpServer())
        .post('/agents/chat')
        .set('Authorization', `Bearer ${token(accountId)}`)
        .send({ message: 'Hello' });
    generate.mockResolvedValue({
      model: 'test-model',
      content: 'أهلاً بيك!',
      toolCalls: [],
    });
    for (let count = 0; count < 20; count++) {
      await chat('1000000789').expect(201).expect('Cache-Control', 'no-store');
    }
    await chat('1000000789').expect(429);
    expect(generate).toHaveBeenCalledTimes(20);
    await chat('1000000790').expect(201);
  });

  it.each([
    [
      45,
      '1000000123',
      {
        Id: 44,
        title: 'Water meter reading',
        description:
          'The customer requested a review of the latest meter reading.',
        status: 'closed',
        assignee: 'Omar Hassan',
      },
    ],
    [999, '1000000999', null],
  ])(
    'scopes alternatives for unavailable ticket %s to the verified account',
    async (ticketId, accountId, latestTicket) => {
      lookup(ticketId);
      const reply = {
        model: 'test-model',
        content: latestTicket
          ? `I couldn't find ticket ${ticketId} on your account. Would you like to follow up on ticket 44?`
          : `I couldn't find ticket ${ticketId} on your account. Could you double-check the number?`,
      };
      generate.mockResolvedValueOnce(reply);
      await request(app.getHttpServer())
        .post('/agents/chat')
        .set('Authorization', `Bearer ${token(accountId)}`)
        .send({
          message: `Follow up on ticket ${ticketId}`,
          accountId: '1000000456',
        })
        .expect(201)
        .expect(reply);
      expect(generate).toHaveBeenCalledTimes(2);
      const toolOutput = generate.mock.calls[1][0][2].output;
      expect(JSON.parse(toolOutput)).toEqual({
        result: 'ticket_unavailable',
        requestedTicketId: ticketId,
        latestTicket,
      });
    },
  );
});
