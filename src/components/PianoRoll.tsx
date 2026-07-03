import { useEffect, useRef } from 'react'
import type { GeneratedNote } from '../lib/generator'

interface PianoRollProps {
  notes: GeneratedNote[]
  bars: number
  beatsPerBar: number
  activeIndex: number | null
}

export default function PianoRoll({ notes, bars, beatsPerBar, activeIndex }: PianoRollProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, width, height)

    const totalBeats = bars * beatsPerBar
    if (notes.length === 0 || totalBeats === 0) return

    const pitches = notes.map((n) => n.midi)
    const minPitch = Math.min(...pitches) - 2
    const maxPitch = Math.max(...pitches) + 2
    const pitchRange = Math.max(1, maxPitch - minPitch)

    const pxPerBeat = width / totalBeats
    const pxPerPitch = height / pitchRange

    // grid: bar lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)'
    ctx.lineWidth = 1
    for (let b = 0; b <= bars; b++) {
      const x = b * beatsPerBar * pxPerBeat
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    // beat lines (lighter)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)'
    for (let b = 0; b <= totalBeats; b++) {
      const x = b * pxPerBeat
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }

    // notes
    notes.forEach((note, i) => {
      const x = note.start * pxPerBeat
      const w = Math.max(2, note.duration * pxPerBeat - 1)
      const y = height - (note.midi - minPitch) * pxPerPitch - pxPerPitch
      const h = Math.max(3, pxPerPitch - 1)

      const isActive = i === activeIndex
      ctx.fillStyle = isActive ? '#f97316' : `rgba(96, 165, 250, ${0.55 + note.velocity * 0.45})`
      ctx.beginPath()
      const radius = 3
      ctx.roundRect(x, y, w, h, radius)
      ctx.fill()
    })
  }, [notes, bars, beatsPerBar, activeIndex])

  return (
    <div className="piano-roll">
      <canvas ref={canvasRef} />
    </div>
  )
}
