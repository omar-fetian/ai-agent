import { getRepositoryToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { TicketEntity } from './ticket.entity';
import { TicketsService } from './tickets.service';

describe('TicketsService', () => {
  let service: TicketsService;
  let findOne: jest.Mock;

  beforeEach(async () => {
    findOne = jest.fn();
    const module = await Test.createTestingModule({
      providers: [
        TicketsService,
        {
          provide: getRepositoryToken(TicketEntity),
          useValue: { findOne },
        },
      ],
    }).compile();
    service = module.get(TicketsService);
  });

  it('looks up a ticket under the verified customer and returns model fields', async () => {
    findOne.mockResolvedValue({
      ticketNumber: 42,
      title: 'Low pressure',
      description: 'Pressure drops in the morning.',
      status: 'open',
      assignee: 'John Doe',
    });

    await expect(
      service.findCustomerTicket(42, '11111111-1111-4111-8111-111111111111'),
    ).resolves.toEqual({
      Id: 42,
      title: 'Low pressure',
      description: 'Pressure drops in the morning.',
      status: 'open',
      assignee: 'John Doe',
    });
    expect(findOne).toHaveBeenCalledWith({
      where: {
        ticketNumber: 42,
        customer: { id: '11111111-1111-4111-8111-111111111111' },
      },
    });
  });

  it('finds the latest ticket for a customer using creation time', async () => {
    findOne.mockResolvedValue(null);

    await expect(
      service.findLatestCustomerTicket('11111111-1111-4111-8111-111111111111'),
    ).resolves.toBeNull();
    expect(findOne).toHaveBeenCalledWith({
      where: { customer: { id: '11111111-1111-4111-8111-111111111111' } },
      order: { createdAt: 'DESC', ticketNumber: 'DESC' },
    });
  });
});
