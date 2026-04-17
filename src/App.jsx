import React, { useEffect, useRef, useState } from 'react'

const MIN_SPEED = 120
const MAX_SPEED = 900
const MIN_SIZE = 32
const MAX_SIZE = 140
const HIT_PADDING = 18
const BALL_VARIANTS = [
  { value: 'basketball', label: '篮球' },
  { value: 'tennis', label: '网球' },
  { value: 'furry', label: '毛茸茸的球' },
  { value: 'bird', label: '小鸟' },
  { value: 'yarn', label: '毛线球' },
]

function createRandomDirection() {
  const angle = Math.random() * Math.PI * 2
  return {
    dx: Math.cos(angle),
    dy: Math.sin(angle),
  }
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

function createBurstPieces(total = 10) {
  return Array.from({ length: total }, (_, index) => {
    const angle = (Math.PI * 2 * index) / total
    const distance = 36 + Math.random() * 38
    const rotation = -28 + Math.random() * 56

    return {
      id: `${index}-${Math.round(distance)}`,
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance,
      rotation,
      scale: 0.75 + Math.random() * 0.55,
    }
  })
}

function createRandomPosition(width, height, size) {
  const radius = size / 2
  const minX = radius
  const minY = radius
  const maxX = Math.max(radius, width - radius)
  const maxY = Math.max(radius, height - radius)

  return {
    x: minX + Math.random() * Math.max(0, maxX - minX),
    y: minY + Math.random() * Math.max(0, maxY - minY),
  }
}

function playBirdChirp(audioContext) {
  const startAt = audioContext.currentTime + 0.01
  const chirps = [
    { delay: 0.0, duration: 0.09, from: 1500, to: 2350, gain: 0.08 },
    { delay: 0.12, duration: 0.08, from: 1800, to: 2650, gain: 0.09 },
    { delay: 0.26, duration: 0.11, from: 1650, to: 2450, gain: 0.08 },
    { delay: 0.58, duration: 0.1, from: 1550, to: 2380, gain: 0.08 },
    { delay: 0.73, duration: 0.09, from: 1820, to: 2720, gain: 0.1 },
    { delay: 0.88, duration: 0.12, from: 1680, to: 2520, gain: 0.085 },
    { delay: 1.2, duration: 0.1, from: 1620, to: 2460, gain: 0.08 },
    { delay: 1.35, duration: 0.09, from: 1880, to: 2800, gain: 0.095 },
    { delay: 1.5, duration: 0.12, from: 1720, to: 2580, gain: 0.085 },
    { delay: 1.78, duration: 0.16, from: 1450, to: 2200, gain: 0.075 },
  ]

  chirps.forEach((chirp) => {
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()
    const filter = audioContext.createBiquadFilter()
    const chirpStart = startAt + chirp.delay
    const chirpEnd = chirpStart + chirp.duration

    oscillator.type = 'triangle'
    oscillator.frequency.setValueAtTime(chirp.from, chirpStart)
    oscillator.frequency.exponentialRampToValueAtTime(chirp.to, chirpEnd)

    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(2200, chirpStart)
    filter.Q.setValueAtTime(5, chirpStart)

    gainNode.gain.setValueAtTime(0.0001, chirpStart)
    gainNode.gain.exponentialRampToValueAtTime(
      chirp.gain,
      chirpStart + Math.min(0.018, chirp.duration / 3),
    )
    gainNode.gain.exponentialRampToValueAtTime(0.0001, chirpEnd)

    oscillator.connect(filter)
    filter.connect(gainNode)
    gainNode.connect(audioContext.destination)

    oscillator.start(chirpStart)
    oscillator.stop(chirpEnd)
  })
}

function BallStage({ speed, size, variant }) {
  const stageRef = useRef(null)
  const animationRef = useRef(0)
  const lastTimeRef = useRef(0)
  const respawnTimeoutRef = useRef(0)
  const audioContextRef = useRef(null)
  const directionRef = useRef(createRandomDirection())
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [isBurst, setIsBurst] = useState(false)
  const [burstPieces, setBurstPieces] = useState([])

  useEffect(() => {
    const element = stageRef.current
    if (!element) {
      return undefined
    }

    const updateBounds = () => {
      const rect = element.getBoundingClientRect()
      setStageSize({ width: rect.width, height: rect.height })
    }

    updateBounds()

    const resizeObserver = new ResizeObserver(updateBounds)
    resizeObserver.observe(element)
    window.addEventListener('resize', updateBounds)

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateBounds)
    }
  }, [])

  useEffect(() => {
    if (isBurst) {
      return
    }

    if (!stageSize.width || !stageSize.height) {
      return
    }

    setPosition((current) => {
      const radius = size / 2
      const maxX = Math.max(radius, stageSize.width - radius)
      const maxY = Math.max(radius, stageSize.height - radius)

      if (!current.x && !current.y) {
        return {
          x: stageSize.width / 2,
          y: stageSize.height / 2,
        }
      }

      return {
        x: clamp(current.x, radius, maxX),
        y: clamp(current.y, radius, maxY),
      }
    })
  }, [isBurst, size, stageSize.height, stageSize.width])

  useEffect(() => {
    if (isBurst) {
      return undefined
    }

    if (!stageSize.width || !stageSize.height) {
      return undefined
    }

    const frame = (time) => {
      if (!lastTimeRef.current) {
        lastTimeRef.current = time
      }

      const deltaSeconds = (time - lastTimeRef.current) / 1000
      lastTimeRef.current = time

      setPosition((current) => {
        const radius = size / 2
        const maxX = stageSize.width - radius
        const maxY = stageSize.height - radius
        const minX = radius
        const minY = radius

        let nextX = current.x + directionRef.current.dx * speed * deltaSeconds
        let nextY = current.y + directionRef.current.dy * speed * deltaSeconds
        let nextDx = directionRef.current.dx
        let nextDy = directionRef.current.dy

        if (nextX <= minX) {
          nextX = minX
          nextDx = Math.abs(nextDx)
        } else if (nextX >= maxX) {
          nextX = maxX
          nextDx = -Math.abs(nextDx)
        }

        if (nextY <= minY) {
          nextY = minY
          nextDy = Math.abs(nextDy)
        } else if (nextY >= maxY) {
          nextY = maxY
          nextDy = -Math.abs(nextDy)
        }

        directionRef.current = { dx: nextDx, dy: nextDy }

        return { x: nextX, y: nextY }
      })

      animationRef.current = window.requestAnimationFrame(frame)
    }

    animationRef.current = window.requestAnimationFrame(frame)

    return () => {
      window.cancelAnimationFrame(animationRef.current)
      lastTimeRef.current = 0
    }
  }, [isBurst, size, speed, stageSize.height, stageSize.width])

  useEffect(() => {
    return () => {
      window.clearTimeout(respawnTimeoutRef.current)
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close()
      }
    }
  }, [])

  const playBurstSound = async () => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext

    if (!AudioContextClass) {
      return
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextClass()
    }

    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume()
    }

    playBirdChirp(audioContextRef.current)
  }

  const handleBurst = () => {
    if (isBurst || !stageSize.width || !stageSize.height) {
      return
    }

    playBurstSound().catch(() => {})
    setIsBurst(true)
    setBurstPieces(createBurstPieces())
    window.cancelAnimationFrame(animationRef.current)
    lastTimeRef.current = 0

    respawnTimeoutRef.current = window.setTimeout(() => {
      directionRef.current = createRandomDirection()
      setPosition(createRandomPosition(stageSize.width, stageSize.height, size))
      setBurstPieces([])
      setIsBurst(false)
    }, 5000)
  }

  const handleStagePointerDown = (event) => {
    if (isBurst || !stageRef.current) {
      return
    }

    const rect = stageRef.current.getBoundingClientRect()
    const pointerX = event.clientX - rect.left
    const pointerY = event.clientY - rect.top
    const hitRadius = size / 2 + HIT_PADDING
    const distance = Math.hypot(pointerX - position.x, pointerY - position.y)

    if (distance <= hitRadius) {
      handleBurst()
    }
  }

  return (
    <div className="stage" ref={stageRef} onPointerDown={handleStagePointerDown}>
      {!isBurst ? (
        <div
          className={`ball ball--${variant}`}
          data-variant={variant}
          style={{
            width: `${size}px`,
            height: `${size}px`,
            transform: `translate(${position.x - size / 2}px, ${position.y - size / 2}px)`,
          }}
        />
      ) : null}

      {isBurst ? (
        <div
          className="burst-cloud"
          style={{
            width: `${size}px`,
            height: `${size}px`,
            transform: `translate(${position.x - size / 2}px, ${position.y - size / 2}px)`,
          }}
        >
          {burstPieces.map((piece) => (
            <span
              key={piece.id}
              className={`burst-piece burst-piece--${variant}`}
              style={{
                '--dx': `${piece.dx}px`,
                '--dy': `${piece.dy}px`,
                '--rotation': `${piece.rotation}deg`,
                '--scale': piece.scale,
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function App() {
  const [speed, setSpeed] = useState(320)
  const [size, setSize] = useState(72)
  const [variant, setVariant] = useState('basketball')
  const [isConfigOpen, setIsConfigOpen] = useState(false)

  useEffect(() => {
    if (!isConfigOpen) {
      return undefined
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsConfigOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isConfigOpen])

  return (
    <main className="app-shell">
      <button
        type="button"
        className="config-trigger"
        aria-haspopup="dialog"
        aria-expanded={isConfigOpen}
        aria-controls="config-modal"
        onClick={() => setIsConfigOpen(true)}
      >
        <span className="config-trigger__icon" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        配置
      </button>
      <BallStage speed={speed} size={size} variant={variant} />

      {isConfigOpen ? (
        <div
          className="modal-backdrop"
          onClick={() => setIsConfigOpen(false)}
          role="presentation"
        >
          <section
            id="config-modal"
            className="config-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="config-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="config-modal__header">
              <div>
                <p className="eyebrow">Scene Controls</p>
                <h2 id="config-modal-title">配置弹球参数</h2>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="关闭配置弹框"
                onClick={() => setIsConfigOpen(false)}
              >
                ×
              </button>
            </div>

            <section className="control control--variant">
              <div className="control-copy">
                <span>球模型</span>
                <strong>
                  {BALL_VARIANTS.find((item) => item.value === variant)?.label}
                </strong>
              </div>
              <div className="variant-grid" role="radiogroup" aria-label="球模型">
                {BALL_VARIANTS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`variant-option${
                      item.value === variant ? ' is-active' : ''
                    }`}
                    role="radio"
                    aria-checked={item.value === variant}
                    onClick={() => setVariant(item.value)}
                  >
                    <span
                      className={`variant-preview variant-preview--${item.value}`}
                      aria-hidden="true"
                    />
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            <div className="config-grid">
              <label className="control">
                <span>移动速度</span>
                <strong>{speed}px/s</strong>
                <input
                  type="range"
                  min={MIN_SPEED}
                  max={MAX_SPEED}
                  value={speed}
                  onChange={(event) => setSpeed(Number(event.target.value))}
                />
              </label>

              <label className="control">
                <span>球体大小</span>
                <strong>{size}px</strong>
                <input
                  type="range"
                  min={MIN_SIZE}
                  max={MAX_SIZE}
                  value={size}
                  onChange={(event) => setSize(Number(event.target.value))}
                />
              </label>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  )
}

export default App
