export function eras(firstDay: number, now = new Date()) {
  const year = now.getFullYear()
  const month = now.getMonth()
  const today = now.getDate()
  const back = (day: number) => new Date(year, month, today - day).getTime()
  const week = (now.getDay() - (firstDay % 7) + 7) % 7
  const steps: [number, string][] = [
    [back(0), 'Today'],
    [back(1), 'Yesterday'],
    [back(week), 'This week'],
    [back(week + 7), 'Last week'],
  ]
  const name = new Intl.DateTimeFormat('en', { month: 'long' })
  return (at: number) => {
    const step = steps.find(([from]) => at >= from)
    if (step) return step[1]
    const date = new Date(at)
    const title = name.format(date)
    return date.getFullYear() === year ? title : `${title} ${date.getFullYear()}`
  }
}
