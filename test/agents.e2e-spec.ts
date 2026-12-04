import { INestApplication, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getDataSourceToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { generateKeyPairSync } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { CustomersService } from '../src/customers/customers.service';
import { LlmService } from '../src/llm/llm.service';
import { TicketsService } from '../src/tickets/tickets.service';
import type { Ticket } from '../src/tools/interfaces';
import { ConversationsService } from '../src/conversations/conversations.service';
import type { Conversation } from '../src/conversations/conversation.entity';
import type { Message } from '../src/conversations/message.entity';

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
  const demoCustomers = {
    '1000000123': {
      id: '11111111-1111-4111-8111-111111111111',
      phoneNumber: '+15550100001',
    },
    '1000000456': {
      id: '22222222-2222-4222-8222-222222222222',
      phoneNumber: '+15550100002',
    },
    '1000000999': {
      id: '33333333-3333-4333-8333-333333333333',
      phoneNumber: '+15550100003',
    },
    '1000000789': {
      id: '44444444-4444-4444-8444-444444444444',
      phoneNumber: '+15550100004',
    },
    '1000000790': {
      id: '55555555-5555-4555-8555-555555555555',
      phoneNumber: '+15550100005',
    },
  } as const;
  const sampleTickets: Record<string, Ticket[]> = {
    '11111111-1111-4111-8111-111111111111': [
      {
        Id: 42,
        title: 'Sample Ticket Title',
        description: 'This is a sample ticket description.',
        status: 'open',
        assignee: 'John Doe',
      },
      {
        Id: 43,
        title: 'Low water pressure',
        description: 'Water pressure is low in the mornings.',
        status: 'in-progress',
        assignee: 'Sarah Wilson',
      },
      {
        Id: 44,
        title: 'Water meter reading',
        description:
          'The customer requested a review of the latest meter reading.',
        status: 'closed',
        assignee: 'Omar Hassan',
      },
    ],
    '22222222-2222-4222-8222-222222222222': [
      {
        Id: 45,
        title: 'Water supply interruption',
        description:
          'The customer reported an interruption in the water supply.',
        status: 'open',
        assignee: 'Maya Patel',
      },
    ],
  };
  const generate = jest.fn();
  const conversationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const storedConversations = new Map<
    string,
    { customerId: string; messages: Array<Pick<Message, 'role' | 'content'>> }
  >();
  const createConversation = jest.fn(async (customerId: string) => {
    storedConversations.set(conversationId, { customerId, messages: [] });
    return { id: conversationId } as Conversation;
  });
  const findOwnedConversation = jest.fn(
    async (id: string, customerId: string) => {
      const conversation = storedConversations.get(id);
      if (!conversation || conversation.customerId !== customerId) {
        throw new NotFoundException('Conversation not found');
      }
      return { id } as Conversation;
    },
  );
  const getRecentConversationMessages = jest.fn(
    async (id: string) => storedConversations.get(id)?.messages ?? [],
  );
  const saveTurn = jest.fn(
    async (
      id: string,
      customerId: string,
      userContent: string,
      assistantContent: string,
    ) => {
      const conversation = storedConversations.get(id);
      if (!conversation || conversation.customerId !== customerId) {
        throw new NotFoundException('Conversation not found');
      }
      conversation.messages.push(
        { role: 'user', content: userContent },
        { role: 'assistant', content: assistantContent },
      );
    },
  );
  const findCustomerByClaims = jest.fn(
    async (id: string, phoneNumber: string) =>
      Object.values(demoCustomers).find(
        (customer) =>
          customer.id === id && customer.phoneNumber === phoneNumber,
      ) ?? null,
  );
  const findCustomerTicket = jest.fn(
    async (ticketNumber: number, customerId: string) =>
      sampleTickets[customerId]?.find((ticket) => ticket.Id === ticketNumber) ??
      null,
  );
  const findLatestCustomerTicket = jest.fn(async (customerId: string) => {
    const tickets = sampleTickets[customerId] ?? [];
    return tickets.length ? tickets[tickets.length - 1] : null;
  });
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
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
      .overrideProvider(getDataSourceToken())
      .useValue({
        isInitialized: true,
        options: { type: 'postgres' },
        entityMetadatas: [],
        manager: {},
        destroy: jest.fn().mockResolvedValue(undefined),
        query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
        getRepository: jest.fn(() => ({})),
      })
      .overrideProvider(LlmService)
      .useValue({ generateResponseWithTools: generate })
      .overrideProvider(CustomersService)
      .useValue({ findByIdAndPhoneNumber: findCustomerByClaims })
      .overrideProvider(TicketsService)
      .useValue({ findCustomerTicket, findLatestCustomerTicket })
      .overrideProvider(ConversationsService)
      .useValue({
        createForCustomer: createConversation,
        findOwned: findOwnedConversation,
        getRecentMessages: getRecentConversationMessages,
        saveCompletedTurn: saveTurn,
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    generate.mockReset();
    findCustomerByClaims.mockClear();
    findCustomerTicket.mockClear();
    findLatestCustomerTicket.mockClear();
    storedConversations.clear();
    createConversation.mockClear();
    findOwnedConversation.mockClear();
    getRecentConversationMessages.mockClear();
    saveTurn.mockClear();
  });

  function token(account: string, expiresIn = 60, phoneOverride?: string) {
    const customer = demoCustomers[account as keyof typeof demoCustomers];
    return signer.sign(
      {
        sub: customer.id,
        phone_number: phoneOverride ?? customer.phoneNumber,
      },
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

  it('creates a conversation and sends prior turns with the next message', async () => {
    generate
      .mockResolvedValueOnce({
        model: 'test-model',
        content: 'Hello there.',
        toolCalls: [],
      })
      .mockResolvedValueOnce({
        model: 'test-model',
        content: 'Your name is Sam.',
        toolCalls: [],
      });

    const first = await request(app.getHttpServer())
      .post('/agents/chat')
      .set('Authorization', `Bearer ${token('1000000123')}`)
      .send({ message: 'Hello, my name is Sam.' })
      .expect(201);
    expect(first.body).toEqual({
      conversationId,
      model: 'test-model',
      content: 'Hello there.',
    });

    const second = await request(app.getHttpServer())
      .post('/agents/chat')
      .set('Authorization', `Bearer ${token('1000000123')}`)
      .send({
        conversationId: first.body.conversationId,
        message: 'What is my name?',
      })
      .expect(201);
    expect(second.body).toMatchObject({ conversationId });
    expect(generate.mock.calls[1][0]).toEqual([
      { role: 'user', content: 'Hello, my name is Sam.' },
      { role: 'assistant', content: 'Hello there.' },
      { role: 'user', content: 'What is my name?' },
    ]);
    expect(saveTurn).toHaveBeenCalledTimes(2);
  });

  it('does not allow another customer to continue a conversation', async () => {
    storedConversations.set(conversationId, {
      customerId: demoCustomers['1000000456'].id,
      messages: [],
    });

    await request(app.getHttpServer())
      .post('/agents/chat')
      .set('Authorization', `Bearer ${token('1000000123')}`)
      .send({ conversationId, message: 'Continue this chat' })
      .expect(404);
    expect(generate).not.toHaveBeenCalled();
  });

  it('does not save a message pair when the LLM request fails', async () => {
    generate.mockRejectedValueOnce(new Error('provider unavailable'));

    await request(app.getHttpServer())
      .post('/agents/chat')
      .set('Authorization', `Bearer ${token('1000000123')}`)
      .send({ message: 'Remember this message' })
      .expect(500);

    expect(saveTurn).not.toHaveBeenCalled();
    expect(storedConversations.get(conversationId)?.messages).toEqual([]);
  });

  it.each([
    ['1000000123', 44],
    ['1000000456', 45],
    ['1000000999', null],
  ])(
    'looks up the latest ticket for the JWT customer %s when no number is given',
    async (account, expectedId) => {
      lookup(null);
      generate.mockResolvedValueOnce({
        model: 'test-model',
        content: 'Here is your ticket update.',
      });
      await request(app.getHttpServer())
        .post('/agents/chat')
        .set('Authorization', `Bearer ${token(account)}`)
        .send({
          message: 'Can you follow up on my ticket?',
          customerId: '55555555-5555-4555-8555-555555555555',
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

  it('rejects missing, invalid, expired, and phone-mismatched credentials', async () => {
    const chat = () =>
      request(app.getHttpServer())
        .post('/agents/chat')
        .send({ message: 'Ticket 42' });
    await chat().expect(401);
    await chat().set('Authorization', 'Bearer invalid').expect(401);
    await chat()
      .set('Authorization', `Bearer ${token('1000000123', -60)}`)
      .expect(401);
    await chat()
      .set('Authorization', `Bearer ${token('1000000123', 60, '+15550109999')}`)
      .expect(401);
    expect(generate).not.toHaveBeenCalled();
  });

  it('supplies ticket details only for the JWT customer to the model', async () => {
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
        conversationId,
        model: 'test-model',
        content:
          '\u200F👋 أهلاً بيك! رقم التذكرة: 42، المسؤول عنها: «جون دو»، وحالتها «مفتوحة». 😊',
      });
    expect(findCustomerTicket).toHaveBeenCalledWith(
      42,
      demoCustomers['1000000123'].id,
    );
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          output: JSON.stringify(
            sampleTickets[demoCustomers['1000000123'].id][0],
          ),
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

  it('limits model requests per verified customer', async () => {
    const chat = (account: string) =>
      request(app.getHttpServer())
        .post('/agents/chat')
        .set('Authorization', `Bearer ${token(account)}`)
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
    'scopes alternatives for unavailable ticket %s to the JWT customer',
    async (ticketNumber, account, latestTicket) => {
      lookup(ticketNumber);
      const reply = {
        model: 'test-model',
        content: latestTicket
          ? `I couldn't find ticket ${ticketNumber} on your account. Would you like to follow up on ticket 44?`
          : `I couldn't find ticket ${ticketNumber} on your account. Could you double-check the number?`,
      };
      generate.mockResolvedValueOnce(reply);
      await request(app.getHttpServer())
        .post('/agents/chat')
        .set('Authorization', `Bearer ${token(account)}`)
        .send({
          message: `Follow up on ticket ${ticketNumber}`,
          customerId: '22222222-2222-4222-8222-222222222222',
        })
        .expect(201)
        .expect({ conversationId, ...reply });
      expect(generate).toHaveBeenCalledTimes(2);
      const toolOutput = generate.mock.calls[1][0][2].output;
      expect(JSON.parse(toolOutput)).toEqual({
        result: 'ticket_unavailable',
        requestedTicketId: ticketNumber,
        latestTicket,
      });
    },
  );

  it('resolves the customer using both the JWT UUID and phone number', async () => {
    generate.mockResolvedValueOnce({
      model: 'test-model',
      content: 'Hello.',
      toolCalls: [],
    });
    await request(app.getHttpServer())
      .post('/agents/chat')
      .set('Authorization', `Bearer ${token('1000000123')}`)
      .send({ message: 'Hello' })
      .expect(201);
    expect(findCustomerByClaims).toHaveBeenCalledWith(
      demoCustomers['1000000123'].id,
      demoCustomers['1000000123'].phoneNumber,
    );
  });
});
