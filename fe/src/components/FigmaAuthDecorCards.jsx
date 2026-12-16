import { useState } from 'react'
import { SHOWCASE_CARDS } from '../data/showcaseCards'

// 4-pointed sparkle icon
function SparkleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ width: 18, height: 18 }}>
      <path d="M12 0L14.59 9.41L24 12L14.59 14.59L12 24L9.41 14.59L0 12L9.41 9.41L12 0Z" />
    </svg>
  )
}

// Posisi kartu dekorasi di halaman Login & Sign Up (kelas CSS di FigmaAuth.css)
const POSISI = { jennie: 'card-yuna', minwook: 'card-kair', jiwoo: 'card-mira' }

// 3 flipcard dekoratif dari 3 band berbeda di latar halaman Login & Sign Up
export default function FigmaAuthDecorCards({ nodeId }) {
  const [flipped, setFlipped] = useState({})
  const toggle = (key) => setFlipped((prev) => ({ ...prev, [key]: !prev[key] }))

  return (
    <div className="figma-auth-cards-decor" data-node-id={nodeId} aria-hidden="true">
      {SHOWCASE_CARDS.map((card) => (
        <div
          key={card.key}
          className={`figma-decor-card ${POSISI[card.key]} ${flipped[card.key] ? 'is-flipped' : ''}`}
          onClick={() => toggle(card.key)}
          title="Klik untuk flip photocard"
          role="button"
          tabIndex={0}
        >
          <div className="figma-decor-card-inner">
            {/* Tampak depan: foto member */}
            <div className="figma-decor-card-face figma-decor-card-front">
              <img
                src={card.photo}
                alt={card.name}
                title={card.credit || undefined}
                className="figma-decor-card-img"
                style={{ objectPosition: card.photoPosition }}
              />
              <div className="figma-decor-card-overlay" />
              <div className="figma-decor-card-foil" />
              <div className="figma-decor-card-header">
                <span className="figma-decor-card-num">{card.num}</span>
                <span className="figma-decor-card-star">
                  <SparkleIcon />
                </span>
              </div>
              <div className="figma-card-footer">
                <div className="figma-card-name">{card.name}</div>
                <div className="figma-card-group">{card.group}</div>
              </div>
            </div>

            {/* Body belakang: gradasi aurora */}
            <div className="figma-decor-card-face figma-decor-card-back">
              <img src={card.backImg} alt="" className="figma-decor-card-back-asset" />
              <div className="figma-decor-card-foil" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
