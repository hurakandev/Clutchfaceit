export interface Persistence<T> {
  readonly driver: 'json' | 'sql';
  data: T;
  init(): Promise<void>;
  touch(): void;
  flush(): void | Promise<void>;
  close(): Promise<void>;
}
