import type { DataSourceOptions } from 'typeorm';
import { Conversation } from '../conversations/conversation.entity';
import { Message } from '../conversations/message.entity';
import { Customer } from '../customers/customer.entity';
import { AddConversationHistory1796370190891 } from './migrations/AddConversationHistory1796370190891';
import { InitialCustomerAndTicketTables1764883200000 } from './migrations/InitialCustomerAndTicketTables1764883200000';
import { TicketEntity } from '../tickets/ticket.entity';

export function getDatabaseOptions(): DataSourceOptions {
  return {
    type: 'postgres',
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? '5432'),
    username: process.env.DB_USERNAME ?? 'postgres',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'ai_agent',
    entities: [Customer, TicketEntity, Conversation, Message],
    migrations: [
      InitialCustomerAndTicketTables1764883200000,
      AddConversationHistory1796370190891,
    ],
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    connectTimeoutMS: 5000,
  };
}
