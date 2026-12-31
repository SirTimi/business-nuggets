#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2af9c24eb8e09231ccf887c2b5a28447de95b3c80923604a324ccbb38e18c225/contract';
import startContract from '../../snapshots/2af9c24eb8e09231ccf887c2b5a28447de95b3c80923604a324ccbb38e18c225/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/47b598d19caeea9007d7991a89413918115ee822c967f6a3421dd132fe0d1636/contract';
import endContract from '../../snapshots/47b598d19caeea9007d7991a89413918115ee822c967f6a3421dd132fe0d1636/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'BillingTransaction',
        column: col('authorizationCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'BillingTransaction',
        column: col('authorizationEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'BillingTransaction',
        column: col('autoRenew', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'BillingTransaction',
        column: col('cardLabel', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('renewalNoticeKey', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
