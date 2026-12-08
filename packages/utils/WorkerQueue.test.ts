import { describe, it, expect, vi } from 'vitest'
import { WorkerQueue } from './WorkerQueue'

describe('WorkerQueue', () => {
  it('runs each job exactly once under a synchronous burst with high concurrency', async () => {
    const runs = new Map<number, number>()
    const q = new WorkerQueue<number>(
      async (n) => {
        runs.set(n, (runs.get(n) ?? 0) + 1)
        // Mimic a real worker: first await something already resolved
        // (e.g. a cached open), then do async I/O.
        await Promise.resolve()
        await new Promise((r) => setTimeout(r, 1))
      },
      128,
      { shouldRetry: () => false },
    )

    const jobs = Array.from({ length: 300 }, (_, i) => i)
    for (const j of jobs) q.push(j)

    await new Promise<void>((resolve) => {
      q.onIdle = () => resolve()
    })

    // Before the shift-before-await fix, the head job ran `workers` (128)
    // times in parallel while the rest ran once.
    for (const j of jobs) {
      expect(runs.get(j)).toBe(1)
    }
  })

  it('does not retry a failed job when shouldRetry vetoes it', async () => {
    const error = new Error('boom')
    const worker = vi.fn<(job: number) => Promise<void>>().mockRejectedValue(error)
    const retryAwait = vi.fn(() => 0)
    const q = new WorkerQueue<number>(worker, 1, { retryCount: 2, shouldRetry: () => false, retryAwait })
    q.onerror = vi.fn()
    const idle = new Promise<void>((resolve) => {
      q.onIdle = resolve
    })
    q.push(7)
    await idle
    expect(worker).toHaveBeenCalledTimes(1)
    expect(q.onerror).toHaveBeenCalledTimes(1)
    expect(q.onerror).toHaveBeenCalledWith(7, error)
    expect(retryAwait).not.toHaveBeenCalled()
  })

  it('ignores in-flight failures and further jobs after disposal', async () => {
    let reject!: (error: Error) => void
    const worker = vi.fn(() => new Promise<void>((_, rejectWorker) => { reject = rejectWorker }))
    const shouldRetry = vi.fn(() => false)
    const q = new WorkerQueue<number>(worker, 1, { shouldRetry })
    q.onerror = vi.fn()
    q.onIdle = vi.fn()
    q.push(1)
    q.push(2)
    q.dispose()
    q.push(3)
    reject(new Error('disposed worker failed'))
    await Promise.resolve()
    expect(worker).toHaveBeenCalledTimes(1)
    expect(shouldRetry).not.toHaveBeenCalled()
    expect(q.onerror).not.toHaveBeenCalled()
    expect(q.onIdle).not.toHaveBeenCalled()
  })

  it.each([0, 2])('retries a failing job up to the retry count (%s) then reports it', async (retryCount) => {
    const attempts = new Map<number, number>()
    const errored: number[] = []
    const q = new WorkerQueue<number>(
      async (n) => {
        attempts.set(n, (attempts.get(n) ?? 0) + 1)
        if (n === 7) throw new Error('boom')
      },
      4,
      { retryCount, retryAwait: () => 0, shouldRetry: () => true },
    )
    q.onerror = (job) => errored.push(job)

    for (let i = 0; i < 10; i++) q.push(i)
    await new Promise<void>((resolve) => {
      q.onIdle = () => resolve()
    })

    expect(errored).toEqual([7])
    // initial attempt + configured retries
    expect(attempts.get(7)).toBe(retryCount + 1)
    // every other job ran exactly once
    for (let i = 0; i < 10; i++) {
      if (i === 7) continue
      expect(attempts.get(i)).toBe(1)
    }
  })
})
