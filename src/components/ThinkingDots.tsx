/**
 * ThinkingDots — animated three-dot indicator while AI response loads.
 *
 * Three indigo dots bounce in sequence via CSS animation.
 * Under prefers-reduced-motion, switches to a gentle pulse.
 * CSS lives in styles.css under .chat-think.
 */

export function ThinkingDots() {
  return (
    <div className="chat-think" role="status" aria-label="Thinking">
      <i /><i /><i />
    </div>
  )
}
