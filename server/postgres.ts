import { MessageChannel, receiveMessageOnPort, Worker } from 'node:worker_threads';
import type { SQLInputValue } from 'node:sqlite';

type QueryResult = {
  rows: Record<string, unknown>[];
  changes: number;
};
type Reply = { result: QueryResult } | { error: string };

function postgresQuery(sql: string) {
  let position = 0;
  return sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|\?|\browid\b/gi, (token) => {
    if (token === '?') return `$${++position}`;
    if (token.toLowerCase() === 'rowid') return '_runly_order';
    return token;
  });
}

// The repository uses synchronous queries and transactions. A dedicated worker owns
// the asynchronous Postgres client so those transaction boundaries stay intact.
export class PostgresDatabase {
  private readonly worker: Worker;
  private readonly port: MessageChannel['port1'];
  private unavailable = false;

  constructor(connectionString: string) {
    const { port1, port2 } = new MessageChannel();
    this.port = port1;
    const workerFile = import.meta.url.endsWith('.ts')
      ? 'postgres-worker.ts'
      : 'postgres-worker.js';
    this.worker = new Worker(new URL(workerFile, import.meta.url), {
      workerData: { connectionString, port: port2 },
      transferList: [port2],
    });
    this.worker.on('message', () => {
      // Losing the connection releases the worker's single-instance lock.
      // Restart instead of continuing background work without ownership.
      this.unavailable = true;
      console.error('Runly lost its PostgreSQL connection. Restarting is required.');
      process.exit(1);
    });
    this.worker.on('error', () => {
      this.unavailable = true;
      console.error('Runly PostgreSQL worker failed. Restarting is required.');
      process.exit(1);
    });
    this.worker.unref();
    this.port.unref();
    try {
      this.request('open');
    } catch (error) {
      this.closeWorker();
      throw error;
    }
  }

  private request(action: 'open' | 'query' | 'close', sql?: string, args?: SQLInputValue[]) {
    if (this.unavailable) throw new Error('Runly PostgreSQL connection is unavailable');
    const ready = new Int32Array(new SharedArrayBuffer(4));
    this.port.postMessage({ action, sql, args, ready });
    if (Atomics.wait(ready, 0, 0, 20000) === 'timed-out') {
      this.closeWorker();
      if (action === 'query') this.restartRequired();
      throw new Error('Runly PostgreSQL operation timed out');
    }
    const reply = receiveMessageOnPort(this.port)?.message as Reply | undefined;
    if (!reply) {
      this.closeWorker();
      if (action === 'query') this.restartRequired();
      throw new Error('Runly PostgreSQL worker returned no result');
    }
    if ('error' in reply) throw new Error(reply.error);
    return reply.result;
  }

  exec(sql: string) {
    this.request('query', sql);
  }

  prepare(sql: string) {
    const statement = postgresQuery(sql);
    const execute = (...args: SQLInputValue[]) => this.request('query', statement, args);
    return {
      get: (...args: SQLInputValue[]) => execute(...args).rows[0],
      all: (...args: SQLInputValue[]) => execute(...args).rows,
      run: (...args: SQLInputValue[]) => ({ changes: execute(...args).changes }),
    };
  }

  close() {
    try {
      if (!this.unavailable) this.request('close');
    } finally {
      this.closeWorker();
    }
  }

  private closeWorker() {
    this.unavailable = true;
    this.port.close();
    void this.worker.terminate();
  }

  private restartRequired() {
    setImmediate(() => process.exit(1)).unref();
  }
}
