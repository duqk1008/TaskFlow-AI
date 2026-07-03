/**
 * TypeScript declarations for sql.js 1.14.x
 * Minimal declarations for the types used by TaskFlow.
 */

declare module 'sql.js' {
  interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | Buffer | null) => Database;
  }

  interface QueryExecResult {
    columns: string[];
    values: any[][];
  }

  interface Statement {
    bind(params?: any[]): boolean;
    step(): boolean;
    getAsObject(params?: object): Record<string, any>;
    free(): boolean;
    reset(): void;
  }

  interface Database {
    run(sql: string, params?: any[]): Database;
    exec(sql: string): QueryExecResult[];
    prepare(sql: string): Statement;
    export(): Uint8Array;
    close(): void;
    getRowsModified(): number;
    // SQLite PRAGMA helper
    _pragma(sql: string, single?: boolean): any[];
  }

  interface InitOptions {
    locateFile?: (file: string) => string;
    wasmBinary?: ArrayBuffer | Uint8Array;
  }

  export type { SqlJsStatic, Database, Statement, QueryExecResult, InitOptions };

  export default function initSqlJs(options?: InitOptions): Promise<SqlJsStatic>;
}
