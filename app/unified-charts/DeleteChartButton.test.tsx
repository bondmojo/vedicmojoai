/**
 * app/unified-charts/DeleteChartButton.test.tsx
 * ---------------------------------------------
 * The chart Delete action: opening the confirmation, cancelling, succeeding
 * (including a 404, which means the chart is already gone) and failing, plus
 * what the list and detail pages do once the chart is deleted.
 *
 * Convention, matching `ComputeForm.test.tsx`: no jsdom, no component-testing
 * library. Components are called as plain functions with a minimal hook
 * dispatcher and the returned element tree is inspected. `useState` calls are
 * matched by their 0-based order in the component's source. Real focus, Escape
 * and `showModal()` behaviour needs a browser and is not covered here.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import type { ReactElement, ReactNode } from 'react'

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useParams: () => ({ id: 'chart-1' }),
}))

import DeleteChartButton, { DeleteChartDialog } from './DeleteChartButton'
import UnifiedChartsPage from './page'
import ChartDetailPage from './[id]/page'

// ─── Hook dispatcher stub ────────────────────────────────────────────────

const REACT_INTERNALS = (React as unknown as {
  __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED: {
    ReactCurrentDispatcher: { current: unknown }
  }
}).__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED

interface Rendered {
  tree: ReactNode
  /** Values passed to each `useState` setter, by call order. */
  setterCalls: unknown[][]
  /** Each `useRef` object, by call order. */
  refs: { current: unknown }[]
  runEffects: () => void
}

function render(fn: () => ReactNode, stateOverrides: Record<number, unknown> = {}): Rendered {
  const dispatcher = REACT_INTERNALS.ReactCurrentDispatcher
  const previous = dispatcher.current
  const setterCalls: unknown[][] = []
  const refs: { current: unknown }[] = []
  const effects: (() => void)[] = []
  let stateIndex = 0
  let nextId = 0
  dispatcher.current = {
    useState: (initial: unknown) => {
      const idx = stateIndex++
      setterCalls[idx] = []
      return [
        idx in stateOverrides ? stateOverrides[idx] : initial,
        (value: unknown) => setterCalls[idx].push(value),
      ]
    },
    useRef: (initial: unknown) => {
      const ref = { current: initial }
      refs.push(ref)
      return ref
    },
    useId: () => `id-${nextId++}`,
    useEffect: (effect: () => void) => effects.push(effect),
    useCallback: (cb: unknown) => cb,
  }
  try {
    return { tree: fn(), setterCalls, refs, runEffects: () => effects.forEach((e) => e()) }
  } finally {
    dispatcher.current = previous
  }
}

// ─── Tree-walking helpers ────────────────────────────────────────────────

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return textOf((node as ReactElement).props?.children)
}

function findAll(root: ReactNode, predicate: (el: ReactElement) => boolean): ReactElement[] {
  if (Array.isArray(root)) return root.flatMap((child) => findAll(child, predicate))
  if (root === null || typeof root !== 'object' || !('props' in root)) return []
  return [
    ...(predicate(root) ? [root] : []),
    ...findAll(root.props?.children, predicate),
  ]
}

function find(root: ReactNode, predicate: (el: ReactElement) => boolean): ReactElement {
  const [match] = findAll(root, predicate)
  if (!match) throw new Error('Element not found')
  return match
}

const buttonNamed = (tree: ReactNode, name: string) =>
  find(tree, (el) => el.type === 'button' && textOf(el) === name)

// ─── Fixtures ────────────────────────────────────────────────────────────

const OPEN_STATE = 0
const DELETING_STATE = 0
const ERROR_STATE = 1

const onDeleted = vi.fn()
const onClose = vi.fn()
const fetchMock = vi.fn()

