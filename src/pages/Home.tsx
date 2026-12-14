import {
  ArrowRight,
  ArrowUpRight,
  RotateCcw,
  ShieldCheck,
  Star,
  Truck,
} from "lucide-react";
import { motion, useScroll, useTransform } from "motion/react";
import { Link } from "react-router-dom";
import { productIcons } from "@/components/ProductArt";
import { ProductCard } from "@/components/ProductCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { categories, categoryLabel, type Category } from "@/data/products";
import { useProducts } from "@/context/ProductContext";
import { cn } from "@/lib/utils";

const promises = [
  {
    icon: Truck,
    title: "Worldwide delivery",
    text: "Tracked shipping to 90+ countries. Free over ₦100,000.",
  },
  {
    icon: RotateCcw,
    title: "Free returns",
    text: "Not quite right? Send it back within 14 days.",
  },
  {
    icon: ShieldCheck,
    title: "Secure checkout",
    text: "Pay by card or bank transfer. Your details stay protected.",
  },
];

const tileLayout: Record<Category, string> = {
  Apparel: "col-span-2 lg:row-span-2 min-h-[22rem]",
  Cap: "min-h-44",
  Tops: "lg:col-span-1 col-span-2 min-h-44",
  Jerseys: "col-span-2 min-h-44",
  Footwear: "min-h-44",
  Bags: "min-h-44",
  Accessories: "col-span-2 min-h-44",
};

function CategoryTile({ name, blurb }: { name: Category; blurb: string }) {
  const { products } = useProducts();
  const list = products.filter((p) => p.category === name);
  const sample = list[0];
  const fallbackIcon = {
    Apparel: "shirt",
    Cap: "shirt",
    Tops: "shirt",
    Jerseys: "shirt",
    Footwear: "footprints",
    Bags: "bag",
    Accessories: "gem",
  } as const;
  const colors: Record<Category, [string, string]> = {
    Apparel: ["#64748b", "#334155"],
    Cap: ["#f97316", "#c2410c"],
    Tops: ["#ec4899", "#be185d"],
    Jerseys: ["#14b8a6", "#0f766e"],
    Footwear: ["#3b82f6", "#1d4ed8"],
    Bags: ["#22c55e", "#15803d"],
    Accessories: ["#f59e0b", "#b45309"],
  };
  const Icon = productIcons[sample?.icon ?? fallbackIcon[name]];
  const tint = sample?.colors[0] ?? colors[name][0];
  return (
    <Link
      to={`/shop?category=${name}`}
      className={cn(
        "group relative flex overflow-hidden rounded-[28px] border border-black/[0.04] bg-white p-6 transition-transform duration-300 active:scale-[0.985]",
        tileLayout[name],
      )}
      style={{
        backgroundImage: `linear-gradient(180deg, #fff 30%, ${tint}1c)`,
      }}
    >
      <div className="relative z-10 flex flex-col justify-between">
        <div>
          <h3 className="font-display text-2xl font-extrabold sm:text-3xl">
            {categoryLabel[name]}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {list.length} {list.length === 1 ? "item" : "items"}
            {(name === "Apparel" || name === "Accessories") && (
              <span className="hidden sm:inline"> · {blurb}</span>
            )}
          </p>
        </div>
      </div>
      <span className="absolute bottom-5 left-6 z-10 grid size-9 place-items-center rounded-full bg-ink text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
        <ArrowUpRight className="size-4" />
      </span>
      {sample?.image ? (
        <img
          src={sample.image}
          alt=""
          loading="lazy"
          className="absolute -bottom-6 -right-4 h-[88%] max-w-none object-contain drop-shadow-[0_16px_24px_rgba(0,0,0,0.15)] transition-transform duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <Icon
          className="absolute bottom-5 right-5 size-20 transition-transform duration-500 group-hover:scale-110 sm:size-24"
          style={{ color: sample?.colors[1] ?? colors[name][1] }}
          strokeWidth={1}
        />
      )}
    </Link>
  );
}

