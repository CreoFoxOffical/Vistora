"use client";
import { useEffect, useRef, useState } from "react";
import {
  Search,
  Heart,
  Link2,
  ShoppingBag,
  UserRound,
  LayoutGrid,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  Star,
  X,
  Minus,
  Plus,
} from "lucide-react";

import { Updates } from "./updates";
import { SearchLibrary, SaveSearch } from "./saved-searches";
import { recentViews } from "./orders";
import { unreadCount } from "./orders";
import { JoinSeller } from "./join-seller";
import { publicPages } from "./orders";
import { Seller } from "./seller";
import { storefront } from "./orders";
import { products as initialProducts, money, type Bag } from "./catalog";
import { setMembership } from "./orders";
import { Account } from "./account";
import { editShopping, type Edit, type Shopping } from "./catalog";
import { shoppingSession, updateShopping } from "./orders";
import { Questions } from "./questions";
import { ProductReviews } from "./reviews";
import { ProductFilters, emptyFilters, matchesFilters } from "./filters";
import { Comparison } from "./comparison";
import { BagCoupon, type Deal } from "./coupons";
import { DeliveryEstimate } from "./delivery-estimate";
import { Checkout, History } from "./checkout";
const categories = [
  "All categories",
  ...new Set(initialProducts.map((p) => p.category)),
];
const slides = [
  [
    "The tech edit",
    "Upgrade your everyday.",
    "Discover thoughtfully designed essentials.",
    "Electronics",
    4,
  ],
  [
    "The style edit",
    "Step into comfort.",
    "Explore laid-back styles for daily wear.",
    "Fashion",
    1,
  ],
  [
    "The home edit",
    "Light up your space.",
    "Find warm touches for every room.",
    "Home & Living",
    2,
  ],
] as const;
export default function Store() {
  const [slide, setSlide] = useState(0);
  const [section, setSection] = useState("Trending now");
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(0);
  const [coupon, setCoupon] = useState<Deal | null>(null);
  const [panel, setPanel] = useState("");
  const imageFor = (id: number) =>
    id < initialProducts.length ? "/" + id + ".webp" : "/listing/" + id;
  const [compared, setCompared] = useState<number[]>([]);
  function toggleCompare(id: number) {
    setCompared((old) =>
      old.includes(id)
        ? old.filter((item) => item !== id)
        : old.length < 3
          ? [...old, id]
          : old,
    );
  }
  const [copyMessage, setCopyMessage] = useState("");
  function clearProductUrl() {
    const url = new URL(location.href);
    if (!url.searchParams.has("product")) return;
    url.searchParams.delete("product");
    window.history.replaceState(null, "", url);
  }
  const [active, setActive] = useState(0);
  const [waiting, setWaiting] = useState<number[]>([]);
  const [prices, setPrices] = useState<Record<number, number>>({});
  const [saved, setSaved] = useState<number[]>([]);
  const [bag, setBag] = useState<Bag>({});
  const [ready, setReady] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  const [sort, setSort] = useState("Featured");
  const dialog = useRef<HTMLDialogElement>(null);
  const listing = useRef<HTMLElement>(null);
  const [products, setProducts] = useState(() =>
    initialProducts.map((p) => ({ ...p, stock: 99, family: "", option: "" })),
  );
  const [zones, setZones] = useState<
    Awaited<ReturnType<typeof storefront>>["zones"]
  >([]);
  const [pages, setPages] = useState<Awaited<ReturnType<typeof publicPages>>>(
    [],
  );
  const [seller, setSeller] = useState("");
  const [member,setMember]=useState(false);
  const [updatingMembership,setUpdatingMembership]=useState(false);
  const [membershipError,setMembershipError]=useState("");
  async function refreshCatalog() {
    const catalog = await storefront();
    setProducts(catalog.items);
    setZones(catalog.zones);
    setMember(catalog.member);
    setSeller(catalog.seller);
    setPages(await publicPages());
    return catalog.items;
  }
  const [recent, setRecent] = useState<number[]>([]);
  const [historyError, setHistoryError] = useState("");
  function historyAction(
    operation: "list" | "view" | "clear" | "remove",
    id = -1,
    user = email,
  ) {
    return enqueue(async () => {
      try {
        const key = "vistora-recent";
        let next: number[] = [];
        if (user) next = await recentViews(user, operation, id);
        else {
          if (operation !== "clear") {
            const stored = JSON.parse(localStorage.getItem(key) ?? "[]");
            if (Array.isArray(stored))
              next = stored
                .filter((n) => Number.isSafeInteger(n) && n >= 0 && n !== id)
                .slice(0, 12);
            if (operation === "view") next = [id, ...next].slice(0, 12);
          }
          if (operation === "clear") localStorage.removeItem(key);
          else if (operation !== "list")
            localStorage.setItem(key, JSON.stringify(next));
        }
        setRecent(next);
        setHistoryError("");
      } catch {
        setHistoryError(
          "Could not update recently viewed products. Please reload.",
        );
      }
    });
  }
  const [destination, setDestination] = useState("");
  const [email, setEmail] = useState("");
  const [syncError, setSyncError] = useState("");
  const queue = useRef(Promise.resolve());
  function enqueue(task: () => Promise<void>) {
    queue.current = queue.current
      .then(task)
      .catch(() =>
        setSyncError(
          "Could not sync your bag. Reload to recover the last saved version.",
        ),
      );
    return queue.current;
  }
  function applyState(data: Shopping) {
    setSaved(data.saved);
    setPrices(data.prices ?? {});
    setWaiting(data.waiting ?? []);
    setBag(data.bag);
  }
  function loadCustomer(mergeGuest = false) {
    return enqueue(async () => {
      const { email: user, state } = await shoppingSession();
      const items = await refreshCatalog();
      const key = "vistora-v1" + (user ? ":" + user : "");
      let next = state ?? { bag: {}, saved: [] };
      for (const source of user && mergeGuest ? [key, "vistora-v1"] : [key]) {
        const local = localStorage.getItem(source);
        if (local) {
          const stored = JSON.parse(local);
          next = user ? await updateShopping(user, { merge: stored }) : stored;
          if (user) localStorage.removeItem(source);
        }
      }
      if (!user) {
        const tracked = new Set(next.waiting);
        for (const id of next.saved)
          if (items[id]?.stock === 0) tracked.add(id);
        if (tracked.size !== (next.waiting?.length ?? 0)) {
          next.waiting = [...tracked];
          localStorage.setItem(key, JSON.stringify(next));
        }
      }
      setUnread(await unreadCount());
      if (user !== email) setDestination("");
      setEmail(user);
      historyAction("list", -1, user);
      applyState(next);
      setReady(true);
    });
  }
  useEffect(() => {
    loadCustomer();
    const refresh = () => loadCustomer();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  useEffect(() => {
    if (!ready) return;
    function readProduct() {
      const value = new URLSearchParams(location.search).get("product");
      if (value === null) {
        if (dialog.current?.getAttribute("aria-label") === "Product details")
          dialog.current.close();
        return;
      }
      const sku = Number(value);
      if (
        !Number.isSafeInteger(sku) ||
        String(sku) !== value ||
        !products[sku]
      ) {
        open("Product unavailable");
        return;
      }
      historyAction("view", sku);
      setActive(sku);
      setCopyMessage("");
      open("Product details");
    }
    readProduct();
    window.addEventListener("popstate", readProduct);
    return () => window.removeEventListener("popstate", readProduct);
  }, [ready, products.length]);
  function edit(operation: Edit) {
    const next = editShopping(
      { saved, bag, prices, waiting },
      operation,
      products.length,
      products[operation.id]?.price,
      products[operation.id]?.stock,
    );
    applyState(next);
    if (email)
      enqueue(async () => {
        applyState(await updateShopping(email, operation));
      });
    else localStorage.setItem("vistora-v1", JSON.stringify(next));
  }
  function open(name: string, deal: Deal | null = null) {
    setCoupon(deal);
    if (name !== "Product details" && name !== "Product unavailable")
      clearProductUrl();
    if (name === "Account")
      unreadCount()
        .then(setUnread)
        .catch(() => setUnread(0));
    setMenu(false);
    setPanel(name);
    dialog.current?.showModal();
  }
  function closeDialog() {
    clearProductUrl();
    dialog.current?.close();
  }
  function browse(name: string) {
    setFilters(emptyFilters);
    if (name === "Recently viewed") setSort("Featured");
    setSection(name);
    setMenu(false);
    setQuery("");
    dialog.current?.close();
    requestAnimationFrame(() =>
      listing.current?.scrollIntoView({ behavior: "smooth" }),
    );
  }
  function change(id: number, delta: number) {
    edit({ id, action: delta > 0 ? "add" : "subtract" });
  }
  function favorite(id: number) {
    const liked = saved.includes(id);
    return (
      <button
        disabled={!ready}
        className="favorite"
        aria-label={"Save " + products[id].name}
        aria-pressed={liked}
        onClick={() => edit({ id, action: liked ? "unsave" : "save" })}
      >
        <Heart size={18} fill={liked ? "currentColor" : "none"} />
      </button>
    );
  }
  const [label, title, subtitle, category, photo] = slides[slide];
  const product = products[active];
  const options = product.family
    ? products
        .map((item, id) => ({ ...item, id }))
        .filter(
          (item) =>
            item.family === product.family &&
            !("restricted" in item && item.restricted),
        )
    : [];
  const terms = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const count = Object.values(bag).reduce((sum, n) => sum + n, 0);
  const results = products
    .map((p, id) => ({ ...p, id }))
    .filter((p) => {
      if ("restricted" in p && p.restricted) return false;
      if (
        (query.trim() || section !== "Trending now") &&
        !matchesFilters(p, filters)
      )
        return false;
      if (query.trim()) {
        const title = (p.name + " " + p.category).toLowerCase();
        const details = p.description.toLowerCase();
        return (
          terms.length > 0 &&
          terms.every(
            (term) =>
              title.includes(term) ||
              (term.length >= 3 && details.includes(term)),
          )
        );
      }
      if (section === "Trending now") return p.id < 4;
      if (section === "Recently viewed") return recent.includes(p.id);
      if (section === "Wishlist") return saved.includes(p.id);
      return section === categories[0] || section === p.category;
    });
  if (terms.length && sort === "Featured") {
    const score = (name: string) =>
      terms.filter((term) => name.toLowerCase().includes(term)).length;
    results.sort((a, b) => score(b.name) - score(a.name));
  }
  if (section === "Recently viewed" && !query.trim() && sort === "Featured")
    results.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
  if (sort === "Lowest price") results.sort((a, b) => a.price - b.price);
  if (sort === "Highest rated") results.sort((a, b) => b.rating - a.rating);
  return (
    <>
      {syncError && <p role="alert">{syncError}</p>}
      <header
        onKeyDown={(e) => {
          if (e.key === "Escape") setMenu(false);
        }}
      >
        <div className="wrap bar">
          <button
            className="brand"
            onClick={() => {
              browse("Trending now");
              window.scrollTo(0, 0);
            }}
          >
            <i />
            Vistora
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              listing.current?.scrollIntoView();
            }}
          >
            <Search size={21} />
            <input
              aria-label="Search products"
              placeholder="Search for products, brands and more"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setMenu(false);
              }}
            />
            {query && (
              <button aria-label="Clear search">
                <X onClick={() => setQuery("")} />
              </button>
            )}
          </form>
          <button
            disabled={!ready}
            aria-label="Account"
            onClick={() => open("Account")}
          >
            <UserRound />
            {unread > 0 && <sup>{unread}</sup>}
          </button>
          <button aria-label="Wishlist" onClick={() => browse("Wishlist")}>
            <Heart fill={saved.length ? "#152238" : "none"} />
          </button>
          <button
            aria-label="Shopping bag"
            onClick={() => open("Shopping bag")}
          >
            <ShoppingBag />
            <sup>{count}</sup>
          </button>
        </div>
        <nav className="wrap">
          <button aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <LayoutGrid size={18} />
            All Categories
            <ChevronDown size={16} />
          </button>
          {categories.slice(1).map((c) => (
            <button key={c} onClick={() => browse(c)}>
              {c}
            </button>
          ))}
          <button onClick={() => browse("Trending now")}>Trending</button>
        </nav>
        {menu && (
          <aside>
            {categories.map((c) => (
              <button key={c} onClick={() => browse(c)}>
                {c}
              </button>
            ))}
          </aside>
        )}
      </header>
      <main className="wrap" onClick={() => setMenu(false)}>
        {pages
          .filter((r) => r.slug === "announcement")
          .map((r) => (
            <section
              key={r.slug}
              className="my-4 rounded-xl p-3 bg-blue-50 break-words"
            >
              <b>{r.title}</b>
              <p>{r.body}</p>
            </section>
          ))}
        {!query.trim() && section === "Trending now" && (
          <section className={"hero slide" + slide}>
            <img
              src={photo === 4 ? "/hero.webp" : "/" + photo + ".webp"}
              alt={products[photo].name}
            />
            <small>{label}</small>
            <h1>{title}</h1>
            <p>{subtitle}</p>
            <button className="primary" onClick={() => browse(category)}>
              Explore collection <ArrowRight size={18} />
            </button>
            <div className="dots">
              {slides.map(([name], i) => (
                <button
                  aria-label={name}
                  aria-current={i === slide}
                  key={name}
                  onClick={() => setSlide(i)}
                />
              ))}
            </div>
            <div className="arrows">
              {[-1, 1].map((d) => (
                <button
                  key={d}
                  aria-label={d === 1 ? "Next slide" : "Previous slide"}
                  onClick={() =>
                    setSlide((slide + d + slides.length) % slides.length)
                  }
                >
                  {d === 1 ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
                </button>
              ))}
            </div>
          </section>
        )}
        <section ref={listing}>
          <div className="heading">
            <h2>{query.trim() ? "Search results" : section}</h2>
            {section === "Trending now" && !query.trim() ? (
              <button onClick={() => browse(categories[0])}>
                View all <ArrowRight size={17} />
              </button>
            ) : (
              <select
                aria-label="Sort products"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                {["Featured", "Lowest price", "Highest rated"].map((s) => (
                  <option key={s}>
                    {s === "Featured" &&
                    section === "Recently viewed" &&
                    !query.trim()
                      ? "Most recent"
                      : s}
                  </option>
                ))}
              </select>
            )}
          </div>
          {(query.trim() || section !== "Trending now") && (
            <ProductFilters
              filters={filters}
              update={setFilters}
              count={results.length}
            />
          )}
          {query.trim() && email && (
            <SaveSearch
              key={JSON.stringify([query, filters, sort, email])}
              criteria={{ query, filters, sort }}
            />
          )}
          {section === "Recently viewed" && !query.trim() && (
            <>
              {historyError && <p role="alert">{historyError}</p>}
              {recent.length > 0 && (
                <button
                  className="mb-4 text-blue-700"
                  onClick={() => historyAction("clear")}
                >
                  Clear viewing history
                </button>
              )}
            </>
          )}
          {!results.length && (
            <p>
              {Object.values(filters).some(Boolean)
                ? "No products match these filters."
                : !query.trim() && section === "Wishlist"
                  ? "Your wishlist is empty."
                  : section === "Recently viewed" && !query.trim()
                    ? "No recently viewed products."
                    : "No matching products."}
            </p>
          )}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
            {results.map((p) => (
              <article key={p.id}>
                {favorite(p.id)}
                <button
                  className="card"
                  disabled={!ready}
                  onClick={() => {
                    const url = new URL(location.href);
                    url.searchParams.set("product", String(p.id));
                    window.history.pushState(null, "", url);
                    setCopyMessage("");
                    historyAction("view", p.id);
                    setActive(p.id);
                    open("Product details");
                  }}
                >
                  <img alt="" src={imageFor(p.id)} />
                  {p.name}
                  <span>
                    <Star size={15} fill="orange" stroke="orange" />
                    {p.reviews
                      ? p.rating + " (" + p.reviews + ")"
                      : "No reviews yet"}
                  </span>
                  <b>
                    {money(p.price)} {p.stock === 0 && " � Sold out"}
                  </b>
                </button>
                {section === "Wishlist" &&
                  !query.trim() &&
                  waiting.includes(p.id) &&
                  p.stock > 0 && (
                    <div className="rounded-xl bg-emerald-50 p-3 my-2">
                      <b className="text-emerald-800">Back in stock</b>
                      <p>{p.stock} available</p>
                      <button
                        aria-label={"Dismiss stock alert for " + p.name}
                        onClick={() =>
                          edit({ id: p.id, action: "dismissStock" })
                        }
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                {section === "Wishlist" &&
                  !query.trim() &&
                  p.stock > 0 &&
                  prices[p.id] > p.price && (
                    <div className="my-2 rounded-lg bg-emerald-50 p-3">
                      <b className="text-emerald-800">
                        Price dropped by {money(prices[p.id] - p.price)}
                      </b>
                      <p>Previously {money(prices[p.id])}</p>
                      <button
                        aria-label={"Dismiss price drop for " + p.name}
                        className="text-sm mt-1"
                        onClick={() =>
                          edit({ id: p.id, action: "acknowledge" })
                        }
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                {section === "Wishlist" && !query.trim() && (
                  <button
                    className="mt-3 rounded-xl bg-slate-900 text-white py-2 px-3 text-sm disabled:opacity-60"
                    disabled={
                      !ready ||
                      !p.stock ||
                      (bag[p.id] ?? 0) >= Math.min(99, p.stock)
                    }
                    onClick={() => {
                      edit({ id: p.id, action: "moveToBag" });
                      open("Shopping bag");
                    }}
                  >
                    {!p.stock
                      ? "Out of stock"
                      : (bag[p.id] ?? 0) >= Math.min(99, p.stock)
                        ? "Bag limit reached"
                        : "Move to bag"}
                  </button>
                )}
                <button
                  className="compare-toggle"
                  aria-label={"Compare " + p.name}
                  aria-pressed={compared.includes(p.id)}
                  disabled={compared.length >= 3 && !compared.includes(p.id)}
                  onClick={() => toggleCompare(p.id)}
                >
                  {compared.includes(p.id) ? "Selected" : "+ Compare"}
                </button>
                {section === "Recently viewed" && !query.trim() && (
                  <button
                    className="text-sm mt-2"
                    aria-label={"Remove " + p.name + " from history"}
                    onClick={() => historyAction("remove", p.id)}
                  >
                    Remove from history
                  </button>
                )}
              </article>
            ))}
          </div>
          {(section !== "Trending now" || query.trim()) && (
            <button className="mt-8" onClick={() => browse("Trending now")}>
              <ArrowLeft size={16} /> Back to home
            </button>
          )}
        </section>
        <footer className="py-8 space-y-3">
          {pages
            .filter((r) => r.slug !== "announcement")
            .map((row) => (
              <details key={row.slug}>
                <summary className="cursor-pointer">{row.title}</summary>
                <p className="whitespace-pre-wrap break-words">{row.body}</p>
              </details>
            ))}
        </footer>
      </main>
      {compared.length > 0 && (
        <div
          role="region"
          aria-label="Selected products"
          className="compare-tray"
        >
          <div>
            <b>{compared.length} of 3</b>
            <p>
              {compared.length === 1
                ? "Choose another product"
                : "Ready to compare"}
            </p>
          </div>
          <button onClick={() => setCompared([])}>Clear</button>
          <button
            className="primary"
            disabled={compared.length < 2}
            onClick={() => open("Compare products")}
          >
            Compare now
          </button>
        </div>
      )}
      <dialog
        className={panel === "Compare products" ? "comparison" : ""}
        ref={dialog}
        onCancel={clearProductUrl}
        aria-label={panel}
        onClick={(e) => {
          if (e.target === dialog.current) closeDialog();
        }}
      >
        <div className="space-y-5">
          <div className="heading">
            <h2>{panel}</h2>
            <button aria-label="Close" onClick={closeDialog}>
              <X />
            </button>
          </div>
          {panel === "Compare products" && (
            <Comparison
              member={member} zones={zones}
              ids={compared}
              products={products}
              imageFor={imageFor}
              remove={(id) => {
                toggleCompare(id);
                if (compared.length <= 2) dialog.current?.close();
              }}
              add={(id) => {
                change(id, 1);
                open("Shopping bag");
              }}
              bag={bag}
              ready={ready}
            />
          )}
          {panel === "Checkout" && (
            <Checkout
              member={member} zones={zones}
              initialPin={destination}
              initialDeal={coupon}
              products={products}
              customer={email}
              bag={bag}
              finish={() => {
                if (!email) localStorage.removeItem("vistora-v1");
                setBag({});
                loadCustomer();
                open("Order confirmed");
              }}
            />
          )}
          {(panel === "Order confirmed" || panel === "My orders") && (
            <History
              refresh={async () => {
                await refreshCatalog();
              }}
              email={email}
              bag={bag}
              add={async (state) => {
                if (!email)
                  localStorage.setItem("vistora-v1", JSON.stringify(state));
                applyState(state);
                open("Shopping bag");
                await refreshCatalog();
              }}
            />
          )}
          {panel === "Seller center" && seller === email && (
            <Seller
              products={products}
              refresh={async () => {
                await refreshCatalog();
              }}
            />
          )}
          {panel === "Order updates" && (
            <Updates count={setUnread} orders={() => open("My orders")} />
          )}
          {panel === "Saved searches" && email && (
            <SearchLibrary
              key={email}
              choose={(entry) => {
                browse(categories[0]);
                setQuery(entry.query);
                setFilters(entry.filters);
                setSort(entry.sort);
              }}
            />
          )}
          {panel === "Account" && (
            <>
              <Account
                email={email}
                changed={() => {
                  setMembershipError("");
                  setReady(false);
                  return loadCustomer(true);
                }}
              />
              {email && <section className="my-3 rounded-xl border border-blue-100 bg-blue-50 p-4 space-y-2">
                <h3 className="font-semibold">Plus membership</h3>
                <p>{member ? "Active · Free standard delivery" : "Get free standard delivery on every eligible order."}</p>
                <p className="text-sm">Free during the demo. Express rates still apply.</p>
                <button disabled={updatingMembership} onClick={async()=>{
                  setUpdatingMembership(true);
                  setMembershipError("");
                  try {
                    if(await setMembership(!member)) await refreshCatalog();
                    else setMembershipError("Sign in and verify your email to manage membership.");
                  } catch {setMembershipError("Reopen your account to check membership status.");}
                  finally {setUpdatingMembership(false);}
                }}>{member?"Leave Plus":"Join Plus"}</button>
                {membershipError && <p role="alert">{membershipError}</p>}
              </section>}
              {email && email !== seller && <JoinSeller key={email} />}
              {email && email === seller && (
                <button onClick={() => open("Seller center")}>
                  Seller center <ArrowRight />
                </button>
              )}
              <button onClick={() => open("Order updates")}>
                Order updates {unread > 0 ? "(" + unread + " unread)" : ""}
                <ArrowRight />
              </button>
              {email && (
                <button onClick={() => open("Saved searches")}>
                  Saved searches <ArrowRight />
                </button>
              )}
              <button onClick={() => browse("Recently viewed")}>
                Recently viewed <ArrowRight />
              </button>
              <button onClick={() => open("My orders")}>
                My orders <ArrowRight />
              </button>
              <button onClick={() => browse("Wishlist")}>
                Wishlist ({saved.length}) <ArrowRight />
              </button>
            </>
          )}
          {panel === "Product unavailable" && (
            <p>
              This product could not be found. Close this window to browse the
              store.
            </p>
          )}
          {panel === "Product details" && (
            <>
              <img src={imageFor(active)} alt={product.name} />
              <h3>
                {product.name} · {money(product.price)}
              </h3>
              <button
                className="text-blue-700"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      location.origin +
                        location.pathname +
                        "?product=" +
                        active,
                    );
                    setCopyMessage("Link copied.");
                  } catch {
                    setCopyMessage("Copy the product link below.");
                  }
                }}
              >
                <Link2 size={17} />
                Copy product link
              </button>
              {copyMessage && (
                <div role="status">
                  {copyMessage}
                  {copyMessage.startsWith("Copy") && (
                    <input
                      className="w-full"
                      aria-label="Product link"
                      readOnly
                      onFocus={(e) => e.target.select()}
                      value={
                        location.origin +
                        location.pathname +
                        "?product=" +
                        active
                      }
                    />
                  )}
                </div>
              )}
              {options.length > 1 && (
                <label className="block my-3">
                  Choose option
                  <select
                    className="block w-full border rounded-lg p-2"
                    value={active}
                    onChange={(e) => {
                      const sku = Number(e.target.value);
                      const url = new URL(location.href);
                      url.searchParams.set("product", String(sku));
                      window.history.pushState(null, "", url);
                      setActive(sku);
                      historyAction("view", sku);
                      setCopyMessage("");
                    }}
                  >
                    {options.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.option} · {money(item.price)}{" "}
                        {item.stock ? "" : "(Sold out)"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p>{product.description}</p>
              <p>{product.stock} available</p>
              {"returnDays" in product && (
                <p>
                  {product.returnDays
                    ? String(product.returnDays) +
                      " days to request a return from delivery."
                    : "Final sale"}
                </p>
              )}
              {product.stock > 0 && (
                <DeliveryEstimate
                  member={member} zones={zones}
                  price={product.price}
                  pin={destination}
                  change={setDestination}
                />
              )}
              <div className="flex gap-4">
                <button
                  className="primary"
                  disabled={
                    !ready || !product.stock || bag[active] >= product.stock
                  }
                  onClick={() => {
                    if (!ready) return;
                    change(active, 1);
                    open("Shopping bag");
                  }}
                >
                  Add to bag <ShoppingBag size={18} />
                </button>
                {favorite(active)}
              </div>
              <Questions
                key={"questions" + active}
                sku={active}
                signedIn={!!email}
              />
              <ProductReviews key={active} sku={active} />
            </>
          )}
          {panel === "Shopping bag" &&
            (count ? (
              <>
                {products.map(
                  (p, i) =>
                    bag[i] > 0 && (
                      <div key={i} className="flex items-center gap-3">
                        <img width="70" src={imageFor(i)} alt="" />
                        <div>
                          {p.name}
                          <button
                            className="text-xs text-blue-700"
                            onClick={() => {
                              edit({ id: i, action: "later" });
                            }}
                          >
                            Save for later
                          </button>
                          {money(p.price * bag[i])}
                        </div>
                        <button
                          className="ml-auto"
                          aria-label={"Decrease " + p.name}
                          onClick={() => change(i, -1)}
                        >
                          <Minus size={16} />
                        </button>
                        {bag[i]}
                        <button
                          aria-label={"Increase " + p.name}
                          onClick={() => change(i, 1)}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    ),
                )}
                <h3>
                  Subtotal{" "}
                  {money(
                    products.reduce(
                      (sum, p, i) => sum + p.price * (bag[i] || 0),
                      0,
                    ),
                  )}
                </h3>
                <BagCoupon
                  key={JSON.stringify([bag, products.map((p) => p.price)])}
                  bag={bag}
                  choose={(deal) => open("Checkout", deal)}
                />
                <button className="primary" onClick={() => open("Checkout")}>
                  {email ? "Checkout" : "Guest checkout"}{" "}
                  <ArrowRight size={18} />
                </button>
              </>
            ) : (
              <p>Your bag is empty.</p>
            ))}
          <button onClick={closeDialog}>
            Continue shopping <ArrowRight size={16} />
          </button>
        </div>
      </dialog>
    </>
  );
}
