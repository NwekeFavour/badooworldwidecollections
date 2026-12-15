import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { LoaderCircle, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input, NativeSelect } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { ProductArt } from '@/components/ProductArt'
import { apiRequest } from '@/context/AuthContext'
import { useProducts, productFromApi } from '@/context/ProductContext'
import { categoryLabel, type Category, type Product } from '@/data/products'
import { uploadProductImage } from '@/lib/products'
import { removeImageBackground } from '@/lib/removeBackground'
import { colorSwatch } from '@/lib/colors'
import { formatNaira } from '@/lib/utils'

const PRESET_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One size']

function slugFromName(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/g, '')
}

interface Draft {
  name: string
  slug: string
  category: Category
  price: string
  compareAt: string
  stock: string
  sizes: string
  availableColors: string
  badge: string
  status: NonNullable<Product['status']>
  description: string
}

const emptyDraft: Draft = {
  name: '', slug: '', category: 'Apparel', price: '', compareAt: '', stock: '10',
  sizes: '', availableColors: '', badge: '', status: 'draft', description: '',
}

export default function AdminProducts() {
  const [items, setItems] = useState<Product[]>([])
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false)
  const [customSize, setCustomSize] = useState('')
  const [showCustomSize, setShowCustomSize] = useState(false)
  const [existingImages, setExistingImages] = useState<string[]>([])
  const [selectedImages, setSelectedImages] = useState<File[]>([])
  const [imagesChanged, setImagesChanged] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [processingImages, setProcessingImages] = useState(false)
  const [removeBackgroundEnabled, setRemoveBackgroundEnabled] = useState(false)
  const [preserveLightClothing, setPreserveLightClothing] = useState(false)
  const [processingProgress, setProcessingProgress] = useState('')
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { refresh: refreshStorefront } = useProducts()

  const loadProducts = useCallback(async () => {
    try {
      const { products } = await apiRequest<{ products: Parameters<typeof productFromApi>[0][] }>('/api/admin/products?limit=100')
      setItems(products.map(productFromApi))
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load products.')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void loadProducts() }, [loadProducts])

  const filtered = useMemo(() => items.filter((product) =>
    `${product.name} ${product.category} ${product.slug}`.toLowerCase().includes(q.toLowerCase()),
  ), [items, q])

  function startCreate() {
    setEditing(null)
    setDraft(emptyDraft)
    setSlugManuallyEdited(false)
    setCustomSize('')
    setShowCustomSize(false)
    setExistingImages([])
    setSelectedImages([])
    setImagesChanged(false)
    setRemoveBackgroundEnabled(false)
    setPreserveLightClothing(false)
    setProcessingProgress('')
    setError(null)
    setOpen(true)
  }

  function startEdit(product: Product) {
    setEditing(product)
    setSlugManuallyEdited(true)
    setDraft({
      name: product.name, slug: product.slug, category: product.category,
      price: String(product.price), compareAt: product.compareAt ? String(product.compareAt) : '',
      stock: String(product.stock), sizes: product.sizes.join(', '), availableColors: product.availableColors?.join(', ') || '', badge: product.badge || '',
      status: product.status || 'draft', description: product.description,
    })
    setCustomSize('')
    setShowCustomSize(false)
    setExistingImages(product.images || (product.image ? [product.image] : []))
    setSelectedImages([])
    setImagesChanged(false)
    setRemoveBackgroundEnabled(false)
    setPreserveLightClothing(false)
    setProcessingProgress('')
    setError(null)
    setOpen(true)
  }

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!draft.sizes.split(',').some((size) => size.trim())) {
      setError('Choose at least one available size, or add a custom size.')
      return
    }
    setSaving(true)
    try {
      let processedImages = selectedImages
      if (removeBackgroundEnabled && selectedImages.length > 0) {
        setProcessingImages(true)
        processedImages = []
        for (let index = 0; index < selectedImages.length; index += 1) {
          setProcessingProgress(`Image ${index + 1} of ${selectedImages.length}`)
          const processed = await removeImageBackground(selectedImages[index], (_key, current, total) => {
            if (total > 0) setProcessingProgress(`Image ${index + 1} of ${selectedImages.length} — ${Math.round((current / total) * 100)}%`)
          }, preserveLightClothing)
          processedImages.push(processed)
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
        }
        setProcessingImages(false)
        setProcessingProgress('')
      }
      const uploaded = await Promise.all(processedImages.map(uploadProductImage))
      const body: Record<string, unknown> = {
        name: draft.name.trim(),
        category: draft.category,
        price: Number(draft.price),
        compareAt: draft.compareAt ? Number(draft.compareAt) : null,
        sizes: draft.sizes.split(',').map((size) => size.trim()).filter(Boolean),
        availableColors: draft.availableColors.split(',').map((color) => color.trim()).filter(Boolean),
        stock: Number(draft.stock),
        badge: draft.badge || null,
        status: draft.status,
        description: draft.description,
      }
      if (draft.slug.trim()) body.slug = draft.slug.trim()
      if (imagesChanged || !editing) body.images = [...existingImages, ...uploaded]

      if (editing) {
        await apiRequest(`/api/admin/products/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) })
      } else {
        await apiRequest('/api/admin/products', { method: 'POST', body: JSON.stringify(body) })
      }
      setOpen(false)
      setEditing(null)
      setSelectedImages([])
      await Promise.all([loadProducts(), refreshStorefront()])
      toast.success(editing ? 'Product updated' : 'Product uploaded', {
        description: `${draft.name.trim()} was saved successfully.`,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save product.')
      toast.error(editing ? 'Could not update product' : 'Could not upload product', {
        description: cause instanceof Error ? cause.message : 'Please try again.',
      })
    } finally {
      setSaving(false)
      setProcessingImages(false)
      setProcessingProgress('')
    }
  }

  async function confirmDelete(product: Product) {
    setDeleting(product.id)
    try {
      await apiRequest(`/api/admin/products/${product.id}`, { method: 'DELETE' })
      await Promise.all([loadProducts(), refreshStorefront()])
      toast.success('Product deleted', { description: `${product.name} and its uploaded photos were removed.` })
    } catch (cause) {
      toast.error('Could not delete product', { description: cause instanceof Error ? cause.message : 'Please try again.' })
    } finally { setDeleting(null) }
  }

  function onDelete(product: Product) {
    toast(`Delete ${product.name}?`, {
      description: 'This also removes its uploaded photos.',
      action: { label: 'Delete', onClick: () => { void confirmDelete(product) } },
      cancel: { label: 'Cancel', onClick: () => {} },
      duration: 10_000,
    })
  }

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const selectedSizes = draft.sizes.split(',').map((size) => size.trim()).filter(Boolean)
  function toggleSize(size: string) {
    const next = selectedSizes.includes(size) ? selectedSizes.filter((item) => item !== size) : [...selectedSizes, size]
    setField('sizes', next.join(', '))
  }
  function addCustomSize() {
    const value = customSize.trim()
    if (!value || selectedSizes.some((size) => size.toLowerCase() === value.toLowerCase())) return
    if (selectedSizes.length >= 20) {
      setError('You can add up to 20 sizes per product.')
      return
    }
    setField('sizes', [...selectedSizes, value].join(', '))
    setCustomSize('')
    setShowCustomSize(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[22px] font-extrabold tracking-[-0.04em] md:text-[26px] xl:text-[30px]">Products</h1>
          <p className="mt-1 text-muted-foreground">{items.length} T-shirt styles in your catalogue.</p>
        </div>
        <Button onClick={startCreate}><Plus /> Add product</Button>
      </div>

      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogTitle>{editing ? 'Edit product' : 'Add product'}</DialogTitle>
          <DialogDescription>T-shirt details, available fits and colors, stock, and storefront photos.</DialogDescription>
          <form onSubmit={onSave} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="product-name">Name</Label>
              <Input id="product-name" value={draft.name} onChange={(event) => {
                const name = event.target.value
                setField('name', name)
                if (!slugManuallyEdited) setField('slug', slugFromName(name))
              }} minLength={2} maxLength={120} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-slug">URL slug</Label>
              <Input id="product-slug" value={draft.slug} onChange={(event) => {
                setSlugManuallyEdited(true)
                setField('slug', event.target.value)
              }} placeholder="Generated from name" />
              <p className="text-xs text-muted-foreground">Generated from the product name; edit it here to customize.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-category">Product type</Label>
              <NativeSelect id="product-category" value={draft.category} onChange={(event) => setField('category', event.target.value as Category)}>
                <option value="Apparel">T-Shirt</option>
                <option value="Cap">Cap</option>
                <option value="Tops">Tops</option>
                <option value="Jerseys">Jerseys</option>
              </NativeSelect>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-price">Price (₦)</Label>
              <Input id="product-price" type="number" min={0} step={1} value={draft.price} onChange={(event) => setField('price', event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-compare">Original price (₦)</Label>
              <Input id="product-compare" type="number" min={1} step={1} value={draft.compareAt} onChange={(event) => setField('compareAt', event.target.value)} />
              <p className="text-xs text-muted-foreground">Shown crossed out beside the current price for a sale.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-stock">Stock</Label>
              <Input id="product-stock" type="number" min={0} step={1} value={draft.stock} onChange={(event) => setField('stock', event.target.value)} required />
            </div>
            <div className="space-y-4 rounded-2xl border border-neutral-300 bg-neutral-50/60 p-4 sm:col-span-2">
              <div>
                <Label className="text-rose-950">Available sizes</Label>
                <p className="mt-1 text-xs text-rose-900/70">Choose every size in stock. Add a custom size if needed.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {PRESET_SIZES.map((size) => {
                    const selected = selectedSizes.includes(size)
                    return <button key={size} type="button" aria-pressed={selected} onClick={() => toggleSize(size)} className={`rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors ${selected ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-rose-200 bg-white text-rose-950 hover:border-rose-400'}`}>{size}</button>
                  })}
                  {selectedSizes.filter((size) => !PRESET_SIZES.includes(size)).map((size) => (
                    <button key={size} type="button" aria-pressed="true" onClick={() => toggleSize(size)} className="rounded-full border border-emerald-700 bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white">{size} <span aria-hidden="true">×</span></button>
                  ))}
                  <button type="button" onClick={() => setShowCustomSize((shown) => !shown)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-rose-400 bg-white px-3.5 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100"><Plus className="size-4" /> Custom size</button>
                </div>
                {showCustomSize && <div className="mt-3 flex gap-2"><Input autoFocus value={customSize} onChange={(event) => setCustomSize(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustomSize() } }} placeholder="e.g. 3XL or 42" className="border-rose-200 bg-white focus-visible:border-rose-500 focus-visible:ring-rose-500/15" /><Button type="button" onClick={addCustomSize} disabled={!customSize.trim()}>Add size</Button></div>}
              </div>
              <div className="border-t border-rose-200 pt-4">
                <Label htmlFor="product-colors" className="text-rose-950">Available colors</Label>
                <p className="mt-1 text-xs text-rose-900/70">Add the colors customers can choose, separated by commas.</p>
                <Input id="product-colors" value={draft.availableColors} onChange={(event) => setField('availableColors', event.target.value)} placeholder="Black, White, Watermelon red" className="mt-2 border-rose-200 bg-white focus-visible:border-rose-500 focus-visible:ring-rose-500/15" />
                <div className="mt-3 flex flex-wrap gap-2">
                  {draft.availableColors.split(',').map((color) => color.trim()).filter(Boolean).map((color) => <span key={color} className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-950"><span aria-hidden="true" className="size-3 rounded-full border border-black/10" style={{ background: colorSwatch(color) }} />{color}</span>)}
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-badge">Badge</Label>
              <NativeSelect id="product-badge" value={draft.badge} onChange={(event) => setField('badge', event.target.value)}>
                <option value="">None</option><option value="New">New</option><option value="Sale">Sale</option>
              </NativeSelect>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-status">Status</Label>
              <NativeSelect id="product-status" value={draft.status} onChange={(event) => setField('status', event.target.value as Draft['status'])}>
                <option value="draft">Draft</option><option value="active">Live</option><option value="archived">Archived</option>
              </NativeSelect>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="product-description">Description</Label>
              <textarea id="product-description" rows={3} value={draft.description} onChange={(event) => setField('description', event.target.value)} className="w-full rounded-xl border border-input bg-card px-4 py-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15" />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="product-images">Photos</Label>
              <Input id="product-images" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="pt-2" onChange={(event) => {
                const files = Array.from(event.target.files || [])
                setSelectedImages((current) => [...current, ...files].slice(0, Math.max(0, 8 - existingImages.length)))
                if (files.length) setImagesChanged(true)
                event.target.value = ''
              }} />
              <p className="text-xs text-muted-foreground">JPEG, PNG, WebP, or AVIF; max 8MB each. Images are resized and stored in R2.</p>
              {selectedImages.length > 0 && (
                <div className="space-y-2">
                  <label htmlFor="remove-background" className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-white p-3 text-sm">
                    <Checkbox
                      id="remove-background"
                      checked={removeBackgroundEnabled}
                      onCheckedChange={(checked) => setRemoveBackgroundEnabled(checked === true)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="block font-semibold text-neutral-900">Remove photo backgrounds</span>
                      <span className="block text-xs text-muted-foreground">Only enable this for photos with a distracting background.</span>
                    </span>
                  </label>
                  {removeBackgroundEnabled && (
                    <>
                      <label htmlFor="preserve-light-clothing" className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-white p-3 text-sm">
                        <Checkbox
                          id="preserve-light-clothing"
                          checked={preserveLightClothing}
                          onCheckedChange={(checked) => setPreserveLightClothing(checked === true)}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="block font-semibold text-neutral-900">Preserve white/light clothing</span>
                          <span className="block text-xs text-muted-foreground">Keeps neutral light pixels opaque. It may also preserve a plain light backdrop.</span>
                        </span>
                      </label>
                      <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        Please be patient while we remove the background from the image. It usually takes about a minute.
                      </p>
                    </>
                  )}
                </div>
              )}
              {(existingImages.length > 0 || selectedImages.length > 0) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {existingImages.map((image) => (
                    <div key={image} className="relative size-16 overflow-hidden rounded-lg bg-muted">
                      <img src={image} alt="Product" className="size-full object-cover" />
                      <button type="button" aria-label="Remove photo" onClick={() => { setExistingImages((current) => current.filter((item) => item !== image)); setImagesChanged(true) }} className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-white/90"><X className="size-3" /></button>
                    </div>
                  ))}
                  {selectedImages.map((file, index) => (
                    <div key={`${file.name}-${index}`} className="relative grid size-16 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
                      <Upload className="size-5" />
                      <button type="button" aria-label="Remove selected photo" onClick={() => { setSelectedImages((current) => current.filter((_, i) => i !== index)); setImagesChanged(true) }} className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-white/90"><X className="size-3" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
            <Button type="submit" size="lg" className="h-auto min-h-11 w-full whitespace-normal px-4 py-3 text-center sm:col-span-2" disabled={saving}>
              {saving && <LoaderCircle className="size-4 shrink-0 animate-spin" />}
              <span className="min-w-0 break-words">
                {saving
                  ? processingImages
                    ? `Removing backgrounds… ${processingProgress}`
                    : 'Saving product…'
                  : editing
                    ? 'Save changes'
                    : 'Create product'}
              </span>
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search products" className="rounded-full pl-10" aria-label="Search products" />
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="border-b text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-semibold">Product</th>
                <th className="px-5 py-3 font-semibold">Category</th>
                <th className="px-5 py-3 font-semibold">Price</th><th className="px-5 py-3 font-semibold">Stock</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading && <tr><td colSpan={6} className="px-5 py-12 text-center text-muted-foreground"><LoaderCircle className="mr-2 inline size-4 animate-spin" />Loading products…</td></tr>}
              {!loading && filtered.map((product) => (
                <tr key={product.id} className="hover:bg-black/[0.02]">
                  <td className="min-w-[14rem] px-5 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <ProductArt product={product} className="w-11 shrink-0 rounded-lg" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold" title={product.name}>{product.name}</p>
                        <p className="truncate text-xs text-muted-foreground" title={product.slug}>{product.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{categoryLabel[product.category]}</td>
                  <td className="px-5 py-3 font-semibold">{formatNaira(product.price)}</td>
                  <td className="px-5 py-3"><Badge variant={product.stock <= 12 ? 'warning' : 'success'}>{product.stock <= 12 ? `Low · ${product.stock}` : `${product.stock} in stock`}</Badge></td>
                  <td className="px-5 py-3"><Badge variant={product.status === 'active' ? 'success' : product.status === 'archived' ? 'muted' : 'warning'}>{product.status || 'draft'}</Badge></td>
                  <td className="px-5 py-3"><div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => startEdit(product)} aria-label={`Edit ${product.name}`}><Pencil /> Edit</Button><Button variant="outline" size="sm" disabled={deleting === product.id} onClick={() => void onDelete(product)} aria-label={`Delete ${product.name}`}>{deleting === product.id ? <LoaderCircle className="animate-spin" /> : <Trash2 />}</Button></div></td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-muted-foreground">{q ? `No products match “${q}”.` : 'No products yet. Add your first product.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
