#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/49d7923478ba7c0f9de920943c5e3a547e2aa94d454c432f5d9feffe9735b132/contract';
import startContract from '../../snapshots/49d7923478ba7c0f9de920943c5e3a547e2aa94d454c432f5d9feffe9735b132/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e4467426b0708c057f44b48a60ef31f7f6f68d444c8a9e3dcc0c2f244b1349d6/contract';
import endContract from '../../snapshots/e4467426b0708c057f44b48a60ef31f7f6f68d444c8a9e3dcc0c2f244b1349d6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'AuditLog',
        column: col('ipAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
