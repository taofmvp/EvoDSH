import { materializeJson } from '../core/json.js'
import type { EvaluationBudgets } from './artifacts.js'
import { assertCondition } from './validation.js'

export type MetricName =
  | 'modelVisibleToolCalls'
  | 'compositeInvocations'
  | 'primitiveDispatches'
  | 'failedPrimitiveDispatches'
  | 'inputTokens'
  | 'outputTokens'
  | 'wallTimeMs'

export type MetricUnit = 'count' | 'token' | 'millisecond'

export type MetricValue =
  | Readonly<{ readonly name: MetricName; readonly unit: MetricUnit; readonly availability: 'available'; readonly value: number }>
  | Readonly<{ readonly name: MetricName; readonly unit: MetricUnit; readonly availability: 'unavailable'; readonly reason: string }>

const METRIC_UNITS: Readonly<Record<MetricName, MetricUnit>> = Object.freeze({
  modelVisibleToolCalls: 'count',
  compositeInvocations: 'count',
  primitiveDispatches: 'count',
  failedPrimitiveDispatches: 'count',
  inputTokens: 'token',
  outputTokens: 'token',
  wallTimeMs: 'millisecond',
})

export const METRIC_NAMES = Object.freeze(Object.keys(METRIC_UNITS) as MetricName[])
export const REQUIRED_COUNTER_NAMES = Object.freeze([
  'modelVisibleToolCalls',
  'compositeInvocations',
  'primitiveDispatches',
  'failedPrimitiveDispatches',
] as const)

export class EvaluationBudgetExceeded extends Error {
  readonly metric: (typeof REQUIRED_COUNTER_NAMES)[number]
  readonly limit: number

  constructor(metric: (typeof REQUIRED_COUNTER_NAMES)[number], limit: number) {
    super(`evaluation budget exceeded for ${metric}: ${limit}`)
    this.name = 'EvaluationBudgetExceeded'
    this.metric = metric
    this.limit = limit
  }
}

export class RunMetricRecorder {
  readonly #budgets: EvaluationBudgets
  readonly #counts = new Map<(typeof REQUIRED_COUNTER_NAMES)[number], number>()
  #sealed = false

  constructor(budgets: EvaluationBudgets) {
    this.#budgets = budgets
    for (const name of REQUIRED_COUNTER_NAMES) this.#counts.set(name, 0)
    Object.freeze(this)
  }

  #increment(name: (typeof REQUIRED_COUNTER_NAMES)[number], limit: number): void {
    assertCondition(!this.#sealed, 'run metrics are sealed')
    const next = (this.#counts.get(name) ?? 0) + 1
    this.#counts.set(name, next)
    if (next > limit) throw new EvaluationBudgetExceeded(name, limit)
  }

  recordModelVisibleToolCall(options: { readonly composite: boolean }): void {
    this.#increment('modelVisibleToolCalls', this.#budgets.maxModelVisibleToolCalls)
    if (options.composite) this.#increment('compositeInvocations', this.#budgets.maxCompositeInvocations)
  }

  recordPrimitiveDispatch(options: { readonly failed?: boolean } = {}): void {
    this.#increment('primitiveDispatches', this.#budgets.maxPrimitiveDispatches)
    if (options.failed === true) this.recordPrimitiveFailure()
  }

  recordPrimitiveFailure(): void {
    this.#increment('failedPrimitiveDispatches', this.#budgets.maxFailedPrimitiveDispatches)
  }

  seal(): void {
    this.#sealed = true
  }

  snapshot(): readonly MetricValue[] {
    const values: MetricValue[] = REQUIRED_COUNTER_NAMES.map(name => ({
      name,
      unit: METRIC_UNITS[name],
      availability: 'available' as const,
      value: this.#counts.get(name) ?? 0,
    }))
    values.push(
      { name: 'inputTokens', unit: 'token', availability: 'unavailable', reason: 'fixture executor has no token collector' },
      { name: 'outputTokens', unit: 'token', availability: 'unavailable', reason: 'fixture executor has no token collector' },
      { name: 'wallTimeMs', unit: 'millisecond', availability: 'unavailable', reason: 'reference report omits nondeterministic wall time' },
    )
    return materializeJson(values).value as unknown as readonly MetricValue[]
  }
}

export function expectedMetricUnit(name: MetricName): MetricUnit {
  return METRIC_UNITS[name]
}
