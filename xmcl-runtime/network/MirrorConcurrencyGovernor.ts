import { IncomingHttpHeaders } from 'http'
import { DecoratorHandler, Dispatcher } from 'undici'

export interface MirrorConcurrencyGovernorOptions {
  /**
   * Connection cap a mirror starts with (and recovers back up to).
   * @default 16
   */
  initial?: number
  /**
   * Lowest cap a rate-limited mirror is ever throttled down to.
   * @default 4
   */
  floor?: number
  /**
   * How long after a 429 penalty a success starts adding connections back.
   * @default 60000
   */
  recoverAfterMs?: number
  /**
   * Clock injection for deterministic tests.
   * @default Date.now
   */
  now?: () => number
}

/**
 * Normalize an origin (or any URL-ish string) to a stable map key.
 * Falls back to the trimmed lowercase input when it is not a valid URL.
 */
function toOriginKey(origin: string): string {
  try {
    return new URL(origin).origin
  } catch {
    return origin.trim().toLowerCase()
  }
}

/**
 * Per-origin concurrency governor for mirror connection pools.
 *
 * A mirror answering `429 Too Many Requests` is being rate limited, so its
 * connection cap is halved (never below `floor`) and the penalty time is
 * recorded. After `recoverAfterMs` without a new penalty, every success
 * (<400) adds one connection back, up to `initial`: a recovered mirror ramps
 * up gradually instead of being flooded again at full concurrency.
 */
export class MirrorConcurrencyGovernor {
  /** Connection cap a mirror starts with (and recovers back up to). */
  readonly initial: number
  /** Lowest cap a rate-limited mirror is ever throttled down to. */
  readonly floor: number
  /** Quiet period after a 429 before successes start recovering the cap. */
  readonly recoverAfterMs: number

  private readonly now: () => number
  private readonly limits = new Map<string, number>()
  private readonly penalizedAt = new Map<string, number>()

  constructor(options: MirrorConcurrencyGovernorOptions = {}) {
    this.initial = Math.max(1, Math.floor(options.initial ?? 16))
    this.floor = Math.min(this.initial, Math.max(1, Math.floor(options.floor ?? 4)))
    this.recoverAfterMs = Math.max(0, options.recoverAfterMs ?? 60_000)
    this.now = options.now ?? Date.now
  }

  /** Current connection cap for the origin. */
  get(origin: string): number {
    return this.limits.get(toOriginKey(origin)) ?? this.initial
  }

  /**
   * Feed an observed response status for the origin. `429` penalizes the
   * mirror; a success after the recovery window gives one connection back.
   * Other statuses are neutral.
   */
  onStatus(origin: string, status: number): void {
    const key = toOriginKey(origin)
    const current = this.limits.get(key) ?? this.initial
    if (status === 429) {
      this.limits.set(key, Math.max(this.floor, Math.floor(current / 2)))
      this.penalizedAt.set(key, this.now())
      return
    }
    if (status >= 400) return
    const penalizedAt = this.penalizedAt.get(key)
    if (penalizedAt === undefined) return
    if (this.now() - penalizedAt < this.recoverAfterMs) return
    this.limits.set(key, Math.min(this.initial, current + 1))
  }
}

/**
 * Dispatcher handler decorator that reports the response status of a mirror
 * request to the governor. All other events pass through untouched.
 */
export class MirrorStatusHandler extends DecoratorHandler {
  constructor(
    handler: Dispatcher.DispatchHandler,
    readonly onStatus: (status: number) => void,
  ) {
    super(handler)
  }

  onResponseStart(
    controller: Dispatcher.DispatchController,
    statusCode: number,
    headers: IncomingHttpHeaders,
    statusMessage?: string,
  ): void {
    try {
      this.onStatus(statusCode)
    } catch {
      // Observing a status must never break the download itself.
    }
    // @ts-ignore -- the undici runtime DecoratorHandler forwards onResponseStart.
    super.onResponseStart(controller, statusCode, headers, statusMessage)
  }
}
