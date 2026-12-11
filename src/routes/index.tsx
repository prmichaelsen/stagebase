import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-white">
      <h1 className="text-4xl font-black tracking-tight">StageBase</h1>
    </main>
  )
}
