type TDatabaseValue = string | number | boolean | Date | Uint8Array | string[] | null;

/** Database operations used by the application and its embedded database tests. */
export interface IDatabaseQuery {
  query<Row>(sql: string, values?: TDatabaseValue[]): Promise<{
    rows: Row[];
    rowCount: number | null;
  }>;
}

export interface IDatabaseTransaction extends IDatabaseQuery {
  release(): void;
}

export interface ITransactionalDatabase {
  connect(): Promise<IDatabaseTransaction>;
}
