import sql from 'mssql';
import 'dotenv/config';
import { dbConfig } from '../../src/config/db';
import { applyBusinessIdConvention } from './business-id-convention';

async function main(): Promise<void> {
  if (process.env.BUSINESS_ID_BACKUP_VERIFIED !== 'true') {
    throw new Error('Verify a restorable database backup and set BUSINESS_ID_BACKUP_VERIFIED=true before migration.');
  }
  const pool = await sql.connect(dbConfig);
  try {
    await applyBusinessIdConvention(pool);
    console.log('Business ID migration applied.');
  } finally {
    await pool.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
