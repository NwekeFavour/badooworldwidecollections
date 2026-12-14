export type Category = 'Apparel' | 'Cap' | 'Tops' | 'Jerseys' | 'Footwear' | 'Bags' | 'Accessories'

export const categoryLabel: Record<Category, string> = {
  Apparel: 'T-Shirts', Cap: 'Caps', Tops: 'Tops', Jerseys: 'Jerseys',
  Footwear: 'Footwear', Bags: 'Bags', Accessories: 'Accessories',
}

export type ProductIcon = 'shirt' | 'footprints' | 'bag' | 'watch' | 'glasses' | 'gem'

export interface Product {
  id: string
  slug: string
  name: string
  category: Category
  price: number
  compareAt?: number
  description: string
  sizes: string[]
  availableColors?: string[]
  colors: [string, string]
  icon: ProductIcon
  badge?: 'New' | 'Sale'
  /** Real photo (cut-out on transparent background). Falls back to a tinted icon tile. */
  image?: string
  images?: string[]
  status?: 'draft' | 'active' | 'archived'
  createdAt?: string
  updatedAt?: string
  stock: number
  rating: number
  reviews: number
}

export const categories: { name: Category; blurb: string }[] = [
  { name: 'Apparel', blurb: 'Everyday tees in the fits and colors you want' },
  { name: 'Cap', blurb: 'Caps for everyday wear' },
  { name: 'Tops', blurb: 'Polos and everyday tops' },
  { name: 'Jerseys', blurb: 'Match-day and casual jerseys' },
]

const apparelSizes = ['XS', 'S', 'M', 'L', 'XL']
const shoeSizes = ['40', '41', '42', '43', '44', '45']
const oneSize = ['One size']

