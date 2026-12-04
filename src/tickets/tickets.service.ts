import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Ticket } from '../tools/interfaces';
import { TicketEntity } from './ticket.entity';

@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(TicketEntity)
    private readonly tickets: Repository<TicketEntity>,
  ) {}

  async findCustomerTicket(
    ticketNumber: number,
    customerId: string,
  ): Promise<Ticket | null> {
    const ticket = await this.tickets.findOne({
      where: { ticketNumber, customer: { id: customerId } },
    });
    return ticket ? this.toTicketDetails(ticket) : null;
  }

  async findLatestCustomerTicket(customerId: string): Promise<Ticket | null> {
    const ticket = await this.tickets.findOne({
      where: { customer: { id: customerId } },
      order: { createdAt: 'DESC', ticketNumber: 'DESC' },
    });
    return ticket ? this.toTicketDetails(ticket) : null;
  }

  private toTicketDetails(ticket: TicketEntity): Ticket {
    return {
      Id: ticket.ticketNumber,
      title: ticket.title,
      description: ticket.description,
      status: ticket.status,
      assignee: ticket.assignee,
    };
  }
}
