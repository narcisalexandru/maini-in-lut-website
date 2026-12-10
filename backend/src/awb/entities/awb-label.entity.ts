import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('awb_label')
export class AwbLabel {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 40, unique: true })
  awbNumber: string;

  @Column({ length: 150, default: '' })
  recipientName: string;

  @Column({ type: 'bytea' })
  pdf: Buffer;

  @CreateDateColumn()
  createdAt: Date;
}