export const products: Product[] = [
  {
    id: 'p0',
    slug: 'bw-signature-shirt',
    name: 'BW Signature Shirt',
    category: 'Apparel',
    price: 27500, // placeholder price
    description:
      'Our signature short-sleeve shirt with the BW monogram embroidered all over. Textured cotton, relaxed fit, camp collar. Available in black, white and red.',
    sizes: apparelSizes,
    colors: ['#ff3b30', '#1d1d1f'],
    icon: 'shirt',
    badge: 'New',
    image: '/bw-shirts.png',
    stock: 40,
    rating: 4.9,
    reviews: 18,
  },
  {
    id: 'p1',
    slug: 'lagos-oversized-tee',
    name: 'Lagos Oversized Tee',
    category: 'Apparel',
    price: 18500,
    description:
      'Heavyweight 240gsm cotton with a boxy, drop-shoulder fit. Pre-washed so it keeps its shape, and soft from day one.',
    sizes: apparelSizes,
    colors: ['#ff7a45', '#d9390b'],
    icon: 'shirt',
    badge: 'New',
    stock: 48,
    rating: 4.8,
    reviews: 126,
  },
  {
    id: 'p2',
    slug: 'harmattan-hoodie',
    name: 'Harmattan Hoodie',
    category: 'Apparel',
    price: 42000,
    compareAt: 52000,
    description:
      'A brushed-fleece hoodie built for cool mornings. Double-lined hood, kangaroo pocket and a relaxed fit that layers easily.',
    sizes: apparelSizes,
    colors: ['#2f6f62', '#123a33'],
    icon: 'shirt',
    badge: 'Sale',
    stock: 22,
    rating: 4.9,
    reviews: 89,
  },
  {
    id: 'p3',
    slug: 'ankara-panel-shirt',
    name: 'Ankara Panel Shirt',
    category: 'Apparel',
    price: 29500,
    description:
      'A modern take on Ankara with colour-blocked panels on lightweight cotton poplin. Wear it open over a tee or buttoned up.',
    sizes: apparelSizes,
    colors: ['#f6b73c', '#c97a0a'],
    icon: 'shirt',
    stock: 35,
    rating: 4.7,
    reviews: 54,
  },
  {
    id: 'p4',
    slug: 'meridian-runner',
    name: 'Meridian Runner',
    category: 'Footwear',
    price: 68000,
    description:
      'Lightweight daily trainer with a responsive foam midsole and breathable engineered mesh upper. Comfortable from the first mile.',
    sizes: shoeSizes,
    colors: ['#ef476f', '#8f1d3a'],
    icon: 'footprints',
    badge: 'New',
    stock: 18,
    rating: 4.8,
    reviews: 73,
  },
  {
    id: 'p5',
    slug: 'cobalt-court-sneaker',
    name: 'Cobalt Court Sneaker',
    category: 'Footwear',
    price: 59500,
    description:
      'Clean court-inspired leather sneaker with a cushioned insole and durable gum outsole. Goes with everything.',
    sizes: shoeSizes,
    colors: ['#3b82f6', '#1b3a8a'],
    icon: 'footprints',
    stock: 27,
    rating: 4.6,
    reviews: 41,
  },
  {
    id: 'p6',
    slug: 'sahara-slide',
    name: 'Sahara Slide',
    category: 'Footwear',
    price: 21000,
    description:
      'Moulded footbed slides with a contoured arch and a soft, quick-dry strap. Made for beach days and lazy weekends.',
    sizes: shoeSizes,
    colors: ['#e8c9a0', '#b98a54'],
    icon: 'footprints',
    stock: 60,
    rating: 4.5,
    reviews: 112,
  },
  {
    id: 'p7',
    slug: 'voyager-duffle',
    name: 'Voyager Duffle',
    category: 'Bags',
    price: 76000,
    description:
      '45L water-resistant duffle with a padded shoulder strap, shoe compartment and airline-friendly dimensions.',
    sizes: oneSize,
    colors: ['#1f2937', '#0b0f17'],
    icon: 'bag',
    stock: 14,
    rating: 4.9,
    reviews: 38,
  },
  {
    id: 'p8',
    slug: 'market-tote',
    name: 'Market Tote',
    category: 'Bags',
    price: 24500,
    compareAt: 30000,
    description:
      'Reinforced canvas tote with an inner zip pocket. Roomy enough for the market run, sturdy enough for daily commutes.',
    sizes: oneSize,
    colors: ['#84cc16', '#3f7d0b'],
    icon: 'bag',
    badge: 'Sale',
    stock: 40,
    rating: 4.4,
    reviews: 67,
  },
  {
    id: 'p9',
    slug: 'compass-sling',
    name: 'Compass Sling',
    category: 'Bags',
    price: 31000,
    description:
      'Compact crossbody sling with hidden zip pockets. Sits flat against the body and keeps essentials close.',
    sizes: oneSize,
    colors: ['#a855f7', '#5b1ea8'],
    icon: 'bag',
    stock: 31,
    rating: 4.7,
    reviews: 49,
  },
  {
    id: 'p10',
    slug: 'orbit-watch',
    name: 'Orbit Watch',
    category: 'Accessories',
    price: 89000,
    description:
      'Minimal stainless-steel case, sapphire-coated glass and a soft-touch strap. Water resistant to 50 metres.',
    sizes: oneSize,
    colors: ['#14b8a6', '#0b6b60'],
    icon: 'watch',
    badge: 'New',
    stock: 9,
    rating: 4.9,
    reviews: 22,
  },
  {
    id: 'p11',
    slug: 'solstice-shades',
    name: 'Solstice Shades',
    category: 'Accessories',
    price: 15500,
    description:
      'Polarised UV400 lenses in a lightweight, flexible frame. Sunny-day essential with a protective case included.',
    sizes: oneSize,
    colors: ['#fb923c', '#b8470b'],
    icon: 'glasses',
    stock: 52,
    rating: 4.6,
    reviews: 95,
  },
  {
    id: 'p12',
    slug: 'heritage-bead-bracelet',
    name: 'Heritage Bead Bracelet',
    category: 'Accessories',
    price: 9500,
    description:
      'Hand-strung glass beads on stretch cord, inspired by traditional West African beadwork. Stack it or wear it solo.',
    sizes: oneSize,
    colors: ['#f43f5e', '#9f1239'],
    icon: 'gem',
    stock: 80,
    rating: 4.8,
    reviews: 61,
  },
]

export function getProductBySlug(slug: string) {
  return products.find((p) => p.slug === slug)
}

export function getProductById(id: string) {
  return products.find((p) => p.id === id)
}
