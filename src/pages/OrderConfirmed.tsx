import { Link, useParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { getOrder } from '@/lib/orders'
import { formatNaira } from '@/lib/utils'

export default function OrderConfirmed() {
  const { id = '' } = useParams()
  const order = getOrder(id)

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <span className="grid size-20 place-items-center rounded-full bg-[#34c759] text-white shadow-[0_10px_30px_rgba(52,199,89,0.4)]">
        <Check className="size-10" strokeWidth={3} />
      </span>
      <h1 className="mt-6 font-display text-4xl font-extrabold">Order placed</h1>
      <p className="mt-2 text-muted-foreground">
        Thanks for shopping with badooworldwide. A confirmation is on its way
        {order ? ` to ${order.email}` : ''}.
      </p>

      {order && (
        <Card className="mt-8 w-full p-6 text-left">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Order number</span>
            <span className="font-semibold">{order.id}</span>
          </div>
          <ul className="mt-5 space-y-2 border-t pt-5 text-sm">
            {order.items.map((i) => (
              <li key={`${i.name}-${i.size}`} className="flex justify-between gap-4">
                <span>
                  {i.qty} × {i.name} <span className="text-muted-foreground">({i.size})</span>
                </span>
                <span className="font-medium">{formatNaira(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex justify-between border-t pt-5 font-bold">
            <span>Total</span>
            <span>{formatNaira(order.total)}</span>
          </div>
        </Card>
      )}

      <div className="mt-8 flex gap-3">
        <Button asChild>
          <Link to="/account">View orders</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/shop">Keep shopping</Link>
        </Button>
      </div>
    </div>
  )
}
