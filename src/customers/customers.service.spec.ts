import { getRepositoryToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { Customer } from './customer.entity';
import { CustomersService } from './customers.service';

describe('CustomersService', () => {
  it('requires both the customer UUID and phone number to match', async () => {
    const findOneBy = jest.fn().mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      phoneNumber: '+15550100001',
    });
    const module = await Test.createTestingModule({
      providers: [
        CustomersService,
        { provide: getRepositoryToken(Customer), useValue: { findOneBy } },
      ],
    }).compile();

    await expect(
      module
        .get(CustomersService)
        .findByIdAndPhoneNumber(
          '11111111-1111-4111-8111-111111111111',
          '+15550100001',
        ),
    ).resolves.toMatchObject({ phoneNumber: '+15550100001' });
    expect(findOneBy).toHaveBeenCalledWith({
      id: '11111111-1111-4111-8111-111111111111',
      phoneNumber: '+15550100001',
    });
    await module.close();
  });
});
