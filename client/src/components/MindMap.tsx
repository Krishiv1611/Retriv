import MindElixir from 'mind-elixir'
import 'mind-elixir/style.css'
import { useEffect, useRef } from 'react'
import { parseMindMap } from '../utils/parseMindMap'

export default function MindMap({ content }: { content: string }) {
  const mapRef = useRef<HTMLDivElement>(null)
  const data = parseMindMap(content)

  useEffect(() => {
    const data = parseMindMap(content)
    if (!mapRef.current || !data) return

    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const theme = isDark ? MindElixir.DARK_THEME : MindElixir.THEME

    const mind = new MindElixir({
      el: mapRef.current,
      direction: MindElixir.SIDE,
      editable: false,
      contextMenu: false,
      keypress: false,
      theme: { ...theme, cssVar: { ...theme.cssVar, '--bgcolor': 'var(--surface)' } },
    })
    mind.init(data)
    mind.scaleFit()
    mind.toCenter()

    return () => mind.destroy()
  }, [content])

  if (!data) {
    return <p className="p-5 text-muted">This mind map couldn't be read. Try generating it again.</p>
  }

  return <div ref={mapRef} className="min-h-0 flex-1" />
}
