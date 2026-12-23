import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type ScanRunStatus = 'queued' | 'running' | 'done' | 'error';

@Entity('scan_runs')
export class ScanRun {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Index()
  @Column()
  userId: number;

  @Column({ type: 'varchar', length: 20, default: 'queued' })
  status: ScanRunStatus;

  @Column({ type: 'text', array: true, default: '{}' })
  portals: string[];

  @Column({ type: 'int', default: 0 })
  jobsFound: number;

  @Column({ type: 'jsonb', nullable: true })
  result: Record<string, unknown> | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
