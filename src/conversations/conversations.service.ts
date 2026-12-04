import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Customer } from '../customers/customer.entity';
import { Conversation } from './conversation.entity';
import { Message } from './message.entity';

export const MAX_HISTORY_MESSAGES = 20;

@Injectable()
export class ConversationsService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversations: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messages: Repository<Message>,
    private readonly dataSource: DataSource,
  ) {}

  createForCustomer(customerId: string): Promise<Conversation> {
    const conversation = this.conversations.create({
      id: randomUUID(),
      customer: { id: customerId } as Customer,
      channel: 'web',
      status: 'open',
    });
    return this.conversations.save(conversation);
  }

  async findOwned(
    conversationId: string,
    customerId: string,
  ): Promise<Conversation> {
    const conversation = await this.conversations.findOne({
      where: { id: conversationId, customer: { id: customerId } },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    return conversation;
  }

  async getRecentMessages(conversationId: string): Promise<Message[]> {
    const recent = await this.messages.find({
      where: { conversation: { id: conversationId } },
      order: { id: 'DESC' },
      take: MAX_HISTORY_MESSAGES,
    });
    return recent.reverse();
  }

  async saveCompletedTurn(
    conversationId: string,
    customerId: string,
    userContent: string,
    assistantContent: string,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const conversations = manager.getRepository(Conversation);
      const conversation = await conversations.findOne({
        where: { id: conversationId, customer: { id: customerId } },
      });
      if (!conversation) {
        throw new NotFoundException('Conversation not found');
      }

      const messages = manager.getRepository(Message);
      await messages.insert([
        { conversation, role: 'user', content: userContent },
        { conversation, role: 'assistant', content: assistantContent },
      ]);
      conversation.updatedAt = new Date();
      await conversations.save(conversation);
    });
  }
}
