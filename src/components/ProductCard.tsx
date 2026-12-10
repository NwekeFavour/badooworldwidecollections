import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { ProductArt } from '@/components/ProductArt'
import type { Product } from '@/data/products'
import { categoryLabel } from '@/data/products'
import { formatNaira } from '@/lib/utils'

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link to={`/product/${product.slug}`} className="group block">
      <div className="relative">
        <ProductArt
          product={product}
          className="transition-transform duration-500 ease-out group-hover:scale-[1.02] group-active:scale-[0.98]"
        />
        {product.badge && (
          <Badge variant={product.badge === 'Sale' ? 'default' : 'dark'} className="absolute left-3.5 top-3.5">
            {product.badge}
          </Badge>
        )}
      </div>
      <div className="mt-3 px-1">
        <h3 className="text-[15px] font-semibold leading-tight">{product.name}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">{categoryLabel[product.category]}</p>
        <p className="mt-1.5 text-sm">
          <span className="font-semibold">{formatNaira(product.price)}</span>
          {product.compareAt && (
            <span className="ml-2 text-muted-foreground line-through">{formatNaira(product.compareAt)}</span>
          )}
        </p>
      </div>
    </Link>
  )
}
