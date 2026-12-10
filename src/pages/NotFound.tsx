import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-28 text-center">
      <p className="font-display text-[7rem] font-extrabold leading-none tracking-[-0.06em]">404</p>
      <h1 className="mt-4 font-display text-2xl font-extrabold">Page not found</h1>
      <p className="mt-2 text-muted-foreground">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <Button asChild size="lg" className="mt-8">
        <Link to="/">Back home</Link>
      </Button>
    </div>
  )
}
