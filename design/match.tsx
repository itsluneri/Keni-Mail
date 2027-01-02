/** Keep the original spelling, including when a surname matches. */
export function match(label: string, typed: string) {
  const query = typed.trim().toLowerCase()
  if (!query) return label
  const at = label.toLowerCase().indexOf(query)
  const dim = (part: string) =>
    part && <em style={{ fontStyle: 'normal', opacity: 0.48 }}>{part}</em>
  if (at < 0) return dim(label)
  const end = at + query.length
  return (
    <>
      {dim(label.slice(0, at))}
      {label.slice(at, end)}
      {dim(label.slice(end))}
    </>
  )
}
