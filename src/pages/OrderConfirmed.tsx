import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Clock3 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useCart } from '@/context/CartContext'
import { getOrder, type Order } from '@/lib/orders'
import { formatNaira } from '@/lib/utils'

export default function OrderConfirmed() {
  const { id = '' } = useParams()
  const { clear } = useCart()
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let timer: number | undefined
    const loadOrder = async () => {
      try {
        const current = await getOrder(id)
        if (!active) return
        setOrder(current)
        setError(null)
        if (current.paymentStatus === 'paid') clear()
        else if (current.paymentStatus === 'pending') timer = window.setTimeout(loadOrder, 3000)
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'We could not load this order.')
      }
    }
    void loadOrder()
    return () => { active = false; if (timer !== undefined) window.clearTimeout(timer) }
  }, [id, clear])

  const paid = order?.paymentStatus === 'paid'
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <span className={`grid size-20 place-items-center rounded-full text-white ${paid ? 'bg-[#34c759] shadow-[0_10px_30px_rgba(52,199,89,0.4)]' : 'bg-amber-500 shadow-[0_10px_30px_rgba(245,158,11,0.3)]'}`}>
        {paid ? <Check className="size-10" strokeWidth={3} /> : <Clock3 className="size-10" />}
      </span>
      <h1 className="mt-6 font-display text-4xl font-extrabold">{paid ? 'Payment received' : order?.paymentStatus === 'failed' ? 'Payment not completed' : 'Confirming your payment'}</h1>
      <p className="mt-2 text-muted-foreground">
        {error || (paid
          ? `Thanks for shopping with badooworldwide. Your order confirmation is on its way to ${order.email}.`
          : order?.paymentStatus === 'failed'
            ? 'This payment was not completed. Your cart is still saved so you can try again.'
            : 'Your payment is being verified securely. This page will update as soon as Bachs confirms it.')}
      </p>

      {order && (
        <Card className="mt-8 w-full p-6 text-left">
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-muted-foreground">Order number</span>
            <span className="font-semibold">{order.id}</span>
          </div>
          <div className="mt-2 flex justify-between text-sm">
            <span className="text-muted-foreground">Payment</span>
            <span className="font-semibold capitalize">{order.paymentStatus}</span>
          </div>
          <ul className="mt-5 space-y-2 border-t pt-5 text-sm">
            {order.items.map((item) => (
              <li key={`${item.productId}-${item.size}-${item.color || ''}`} className="flex justify-between gap-4">
                <span>{item.qty} × {item.name} <span className="text-muted-foreground">({item.size}{item.color ? `, ${item.color}` : ''})</span></span>
                <span className="font-medium">{formatNaira(item.price * item.qty)}</span>
              </li>
            ))}
          </ul>
          {!!order.cashbackUsed && <div className="mt-4 flex justify-between text-sm text-emerald-700"><span>Cashback used</span><span>−{formatNaira(order.cashbackUsed)}</span></div>}
          <div className="mt-5 flex justify-between border-t pt-5 font-bold">
            <span>Total</span>
            <span>{formatNaira(order.total)}</span>
          </div>
        </Card>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild><Link to="/account">View orders</Link></Button>
        <Button asChild variant="outline"><Link to="/shop">Keep shopping</Link></Button>
        {!paid && order?.paymentStatus === 'failed' && <Button asChild variant="outline"><Link to="/cart">Return to cart</Link></Button>}
      </div>
    </div>
  )
}
