#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/2af9c24eb8e09231ccf887c2b5a28447de95b3c80923604a324ccbb38e18c225/contract';
import endContract from '../../snapshots/2af9c24eb8e09231ccf887c2b5a28447de95b3c80923604a324ccbb38e18c225/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/2bc0c7698a29639c1f1f2a8985669d195bd17f2caaffb0755f915320f6f449a5/contract';
import startContract from '../../snapshots/2bc0c7698a29639c1f1f2a8985669d195bd17f2caaffb0755f915320f6f449a5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'BillingTransaction',
        column: col('note', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'BillingTransaction',
        column: col('periodMonths', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('subscriptionRecheckAt', 'timestamptz', {
          codecRef: { codecId: 'pg/timestamptz-string@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
