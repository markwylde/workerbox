export type WorkerBoxOptions = {
  /** Use the built-in frame when omitted or null. */
  serverUrl?: string | null;
  /** @deprecated Use serverUrl. */
  scriptUrl?: string;
  appendVersion?: boolean;
  /** Allow browser defaults, block connections, or allow only listed origins. */
  networkAccess?: boolean | readonly string[];
  /** Milliseconds to wait for the worker handshake. Defaults to 10000. */
  startupTimeout?: number;
  /** Default deadline in milliseconds for run(). Zero disables the deadline. */
  timeout?: number;
  /** Deadline in milliseconds for each cross-boundary callback. */
  callbackTimeout?: number;
  maxPendingCalls?: number;
  maxCallbacks?: number;
  /** Maximum serialized payload length in UTF-16 code units. */
  maxMessageSize?: number;
};

export type RunOptions = { timeout?: number };

export type WorkerBox = {
  readonly state: 'ready' | 'failed' | 'destroyed';
  readonly options: Readonly<Required<Omit<WorkerBoxOptions, 'scriptUrl'>>>;
  run: <T = any>(code: string, scope?: object, options?: RunOptions) => Promise<T>;
  release: (callback: (...args: any[]) => unknown) => boolean;
  destroy: () => void;
};

export declare function createWorkerBox(options?: WorkerBoxOptions): Promise<WorkerBox>;
export default createWorkerBox;
