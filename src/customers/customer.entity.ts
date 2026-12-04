import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('customers')
export class Customer {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ name: 'phone_number', type: 'varchar', length: 16, unique: true })
  phoneNumber: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
