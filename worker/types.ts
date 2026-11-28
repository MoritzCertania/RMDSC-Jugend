// Minimale Typen fuer die Cloudflare-Bindings. Bewusst ohne
// @cloudflare/workers-types, damit Tests in Node dieselben Dateien laden.
export interface D1Result<T = Row> {
  results: T[];
  meta?: { changes?: number };
}
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Row>(): Promise<T | null>;
  all<T = Row>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}
export interface Env {
  DB: D1Database;
  ASSETS: { fetch(request: Request): Promise<Response> };
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  APP_ORIGIN?: string;
  CHATGPT_PLUGIN_URL?: string;
  INITIAL_ADMIN_EMAIL?: string;
  INITIAL_ADMIN_SECRET?: string;
}
export interface ExecutionContext {
  waitUntil(task: Promise<unknown>): void;
}
export type Row = Record<string, any>;
export type Role = "admin" | "youth" | "trainer" | "parent";
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
