import type { ObjectJsonSchema } from '@deepseek-ai/dsh-tools'
import type { JsonValue } from '../core/json.js'

export type ArgNode =
  | { readonly kind: 'literal'; readonly value: JsonValue }
  | { readonly kind: 'input'; readonly pointer: string }
  | { readonly kind: 'step-output'; readonly stepId: string; readonly pointer: string }
  | { readonly kind: 'array'; readonly items: readonly ArgNode[] }
  | { readonly kind: 'object'; readonly fields: Readonly<Record<string, ArgNode>> }

export interface CompositeStep {
  readonly id: string
  readonly primitive: string
  readonly arguments: ArgNode
}

export interface CompositeToolSpec {
  readonly schemaVersion: 1
  readonly tool: {
    readonly name: string
    readonly description: string
    readonly inputSchema: ObjectJsonSchema
  }
  readonly steps: readonly CompositeStep[]
  readonly provenance: {
    readonly patternIds: readonly string[]
    readonly proposerId: string
    readonly sourceTrajectoryIds: readonly string[]
  }
}

export interface CompositeStepSuccess {
  readonly id: string
  readonly primitive: string
  readonly value: JsonValue
}

export interface CompositeSuccess {
  readonly steps: readonly CompositeStepSuccess[]
  readonly concludedTurn: boolean
}
