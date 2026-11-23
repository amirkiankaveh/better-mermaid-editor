import { memo } from 'react'
import { DynamicIcon } from 'lucide-react/dynamic'
import { labelParts } from './diagramIcons'

export const DiagramLabel = memo(function DiagramLabel({ text }: { text: string }) {
  return labelParts(text).map((part, index) => part.icon
    ? <span className="diagram-label-icon" role="img" aria-label={part.text} key={index}>
        <DynamicIcon key={part.icon} name={part.icon} strokeWidth={1.85} aria-hidden="true" />
      </span>
    : part.text)
})
