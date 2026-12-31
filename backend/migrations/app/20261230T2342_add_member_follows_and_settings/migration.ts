#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/2bc0c7698a29639c1f1f2a8985669d195bd17f2caaffb0755f915320f6f449a5/contract';
import endContract from '../../snapshots/2bc0c7698a29639c1f1f2a8985669d195bd17f2caaffb0755f915320f6f449a5/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e4467426b0708c057f44b48a60ef31f7f6f68d444c8a9e3dcc0c2f244b1349d6/contract';
import startContract from '../../snapshots/e4467426b0708c057f44b48a60ef31f7f6f68d444c8a9e3dcc0c2f244b1349d6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('accountSettings', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('followedChallenges', 'text[]', {
          notNull: true,
          default: lit([]),
          codecRef: { codecId: 'pg/text@1', many: true },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'User',
        constraint: 'User_followedChallenges_elem_not_null_85bc1bed',
        expression: 'array_position("followedChallenges", NULL) IS NULL',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
