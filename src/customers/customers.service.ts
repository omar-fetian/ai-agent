import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from './customer.entity';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
  ) {}

  findByIdAndPhoneNumber(
    id: string,
    phoneNumber: string,
  ): Promise<Customer | null> {
    return this.customers.findOneBy({ id, phoneNumber });
  }
}
