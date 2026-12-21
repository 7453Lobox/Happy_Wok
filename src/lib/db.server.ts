import mysql, { type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise';
let pool: Pool | undefined;
export function database() {
  const url = process.env['MYSQL_URL'];
  if (!url) throw new Error('Configura MYSQL_URL en el servidor');
  return pool ??= mysql.createPool({ uri: url, connectionLimit: 5, multipleStatements: false, timezone: 'Z', supportBigNumbers: true });
}
export async function rows<T>(conn: Pool | PoolConnection, sql: string, values: (string | number | boolean | null)[] = []): Promise<T[]> {
  const [result] = await conn.execute<RowDataPacket[]>(sql, values);
  return result as T[];
}