const renderDialog = (stateOverrides: Record<number, unknown> = {}) =>
  render(
    () => DeleteChartDialog({ chartId: 'chart-1', chartName: 'Asha', onDeleted, onClose }),
    stateOverrides,
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── Button ──────────────────────────────────────────────────────────────

describe('DeleteChartButton', () => {
  const renderButton = (stateOverrides: Record<number, unknown> = {}) =>
    render(
      () => DeleteChartButton({ chartId: 'chart-1', chartName: 'Asha', onDeleted, className: '' }),
      stateOverrides,
    )

  it('names the chart for screen readers and shows no dialog until clicked', () => {
    const { tree } = renderButton()
    expect(buttonNamed(tree, 'Delete').props['aria-label']).toBe('Delete chart Asha')
    expect(findAll(tree, (el) => el.type === DeleteChartDialog)).toHaveLength(0)
  })

  it('tells apart two charts of one person in different systems', () => {
    const systemLabel = 'Sri Surya Siddhanta'
    const props = { chartId: 'chart-1', chartName: 'Asha', systemLabel, onDeleted }
    const { tree } = render(() => DeleteChartButton({ ...props, className: '' }), { [OPEN_STATE]: true })
    expect(buttonNamed(tree, 'Delete').props['aria-label']).toBe('Delete chart Asha (Sri Surya Siddhanta)')
    expect(find(tree, (el) => el.type === DeleteChartDialog).props.systemLabel).toBe(systemLabel)
    expect(textOf(render(() => DeleteChartDialog({ ...props, onClose })).tree)).toContain(
      'Calculation system: Sri Surya Siddhanta',
    )
  })

  it('opens the confirmation on click without sending a request', () => {
    const { tree, setterCalls } = renderButton()
    buttonNamed(tree, 'Delete').props.onClick()
    expect(setterCalls[OPEN_STATE]).toEqual([true])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('unmounts the dialog when it closes', () => {
    const { tree, setterCalls } = renderButton({ [OPEN_STATE]: true })
    find(tree, (el) => el.type === DeleteChartDialog).props.onClose()
    expect(setterCalls[OPEN_STATE]).toEqual([false])
  })
})

// ─── Confirmation dialog ─────────────────────────────────────────────────

describe('DeleteChartDialog — confirm', () => {
  it('names the chart and says what is lost and that it is permanent', () => {
    const text = textOf(renderDialog().tree)
    expect(text).toContain('Delete “Asha”?')
    expect(text).toContain("can't be undone")
    expect(text).toContain('AI analysis runs and reports')
    expect(text).toContain('duration analyses')
    expect(text).toContain('matchmaking results')
  })

  it('is labelled and described for assistive technology', () => {
    const { tree } = renderDialog()
    const dialog = find(tree, (el) => el.type === 'dialog')
    expect(dialog.props.role).toBe('alertdialog')
    expect(textOf(find(tree, (el) => el.props.id === dialog.props['aria-labelledby']))).toContain('Asha')
    expect(textOf(find(tree, (el) => el.props.id === dialog.props['aria-describedby']))).toContain(
      "can't be undone",
    )
  })

  it('opens as a modal with focus on Cancel', () => {
    const { tree, refs, runEffects } = renderDialog()
    const dialog = { open: false, showModal: vi.fn() }
    const cancel = { focus: vi.fn() }
    ;[refs[0].current, refs[1].current] = [dialog, cancel]
    runEffects()
    expect(dialog.showModal).toHaveBeenCalledTimes(1)
    expect(cancel.focus).toHaveBeenCalled()
    expect((buttonNamed(tree, 'Cancel') as unknown as { ref: unknown }).ref).toBe(refs[1])
  })
})

describe('DeleteChartDialog — cancel', () => {
  it('closes without deleting', () => {
    const { tree, refs } = renderDialog()
    const dialog = { close: vi.fn() }
    refs[0].current = dialog
    buttonNamed(tree, 'Cancel').props.onClick()
    expect(dialog.close).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(onDeleted).not.toHaveBeenCalled()
  })

  it('lets Escape cancel, except while a delete is in flight', () => {
    const addEventListener = vi.fn()
    vi.stubGlobal('window', { addEventListener })
    const cancelEvent = (tree: ReactNode) => {
      const preventDefault = vi.fn()
      find(tree, (el) => el.type === 'dialog').props.onCancel({ preventDefault })
      return preventDefault
    }

    const idle = renderDialog()
    idle.runEffects()
    expect(cancelEvent(idle.tree)).not.toHaveBeenCalled()
    expect(addEventListener).not.toHaveBeenCalled()

    const deleting = renderDialog({ [DELETING_STATE]: true })
    deleting.runEffects()
    expect(cancelEvent(deleting.tree)).toHaveBeenCalled()
    const [type, onKeyDown] = addEventListener.mock.calls[0]
    const escape = { key: 'Escape', preventDefault: vi.fn() }
    onKeyDown(escape)
    expect(type).toBe('keydown')
    expect(escape.preventDefault).toHaveBeenCalled()
  })
})

describe('DeleteChartDialog — deleting', () => {
  it('disables both buttons while the request is in flight', () => {
    const { tree } = renderDialog({ [DELETING_STATE]: true })
    expect(buttonNamed(tree, 'Deleting…').props.disabled).toBe(true)
    expect(buttonNamed(tree, 'Cancel').props.disabled).toBe(true)
  })

  it.each([200, 404])('reports the chart as deleted on %i', async (status) => {
    fetchMock.mockResolvedValue(new Response('{}', { status }))
    const { tree, setterCalls } = renderDialog()
    await buttonNamed(tree, 'Delete chart').props.onClick()

    expect(fetchMock).toHaveBeenCalledWith('/api/unified-charts/chart-1', { method: 'DELETE' })
    expect(onDeleted).toHaveBeenCalledTimes(1)
    expect(setterCalls[DELETING_STATE]).toEqual([true])
    expect(setterCalls[ERROR_STATE]).toEqual([null])
  })

  it.each([
    ['a server error', () => Promise.resolve(new Response('{}', { status: 500 })), /Could not delete this chart/],
    ['an ended session', () => Promise.resolve(new Response('{}', { status: 401 })), /Sign in again/],
    ['a network failure', () => Promise.reject(new TypeError('Failed to fetch')), /Could not reach the server/],
  ])('keeps the chart, shows a message and allows a retry on %s', async (_label, respond, message) => {
    fetchMock.mockImplementation(respond)
    const { tree, setterCalls } = renderDialog()
    await buttonNamed(tree, 'Delete chart').props.onClick()

    expect(onDeleted).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(setterCalls[DELETING_STATE]).toEqual([true, false])
    expect(setterCalls[ERROR_STATE].at(-1)).toMatch(message)
  })

  it('announces the error', () => {
    const { tree } = renderDialog({ [ERROR_STATE]: 'It broke' })
    expect(textOf(find(tree, (el) => el.props.role === 'alert'))).toBe('It broke')
  })
})

// ─── Pages ───────────────────────────────────────────────────────────────

describe('chart list — after a delete', () => {
  const CHARTS_STATE = 0
  const LOADING_STATE = 1
  const LAST_DELETED_STATE = 3
  const charts = [
    { id: 'chart-1', name: 'Asha' },
    { id: 'chart-2', name: 'Ravi' },
  ]

  it('drops only the deleted card', () => {
    const { tree, setterCalls } = render(() => UnifiedChartsPage(), {
      [CHARTS_STATE]: charts,
      [LOADING_STATE]: false,
    })
    find(tree, (el) => el.props.chart?.id === 'chart-1').props.onDeleted()

    const update = setterCalls[CHARTS_STATE][0] as (current: typeof charts) => typeof charts
    expect(update(charts)).toEqual([charts[1]])
    expect(setterCalls[LAST_DELETED_STATE]).toEqual([charts[0]])
  })

  it('gives every card a Delete action for its own chart', () => {
    const { tree } = render(() => UnifiedChartsPage(), {
      [CHARTS_STATE]: charts,
      [LOADING_STATE]: false,
    })
    const cards = findAll(tree, (el) => el.props.chart !== undefined)
    const targets = cards.map((card) => {
      const ChartCard = card.type as (props: unknown) => ReactNode
      const { chartId, chartName } = find(
        render(() => ChartCard(card.props)).tree,
        (el) => el.type === DeleteChartButton,
      ).props
      return { id: chartId, name: chartName }
    })
    expect(targets).toEqual(charts)
  })

  it('passes the chart’s calculation system to its Delete action', () => {
    const chart = { ...charts[0], calculationSystem: { system: 'Drik (Swiss Ephemeris)', ayanamsa: 'Lahiri' } }
    const { tree } = render(() => UnifiedChartsPage(), { [CHARTS_STATE]: [chart], [LOADING_STATE]: false })
    const card = find(tree, (el) => el.props.chart !== undefined)
    const ChartCard = card.type as (props: unknown) => ReactNode
    const action = find(render(() => ChartCard(card.props)).tree, (el) => el.type === DeleteChartButton)
    expect(action.props.systemLabel).toBe('Drik · Lahiri')
  })

  it('announces which chart was deleted', () => {
    const { tree } = render(() => UnifiedChartsPage(), {
      [LOADING_STATE]: false,
      [LAST_DELETED_STATE]: charts[0],
    })
    expect(textOf(find(tree, (el) => el.props.role === 'status'))).toBe('Deleted “Asha”.')
  })
})

describe('chart detail page', () => {
  const CHART_STATE = 0
  const LOADING_STATE = 1

  it('returns to the list after a delete, without leaving the dead page in history', () => {
    const { tree } = render(() => ChartDetailPage(), {
      [CHART_STATE]: {
        id: 'chart-1',
        name: 'Asha',
        source: 'compute',
        lagnaLongitude: 0,
        moonLongitude: 0,
        ayanamsa: 0,
        birthDatetime: '2000-01-01T00:00:00Z',
        createdAt: '2000-01-01T00:00:00Z',
        pipelineRuns: [],
      },
      [LOADING_STATE]: false,
    })
    const button = find(tree, (el) => el.type === DeleteChartButton)
    expect(button.props).toMatchObject({ chartId: 'chart-1', chartName: 'Asha' })
    button.props.onDeleted()
    expect(router.replace).toHaveBeenCalledWith('/unified-charts')
  })

  it('treats a deleted chart as not found instead of rendering the error body', async () => {
    fetchMock.mockResolvedValue(new Response('{"error":"Chart not found"}', { status: 404 }))
    const { setterCalls, runEffects } = render(() => ChartDetailPage())
    runEffects()
    await vi.waitFor(() => expect(setterCalls[LOADING_STATE]).toEqual([false]))
    expect(setterCalls[CHART_STATE]).toEqual([null])
  })
})
