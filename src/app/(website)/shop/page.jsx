"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    Bolt,
    Check,
    MapPin,
    Package,
    Search,
    ShoppingBag,
    ShoppingCart,
    SlidersHorizontal,
    Sparkles,
    Tag,
    X,
} from "lucide-react";
import { useCart } from "../components/cart/CartContext";
import styles from "./Shop.module.css";

export default function ShopPage() {
    const router = useRouter();
    const { items: cartItems, addToCart, stockError, clearStockError } = useCart();
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Filters
    const [search, setSearch] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("all");
    const [sortBy, setSortBy] = useState("featured");
    const [addedId, setAddedId] = useState(null);

    // Load categories and products using explicit public storefront scope
    useEffect(() => {
        let cancelled = false;

        async function loadStore() {
            setLoading(true);
            setError(null);
            try {
                const urlCat =
                    typeof window !== "undefined"
                        ? new URLSearchParams(window.location.search).get("category")
                        : null;
                const [pRes, cRes] = await Promise.all([
                    fetch("/api/products?status=1&scope=public", { cache: "no-store" }),
                    fetch("/api/product-categories?status=1&scope=public", { cache: "no-store" }),
                ]);
                const pJson = await pRes.json();
                const cJson = await cRes.json();

                if (!cancelled) {
                    if (urlCat) setSelectedCategory(String(urlCat));
                    if (pRes.ok && pJson.success) setProducts(pJson.data || []);
                    if (cRes.ok && cJson.success) setCategories(cJson.data || []);
                }
            } catch {
                if (!cancelled) setError("Failed to load store products. Please try again.");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadStore();
        return () => {
            cancelled = true;
        };
    }, []);

    const categoryCounts = useMemo(() => {
        const counts = {};
        products.forEach((p) => {
            const catId = String(p.category_id);
            counts[catId] = (counts[catId] || 0) + 1;
        });
        return counts;
    }, [products]);

    const selectedCategoryName = useMemo(() => {
        if (selectedCategory === "all") return "All Products";
        const found = categories.find((c) => String(c.id) === String(selectedCategory));
        return found ? found.category_name : "Selected Category";
    }, [selectedCategory, categories]);

    const filteredProducts = useMemo(() => {
        let result = [...products];

        if (selectedCategory !== "all") {
            result = result.filter((p) => String(p.category_id) === String(selectedCategory));
        }

        if (search.trim()) {
            const query = search.trim().toLowerCase();
            result = result.filter(
                (p) =>
                    p.product_name?.toLowerCase().includes(query) ||
                    p.product_code?.toLowerCase().includes(query) ||
                    p.category_name?.toLowerCase().includes(query)
            );
        }

        if (sortBy === "price-low") {
            result.sort((a, b) => Number(a.sale_price ?? a.price) - Number(b.sale_price ?? b.price));
        } else if (sortBy === "price-high") {
            result.sort((a, b) => Number(b.sale_price ?? b.price) - Number(a.sale_price ?? a.price));
        } else if (sortBy === "name-asc") {
            result.sort((a, b) => (a.product_name || "").localeCompare(b.product_name || ""));
        }

        return result;
    }, [products, selectedCategory, search, sortBy]);

    const relatedOtherProducts = useMemo(() => {
        if (selectedCategory === "all") return [];
        return products
            .filter((p) => String(p.category_id) !== String(selectedCategory))
            .slice(0, 3);
    }, [products, selectedCategory]);

    const handleQuickAdd = (p, e) => {
        e.preventDefault();
        e.stopPropagation();
        clearStockError?.();
        const success = addToCart(p, 1);
        if (success) {
            setAddedId(p.id);
            setTimeout(() => setAddedId(null), 1800);
        }
    };

    const handleQuickBuy = (p, e) => {
        e.preventDefault();
        e.stopPropagation();
        clearStockError?.();
        const avail = p.total_stock !== undefined && p.total_stock !== null ? Math.max(0, Number(p.total_stock)) : null;
        const inCart = cartItems
            .filter((c) => Number(c.product_id) === Number(p.id))
            .reduce((s, c) => s + Math.max(0, Number(c.quantity || 0)), 0);
        if (avail !== null && avail > 0 && inCart >= avail) {
            router.push("/checkout");
            return;
        }
        const success = addToCart(p, 1);
        if (success) {
            router.push("/checkout");
        }
    };

    const renderProductCard = (p) => {
        const regularPrice = Number(p.price || 0);
        const salePrice =
            p.sale_price !== null && p.sale_price !== undefined ? Number(p.sale_price) : null;
        const effectivePrice = salePrice ?? regularPrice;
        const hasDiscount = salePrice !== null && salePrice < regularPrice && regularPrice > 0;
        const discountPercent = hasDiscount
            ? Math.round(((regularPrice - salePrice) / regularPrice) * 100)
            : 0;

        const isAdded = addedId === p.id;
        const isOutOfStock = p.total_stock !== undefined && Number(p.total_stock) <= 0;
        const imgSrc = (p.primary_image || p.category_image || "").trim();

        return (
            <article key={p.id} className={styles.productCard}>
                <Link href={`/shop/${p.slug || p.id}`} className={styles.imageStage}>
                    {isOutOfStock ? (
                        <span className={styles.outOfStockPill}>Out of Stock</span>
                    ) : hasDiscount ? (
                        <span className={styles.discountPill}>-{discountPercent}%</span>
                    ) : null}

                    {!isOutOfStock && p.total_stock !== undefined && (
                        <span className={styles.stockStatusPill}>In Stock</span>
                    )}

                    {imgSrc ? (
                        <img src={imgSrc} alt={p.product_name} loading="lazy" decoding="async" className={styles.productImg} />
                    ) : (
                        <div className={styles.imagePlaceholder}>
                            <Package size={42} />
                            <span style={{ fontSize: "0.78rem" }}>Pro Equipment</span>
                        </div>
                    )}
                </Link>

                <div className={styles.cardBody}>
                    <span className={styles.categoryChip} title={p.category_name || "Store Item"}>
                        {p.category_name || "Store Item"}
                    </span>

                    <h3 className={styles.productTitle}>
                        <Link href={`/shop/${p.slug || p.id}`} className={styles.productTitleLink}>
                            {p.product_name}
                        </Link>
                    </h3>

                    {p.available_branches && (
                        <div className={styles.branchRow} title={`Available at: ${p.available_branches}`}>
                            <MapPin size={12} style={{ color: "#d7263d", flexShrink: 0 }} />
                            <span className={styles.branchText}>{p.available_branches}</span>
                        </div>
                    )}

                    <div className={styles.priceFooter}>
                        <div className={styles.priceLine}>
                            <span className={styles.priceMain}>
                                ₹{effectivePrice.toLocaleString("en-IN")}
                            </span>
                            {hasDiscount && (
                                <>
                                    <span className={styles.priceStrike}>
                                        ₹{regularPrice.toLocaleString("en-IN")}
                                    </span>
                                    <span className={styles.priceSave}>{discountPercent}% off</span>
                                </>
                            )}
                        </div>
                        <div className={styles.taxNote}>Incl. of all taxes • Free Branch Pickup</div>

                        <div className={styles.actionRow}>
                            {isOutOfStock ? (
                                <span className={styles.soldOutBtn}>Sold Out</span>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        className={`${styles.btnCart} ${isAdded ? styles.btnCartAdded : ""}`}
                                        onClick={(e) => handleQuickAdd(p, e)}
                                        title="Add to Cart"
                                    >
                                        {isAdded ? (
                                            <>
                                                <Check size={14} />
                                                <span>Added</span>
                                            </>
                                        ) : (
                                            <>
                                                <ShoppingCart size={14} />
                                                <span>Add to Cart</span>
                                            </>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        className={styles.btnBuy}
                                        onClick={(e) => handleQuickBuy(p, e)}
                                        title="Instant Checkout"
                                    >
                                        <Bolt size={14} style={{ color: "#5ee6d0" }} />
                                        <span>Buy Now</span>
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </article>
        );
    };

    return (
        <div className={styles.storePage}>
            <div className={styles.storeContainer}>
                {/* Store Hero Banner */}
                <section className={styles.heroBanner}>
                    <div className={styles.heroGrid}>
                        <div className={styles.heroMain}>
                            <div className={styles.heroEyebrow}>
                                <ShoppingBag size={14} />
                                <span>CST Pro Store</span>
                            </div>
                            <h1 className={styles.heroTitle}>
                                Official Cricket Gear &amp; <em style={{ fontStyle: "normal", color: "#FF4D5E" }}>Equipment</em>
                            </h1>
                            <p className={styles.heroSubtitle}>
                                Professional bats, balls, protective gear, training kits and official
                                academy merchandise selected by CST coaches.
                            </p>
                        </div>

                        <div className={styles.heroTrustCard}>
                            <div className={styles.heroTrustIcon}>
                                <ShoppingBag size={22} />
                            </div>
                            <div>
                                <div className={styles.heroTrustTitle}>100% Genuine Gear</div>
                                <div className={styles.heroTrustSub}>Free Academy Branch Pickup</div>
                            </div>
                        </div>
                    </div>
                </section>

                {stockError && (
                    <div className="alert alert-warning rounded-4 d-flex align-items-center justify-content-between gap-2 mb-3">
                        <span>{stockError}</span>
                        <button
                            type="button"
                            className="btn-close btn-sm"
                            aria-label="Close"
                            onClick={() => clearStockError?.()}
                        />
                    </div>
                )}

                {/* Mobile Horizontal Category Strip */}
                <div className={styles.mobileCategoryBar}>
                    <button
                        type="button"
                        className={`${styles.mobileCategoryChip} ${
                            selectedCategory === "all" ? styles.mobileCategoryChipActive : ""
                        }`}
                        onClick={() => setSelectedCategory("all")}
                    >
                        All Products ({products.length})
                    </button>
                    {categories.map((c) => {
                        const isSelected = String(selectedCategory) === String(c.id);
                        const count = categoryCounts[String(c.id)] || 0;
                        return (
                            <button
                                key={c.id}
                                type="button"
                                className={`${styles.mobileCategoryChip} ${
                                    isSelected ? styles.mobileCategoryChipActive : ""
                                }`}
                                onClick={() => setSelectedCategory(String(c.id))}
                            >
                                {c.category_name} ({count})
                            </button>
                        );
                    })}
                </div>

                {/* Desktop 2-Column Layout */}
                <div className={styles.storeLayout}>
                    {/* Sidebar */}
                    <aside className={styles.sidebarCard}>
                        <div className={styles.sidebarHeader}>
                            <span className={styles.sidebarTitle}>
                                <SlidersHorizontal size={16} style={{ color: "#0a4a55" }} />
                                Categories
                            </span>
                            <span className={styles.sidebarCountBadge}>
                                {categories.length + 1}
                            </span>
                        </div>

                        <div className={styles.categoryList}>
                            <button
                                type="button"
                                className={`${styles.categoryBtn} ${
                                    selectedCategory === "all" ? styles.categoryBtnActive : ""
                                }`}
                                onClick={() => setSelectedCategory("all")}
                            >
                                <span className={styles.categoryBtnLabel}>
                                    <Package size={15} style={{ flexShrink: 0 }} />
                                    <span className={styles.categoryBtnText}>All Products</span>
                                </span>
                                <span className={styles.categoryCount}>{products.length}</span>
                            </button>

                            {categories.map((c) => {
                                const isSelected = String(selectedCategory) === String(c.id);
                                const count = categoryCounts[String(c.id)] || 0;
                                return (
                                    <button
                                        key={c.id}
                                        type="button"
                                        className={`${styles.categoryBtn} ${
                                            isSelected ? styles.categoryBtnActive : ""
                                        }`}
                                        onClick={() => setSelectedCategory(String(c.id))}
                                        title={c.category_name}
                                    >
                                        <span className={styles.categoryBtnLabel}>
                                            <Tag size={14} style={{ flexShrink: 0 }} />
                                            <span className={styles.categoryBtnText}>
                                                {c.category_name}
                                            </span>
                                        </span>
                                        <span className={styles.categoryCount}>{count}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {(selectedCategory !== "all" || search) && (
                            <button
                                type="button"
                                className={styles.resetFiltersBtn}
                                onClick={() => {
                                    setSelectedCategory("all");
                                    setSearch("");
                                }}
                            >
                                <X size={14} /> Clear All Filters
                            </button>
                        )}
                    </aside>

                    {/* Main Catalog Area */}
                    <div>
                        <div className={styles.toolbarCard}>
                            <div className={styles.searchRow}>
                                <div className={styles.searchWrap}>
                                    <Search size={17} className={styles.searchIcon} />
                                    <input
                                        type="text"
                                        className={styles.searchInput}
                                        placeholder="Search bats, balls, gloves, pads, kits..."
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                    />
                                    {search && (
                                        <button
                                            type="button"
                                            className={styles.searchClearBtn}
                                            onClick={() => setSearch("")}
                                            title="Clear search"
                                        >
                                            <X size={15} />
                                        </button>
                                    )}
                                </div>

                                <div className={styles.sortWrap}>
                                    <label htmlFor="shop-sort" className={styles.sortLabel}>
                                        Sort by:
                                    </label>
                                    <select
                                        id="shop-sort"
                                        className={styles.sortSelect}
                                        value={sortBy}
                                        onChange={(e) => setSortBy(e.target.value)}
                                    >
                                        <option value="featured">Featured Items</option>
                                        <option value="price-low">Price: Low to High</option>
                                        <option value="price-high">Price: High to Low</option>
                                        <option value="name-asc">Name: A to Z</option>
                                    </select>
                                </div>
                            </div>

                            <div className={styles.toolbarMetaRow}>
                                <div className={styles.activeCategoryHeading}>
                                    <h2 className={styles.activeCategoryTitle}>
                                        {selectedCategoryName}
                                    </h2>
                                    <span className={styles.productCountPill}>
                                        {filteredProducts.length}{" "}
                                        {filteredProducts.length === 1 ? "Product" : "Products"}
                                    </span>
                                </div>
                                <span style={{ fontSize: "0.8rem", color: "#60777e" }}>
                                    {selectedCategory === "all"
                                        ? "Showing all available cricket gear & equipment"
                                        : `Filtered by ${selectedCategoryName}`}
                                </span>
                            </div>
                        </div>

                        {loading ? (
                            <div className={styles.productGrid}>
                                {[1, 2, 3].map((n) => (
                                    <div key={n} className={styles.skeletonCard} />
                                ))}
                            </div>
                        ) : error ? (
                            <div className={styles.stateBox}>
                                <p style={{ color: "#d7263d", fontWeight: 700, margin: 0 }}>{error}</p>
                            </div>
                        ) : filteredProducts.length === 0 ? (
                            <div className={styles.stateBox}>
                                <Package size={52} style={{ color: "#8ba0a6", marginBottom: 12 }} />
                                <h3
                                    style={{
                                        fontFamily: "var(--font-oswald), sans-serif",
                                        textTransform: "uppercase",
                                        color: "#062f38",
                                        marginBottom: 6,
                                    }}
                                >
                                    No Products Found
                                </h3>
                                <p style={{ color: "#647b82", fontSize: "0.88rem", marginBottom: 16 }}>
                                    {search || selectedCategory !== "all"
                                        ? "No products matched your search or category filter."
                                        : "The store catalogue is currently being updated. Please check back soon."}
                                </p>
                                {(search || selectedCategory !== "all") && (
                                    <button
                                        type="button"
                                        className={styles.resetFiltersBtn}
                                        style={{ width: "auto", padding: "9px 22px" }}
                                        onClick={() => {
                                            setSearch("");
                                            setSelectedCategory("all");
                                        }}
                                    >
                                        Reset Filters &amp; View All
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                                <div className={styles.productGrid}>
                                    {filteredProducts.map((p) => renderProductCard(p))}
                                </div>

                                {selectedCategory !== "all" && relatedOtherProducts.length > 0 && (
                                    <section className={styles.relatedSection}>
                                        <div className={styles.relatedHeader}>
                                            <div>
                                                <h3
                                                    style={{
                                                        fontFamily: "var(--font-oswald), sans-serif",
                                                        textTransform: "uppercase",
                                                        color: "#062f38",
                                                        margin: 0,
                                                        display: "flex",
                                                        alignItems: "center",
                                                        gap: 8,
                                                        fontSize: "1.18rem",
                                                    }}
                                                >
                                                    <Sparkles size={17} style={{ color: "#f59e0b" }} />
                                                    Other Related Equipment
                                                </h3>
                                                <p
                                                    style={{
                                                        color: "#60777e",
                                                        fontSize: "0.84rem",
                                                        margin: "4px 0 0",
                                                    }}
                                                >
                                                    Popular equipment from other categories
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                className={styles.resetFiltersBtn}
                                                style={{ width: "auto", marginTop: 0 }}
                                                onClick={() => setSelectedCategory("all")}
                                            >
                                                View All ({products.length})
                                            </button>
                                        </div>
                                        <div className={styles.productGrid}>
                                            {relatedOtherProducts.map((p) => renderProductCard(p))}
                                        </div>
                                    </section>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