export default function Home() {
  const { products } = useProducts();
  const arrivals = products.slice(0, 8);
  const ticker = [
    "Free delivery over ₦100,000",
    "4.9 rating",
    "3 colours",
    "Shipped worldwide",
  ];

  // inside your component:
  const { scrollY } = useScroll();
  const leftX = useTransform(scrollY, [0, 500], [0, -90]);
  const rightX = useTransform(scrollY, [0, 500], [0, 90]);
  const shirtY = useTransform(scrollY, [0, 500], [0, 50]);

  return (
    <>
      {/* Hero */}

      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
          <motion.p
            className="mx-auto w-fit rounded-full bg-black/[0.05] px-4 py-1.5 text-sm font-semibold text-brand"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            New · BW Signature Shirt
          </motion.p>

          {/* Stage */}
          <div className="relative mt-6 flex min-h-[32rem] items-center justify-center sm:mt-8 sm:min-h-[46rem]">
            {/* soft glow behind the shirt */}
            <div className="absolute left-1/2 top-1/2 size-[22rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,#ffffff_0%,#ececf0_70%,transparent_100%)] sm:size-[36rem]" />

            {/* headline behind the shirt */}
            <h1
              aria-label="Everyday, worldwide."
              className="pointer-events-none relative select-none text-center font-display text-[16vw] font-extrabold uppercase leading-[0.8] tracking-[-0.06em] sm:text-[13vw] lg:text-[10.5rem]"
            >
              <motion.span
                aria-hidden
                style={{ x: leftX }}
                className="block"
                initial={{ opacity: 0, x: -60 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.7, ease: "easeOut" }}
              >
                Everyday
              </motion.span>
              <motion.span
                aria-hidden
                style={{ x: rightX }}
                className="block text-transparent [-webkit-text-stroke:2px_#0a0a0a]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.7, delay: 0.15, ease: "easeOut" }}
              >
                worldwide
              </motion.span>
            </h1>

            {/* shirt in front */}
            <motion.div
              style={{ y: shirtY }}
              className="absolute inset-0 z-10 grid place-items-center"
            >
              <motion.img
                src="/bw-shirts.png"
                alt="The BW Signature Shirt in black, white and red"
                width={900}
                height={1115}
                className="h-[30rem] w-auto object-contain drop-shadow-[0_30px_35px_rgba(0,0,0,0.22)] sm:h-[40rem]"
                initial={{ opacity: 0, scale: 0.92, rotate: -4 }}
                animate={{ opacity: 1, scale: 1, rotate: 0, y: [0, -12, 0] }}
                transition={{
                  opacity: { duration: 0.8 },
                  scale: { duration: 0.8 },
                  rotate: { duration: 0.8 },
                  y: { duration: 5, repeat: Infinity, ease: "easeInOut" },
                }}
              />
            </motion.div>

            {/* spinning badge */}
            <Link
              to="/product/bw-signature-shirt"
              aria-label="Buy the BW Signature Shirt"
              className="absolute right-0 top-0 z-20 grid size-28 place-items-center rounded-full bg-brand text-white shadow-lg transition-transform hover:scale-105 sm:right-6 sm:top-6 sm:size-36"
            >
              <motion.svg
                viewBox="0 0 100 100"
                className="absolute inset-0 size-full"
                animate={{ rotate: 360 }}
                transition={{ duration: 18, ease: "linear", repeat: Infinity }}
                aria-hidden
              >
                <defs>
                  <path
                    id="bw-circle"
                    d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0"
                  />
                </defs>
                <text className="fill-white text-[8px] font-bold uppercase">
                  <textPath
                    href="#bw-circle"
                    textLength="236"
                    lengthAdjust="spacing"
                  >
                    New · BW Signature Shirt · Shop now ·
                  </textPath>
                </text>
              </motion.svg>
              <ArrowUpRight className="relative size-7" />
            </Link>

            {/* chips */}
            <motion.div
              className="glass absolute left-0 top-[22%] z-20 hidden -rotate-3 items-center gap-3 rounded-2xl px-4 py-3 sm:flex"
              whileHover={{ rotate: 0, scale: 1.04 }}
            >
              <span className="grid size-9 place-items-center rounded-xl bg-ink text-white">
                <Truck className="size-4" />
              </span>
              <p className="text-sm font-semibold leading-tight">
                Free delivery
                <span className="block text-xs font-medium text-muted-foreground">
                  on orders over ₦100,000
                </span>
              </p>
            </motion.div>

            <motion.div
              className="glass absolute bottom-[14%] right-0 z-20 hidden rotate-3 items-center gap-3 rounded-2xl px-4 py-3 sm:flex"
              whileHover={{ rotate: 0, scale: 1.04 }}
            >
              <span className="grid size-9 place-items-center rounded-xl bg-[#ffcc00]/30">
                <Star className="size-4 fill-[#ffb100] text-[#ffb100]" />
              </span>
              <p className="text-sm font-semibold leading-tight">
                4.9 rating
                <span className="block text-xs font-medium text-muted-foreground">
                  loved by customers
                </span>
              </p>
            </motion.div>

            <div className="glass absolute bottom-2 left-0 z-20 flex items-center gap-3 rounded-full py-2.5 pl-3 pr-4 sm:bottom-6">
              <span className="flex -space-x-1.5" aria-hidden>
                <span className="size-5 rounded-full border-2 border-white bg-ink" />
                <span className="size-5 rounded-full border-2 border-white bg-white ring-1 ring-black/10" />
                <span className="size-5 rounded-full border-2 border-white bg-brand" />
              </span>
              <span className="text-sm font-semibold">3 colours</span>
            </div>
          </div>

          {/* copy + CTAs */}
          <div className="mt-8 flex flex-col items-center gap-6 md:flex-row md:justify-between">
            <p className="max-w-md text-center text-[16px] leading-relaxed text-muted-foreground md:text-left md:text-lg">
              Everyday T-shirts in the fits and colors you want, shipped
              wherever you are.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild size="lg">
                <Link to="/product/bw-signature-shirt">Buy now</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/shop">
                  Shop T-shirts <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {/* marquee */}
        <div
          className="mt-12 overflow-hidden bg-ink py-3 text-white sm:mt-16"
          aria-hidden
        >
          <motion.div
            className="flex w-max whitespace-nowrap text-sm font-bold uppercase tracking-widest"
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: 30, ease: "linear", repeat: Infinity }}
          >
            {[...ticker, ...ticker, ...ticker, ...ticker].map((t, i) => (
              <span key={i} className="flex items-center pr-10">
                {t}
                <Star className="ml-10 size-3 fill-current" />
              </span>
            ))}
          </motion.div>
        </div>
      </section>

            {/* Campaign */}
      <section className="relative overflow-hidden bg-ink py-20 text-white sm:py-28">
        <div aria-hidden className="absolute -left-24 top-10 size-96 rounded-full bg-[#ff8a00]/30 blur-3xl" />
        <div aria-hidden className="absolute -right-24 bottom-0 size-96 rounded-full bg-[#1d6bff]/30 blur-3xl" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-2 lg:gap-20">
          {/* copy */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
          >
            <h2 className="sm:mt-5 font-display lg:text-[40x] text-[35px]  font-extrabold leading-[0.92] tracking-[-0.045em] sm:text-7xl">
              Fly the
              <br />
              <span className="text-transparent [-webkit-text-stroke:2px_#ffffff]">whole world.</span>
            </h2>
            <p className="mt-6 max-w-md text-base leading-relaxed text-white/70 sm:text-lg">
              Race flags, a blue eagle and a globe, sprayed in chrome and orange. Our loudest graphic yet, in black
              and white.
            </p>

            <dl className="mt-8 grid max-w-md grid-cols-3 divide-x divide-white/15 border-y border-white/15 py-5">
              {[
                ['2', 'Colourways'],
                ['Oversized', 'Fit'],
                ['Front', 'Print'],
              ].map(([k, v]) => (
                <div key={v} className="min-w-0 px-3 first:pl-0 last:pr-0 sm:px-4">
                  <dt className="truncate font-display text-base font-extrabold sm:text-xl lg:text-2xl">{k}</dt>
                  <dd className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-white/55 sm:text-xs sm:tracking-wider">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-white text-ink hover:bg-white/90">
                <Link to="/product/bw-eagle-tee">Shop the drop</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
              >
                <Link to="/shop">
                  View all <ArrowRight />
                </Link>
              </Button>
            </div>
          </motion.div>

          {/* visual */}
          <motion.div
            className="relative mx-auto w-full max-w-md lg:max-w-none"
            initial={{ opacity: 0, y: 50, rotate: 3 }}
            whileInView={{ opacity: 1, y: 0, rotate: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
          >
            <div aria-hidden className="absolute inset-0 -rotate-3 rounded-[2.5rem] bg-gradient-to-br from-[#fff] via-neutal-200 to-[#fff]" />
            <div className="relative overflow-hidden rounded-[2.5rem] shadow-2xl">
              <img
                src="/bw-campaign.png"
                alt="Badoo Worldwide eagle and globe T-shirt in black and white"
                width={1224}
                height={1280}
                loading="lazy"
                className="w-full object-contain"
              />
            </div>

            <Link
              to="/product/bw-eagle-tee"
              className="absolute -right-2 top-6 z-10 flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-lg ring-1 ring-white/20 transition-transform hover:scale-105 sm:-right-5"
            >
              New drop <ArrowUpRight className="size-4" />
            </Link>

            <div className="glass absolute -bottom-4 left-4 z-10 flex items-center gap-3 rounded-full py-2.5 pl-3 pr-4 text-ink sm:-left-4">
              <span className="flex -space-x-1.5" aria-hidden>
                <span className="size-5 rounded-full border-2 border-white bg-black" />
                <span className="size-5 rounded-full border-2 border-white bg-white ring-1 ring-black/10" />
              </span>
              <span className="text-sm font-semibold">Black / White</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Categories — bento */}
      <section className="mx-auto max-w-6xl px-4 pt-24 sm:px-6">
        <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Find your T-shirt.
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
          {categories.map((c) => (
            <CategoryTile key={c.name} name={c.name} blurb={c.blurb} />
          ))}
        </div>
      </section>

      {/* Arrivals — horizontal carousel */}
      <section className="pt-24">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-end justify-between px-4 sm:px-6">
            <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Fresh arrivals.
            </h2>
            <Link
              to="/shop"
              className="text-sm font-semibold text-brand hover:opacity-70"
            >
              See all →
            </Link>
          </div>
          <div className="no-scrollbar mt-8 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:scroll-px-6 sm:px-6">
            {arrivals.map((p) => (
              <div
                key={p.id}
                className="w-[64%] shrink-0 snap-start sm:w-64 lg:w-72"
              >
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Promises — grouped list */}
      <section className="mx-auto max-w-3xl px-4 pt-24 sm:px-6">
        <Card className="divide-y">
          {promises.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-center gap-4 p-5 sm:p-6">
              <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-ink text-white">
                <Icon className="size-5" />
              </span>
              <div>
                <h3 className="font-sans text-[15px] font-semibold tracking-normal">
                  {title}
                </h3>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      {/* Newsletter */}
      <section className="mx-auto max-w-xl px-4 pt-24 text-center sm:px-6">
        <h2 className="font-display text-3xl font-extrabold tracking-tight">
          First to know.
        </h2>
        <p className="mt-2 text-muted-foreground">
          New drops and restocks, straight to your inbox.
        </p>
        <form
          className="mt-6 flex items-center rounded-full bg-white p-1.5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
          onSubmit={(e) => e.preventDefault()}
        >
          <Input
            type="email"
            placeholder="Email address"
            aria-label="Email address"
            className="h-10 border-0 bg-transparent px-4 focus-visible:bg-transparent focus-visible:ring-0"
          />
          <Button type="submit" className="shrink-0">
            Subscribe
          </Button>
        </form>
      </section>
    </>
  );
}
