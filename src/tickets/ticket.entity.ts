import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Customer } from '../customers/customer.entity';

@Entity('tickets')
@Unique('UQ_tickets_customer_ticket_number', ['customer', 'ticketNumber'])
@Index('IDX_tickets_customer_created', [
  'customer',
  'createdAt',
  'ticketNumber',
])
export class TicketEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Customer, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @Column({ name: 'ticket_number', type: 'integer' })
  ticketNumber: number;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  status: string;

  @Column({ type: 'text' })
  assignee: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
