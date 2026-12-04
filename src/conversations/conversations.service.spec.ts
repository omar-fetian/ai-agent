import { NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { Conversation } from './conversation.entity';
import { Message } from './message.entity';
import {
  ConversationsService,
  MAX_HISTORY_MESSAGES,
} from './conversations.service';

describe('ConversationsService', () => {
  let service: ConversationsService;
  let conversations: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };
  let messages: { find: jest.Mock };
  let messageWrites: { insert: jest.Mock };

  beforeEach(async () => {
    conversations = {
      findOne: jest.fn(),
      create: jest.fn((value) => value),
      save: jest.fn((value) => Promise.resolve(value)),
    };
    messages = { find: jest.fn() };
    messageWrites = { insert: jest.fn() };
    const manager = {
      getRepository: (entity: unknown) =>
        entity === Conversation ? conversations : messageWrites,
    };
    const dataSource = {
      transaction: jest.fn((callback) => callback(manager)),
    };
    const module = await Test.createTestingModule({
      providers: [
        ConversationsService,
        { provide: getRepositoryToken(Conversation), useValue: conversations },
        { provide: getRepositoryToken(Message), useValue: messages },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();
    service = module.get(ConversationsService);
  });

  it('limits history to the newest 20 messages and returns them chronologically', async () => {
    const newestFirst = Array.from(
      { length: MAX_HISTORY_MESSAGES },
      (_, i) => ({
        id: MAX_HISTORY_MESSAGES - i,
        role: i % 2 ? 'assistant' : 'user',
        content: `message-${MAX_HISTORY_MESSAGES - i}`,
      }),
    );
    messages.find.mockResolvedValue(newestFirst);

    const result = await service.getRecentMessages(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    );

    expect(messages.find).toHaveBeenCalledWith({
      where: {
        conversation: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
      },
      order: { id: 'DESC' },
      take: MAX_HISTORY_MESSAGES,
    });
    expect(result[0].id).toBe(1);
    expect(result.at(-1)?.id).toBe(MAX_HISTORY_MESSAGES);
  });

  it('hides conversations that are not owned by the requesting customer', async () => {
    conversations.findOne.mockResolvedValue(null);

    await expect(
      service.findOwned(
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        '11111111-1111-4111-8111-111111111111',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(conversations.findOne).toHaveBeenCalledWith({
      where: {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        customer: { id: '11111111-1111-4111-8111-111111111111' },
      },
    });
  });

  it('writes a completed user and assistant turn together', async () => {
    const conversation = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      updatedAt: new Date(0),
    };
    conversations.findOne.mockResolvedValue(conversation);

    await service.saveCompletedTurn(
      conversation.id,
      '11111111-1111-4111-8111-111111111111',
      'Hello',
      'Hi there.',
    );

    expect(messageWrites.insert).toHaveBeenCalledWith([
      { conversation, role: 'user', content: 'Hello' },
      { conversation, role: 'assistant', content: 'Hi there.' },
    ]);
    expect(conversations.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: conversation.id }),
    );
    expect(conversation.updatedAt.getTime()).toBeGreaterThan(0);
  });
});
