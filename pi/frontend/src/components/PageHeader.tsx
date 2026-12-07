import type { ReactNode } from 'react'

interface PageHeaderProps {
  icon?: ReactNode
  title: string
  subtitle: string
}

export function PageHeader({ icon, title, subtitle }: PageHeaderProps) {
  return (
    <div className="subpage-header">
      <div className="subpage-title">
        { /* {icon && <span className="subpage-title-icon">{icon}</span>}
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div> */ }
      </div>
    </div>
  )
}
