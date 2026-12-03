import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '../src/App'

describe('Agent Trace Visualizer UI', () => {
  it('renders total duration, turn count, minimap, timeline, and inspector on initial load', () => {
    render(<App />)

    expect(screen.getByTestId('kpi-total-duration')).toHaveTextContent('40.32 秒')
    expect(screen.getByTestId('kpi-turn-count')).toHaveTextContent('2 轮')

    // Minimap and inspector are present
    expect(screen.getByLabelText('全局泳道概览图')).toBeInTheDocument()
    expect(screen.getByLabelText('调用详情面板')).toBeInTheDocument()
    expect(screen.getByTestId('inspector-start-time')).toBeInTheDocument()
    expect(screen.getByTestId('inspector-duration')).toBeInTheDocument()
  })

  it('links minimap selection, timeline list, and detail inspector tabs', async () => {
    const user = userEvent.setup()
    render(<App />)

    // Click span-007 in minimap (3.40s model step matching reference screenshot)
    await user.click(screen.getByTestId('minimap-span-span-007'))

    const inspector = screen.getByLabelText('调用详情面板')
    expect(within(inspector).getByText('第 1 轮 · 第 7 步')).toBeInTheDocument()
    expect(within(inspector).getByTestId('inspector-duration')).toHaveTextContent('3.40 秒')
    expect(within(inspector).getByText('1.52 秒')).toBeInTheDocument()
    expect(within(inspector).getByText('241.9 tok/s')).toBeInTheDocument()

    // Switch to Raw JSON tab
    await user.click(within(inspector).getByRole('tab', { name: '原始内容' }))
    expect(within(inspector).getByText('原始 JSON（已脱敏）')).toBeInTheDocument()
  })

  it('supports switching sample traces, view modes, and filtering error spans', async () => {
    const user = userEvent.setup()
    render(<App />)

    // Switch to error-retry sample
    const sampleSelect = screen.getByLabelText('选择示例轨迹').querySelector('select')!
    await user.selectOptions(sampleSelect, 'error-retry')

    expect(screen.getByTestId('kpi-turn-count')).toHaveTextContent('1 轮')

    // Filter to errors only
    await user.click(screen.getByRole('button', { name: /异常 \(1\)/ }))
    expect(screen.getByTestId('timeline-row-err-003')).toBeInTheDocument()
    expect(screen.queryByTestId('timeline-row-err-001')).not.toBeInTheDocument()

    // Switch to turns view mode
    await user.click(screen.getByRole('tab', { name: '轮次' }))
    expect(screen.getByText('第 1 轮')).toBeInTheDocument()
  })

  it('supports keyword search across tool names and content summaries', async () => {
    const user = userEvent.setup()
    render(<App />)

    const searchInput = screen.getByLabelText('搜索调用记录')
    await user.type(searchInput, 'build_index')

    expect(screen.getByTestId('timeline-row-span-018')).toBeInTheDocument()
    expect(screen.queryByTestId('timeline-row-span-002')).not.toBeInTheDocument()
  })
})
