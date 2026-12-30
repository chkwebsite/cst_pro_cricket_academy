"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
    ArrowLeft,
    Building2,
    Check,
    CheckCircle2,
    ChevronRight,
    CreditCard,
    Heart,
    Minus,
    Package,
    Plus,
    RotateCcw,
    Share2,
    ShieldCheck,
    ShoppingCart,
    Star,
    Tag,
    Truck,
    Zap,
} from "lucide-react";
import { useCart } from "../../components/cart/CartContext";

export default function ProductDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { items: cartItems, addToCart, stockError, clearStockError } = useCart();

    const slug = params?.slug;
    const [product, setProduct] = useState(null);
    const [images, setImages] = useState([]);
    const [selectedImage, setSelectedImage] = useState(null);
    const [selectedSize, setSelectedSize] = useState(null);
    const [selectedVariant, setSelectedVariant] = useState(null);
    const [quantity, setQuantity] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [addedNotice, setAddedNotice] = useState(false);
    const [stockLimitMsg, setStockLimitMsg] = useState(null);

    useEffect(() => {
        if (!slug) return;
        let cancelled = false;

        async function fetchProductData() {
            setLoading(true);
            setError(null);
            try {
                // 1. Direct fetch by slug or ID from /api/products/[id]
                let found = null;
                const directRes = await fetch(`/api/products/${encodeURIComponent(slug)}?scope=public`, { cache: "no-store" });
                const directJson = await directRes.json();

                if (directRes.ok && directJson.success && directJson.data) {
                    found = directJson.data;
                } else {
                    // Fallback to query by slug
                    const res = await fetch(`/api/products?slug=${encodeURIComponent(slug)}&status=1&scope=public`, { cache: "no-store" });
                    const json = await res.json();
                    if (res.ok && json.success && json.data && json.data.length > 0) {
                        found = json.data.find((p) => p.slug === slug || String(p.id) === String(slug)) || json.data[0];
                    }
                }

                if (!found) throw new Error("Product not found.");

                // Ensure stocks by branch are loaded
                if (!found.stocks || found.stocks.length === 0) {
                    try {
                        const stockRes = await fetch(`/api/product-stock?product_id=${found.id}&scope=public`, { cache: "no-store" });
                        const stockJson = await stockRes.json();
                        if (stockRes.ok && stockJson.success && Array.isArray(stockJson.data)) {
                            found.stocks = stockJson.data;
                        }
                    } catch {
                        /* ignore */
                    }
                }

                if (!cancelled) {
                    setProduct(found);
                    const sizes = String(found.available_sizes || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean);
                    const variants = String(found.available_colors || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean);
                    setSelectedSize(sizes.length > 0 ? sizes[0] : null);
                    setSelectedVariant(variants.length > 0 ? variants[0] : null);

                    // Gallery images (already included from direct API or fetch via product-images)
                    if (Array.isArray(found.images) && found.images.length > 0) {
                        setImages(found.images);
                        const primary = found.images.find((i) => Number(i.is_primary) === 1) || found.images[0];
                        setSelectedImage(primary.image_path || found.primary_image);
                    } else {
                        try {
                            const imgRes = await fetch(`/api/product-images?product_id=${found.id}&scope=public`, { cache: "no-store" });
                            const imgJson = await imgRes.json();
                            if (imgRes.ok && imgJson.success && imgJson.data?.length > 0) {
                                setImages(imgJson.data);
                                const primary = imgJson.data.find((i) => Number(i.is_primary) === 1) || imgJson.data[0];
                                setSelectedImage(primary.image_path);
                            } else if (found.primary_image) {
                                setSelectedImage(found.primary_image);
                            } else if (found.category_image) {
                                setSelectedImage(found.category_image);
                            }
                        } catch {
                            if (found.primary_image) setSelectedImage(found.primary_image);
                        }
                    }
                }
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        fetchProductData();
        return () => { cancelled = true; };
    }, [slug]);

    const availableStock =
        product?.total_stock !== undefined && product?.total_stock !== null
            ? Math.max(0, Number(product.total_stock))
            : null;
    const inCartQty = product
        ? cartItems
              .filter((c) => Number(c.product_id) === Number(product.id))
              .reduce((sum, c) => sum + Math.max(0, Number(c.quantity || 0)), 0)
        : 0;
    const remainingStock =
        availableStock !== null ? Math.max(0, availableStock - inCartQty) : null;
    const maxSelectable = remainingStock !== null ? Math.max(1, remainingStock) : null;
    const safeQuantity = maxSelectable !== null ? Math.min(Math.max(1, quantity), maxSelectable) : Math.max(1, quantity);

    const handleAddToCart = () => {
        if (!product) return;
        if (availableStock !== null && remainingStock <= 0) {
            setStockLimitMsg(`Maximum available stock (${availableStock} unit(s)) is already in your cart.`);
            return;
        }
        setStockLimitMsg(null);
        clearStockError?.();
        const success = addToCart(
            {
                ...product,
                image: selectedImage || images[0]?.image_path || null,
            },
            safeQuantity,
            {
                selected_size: selectedSize,
                selected_variant: selectedVariant,
            }
        );
        if (success) {
            setQuantity(1);
            setAddedNotice(true);
            setTimeout(() => setAddedNotice(false), 2500);
        }
    };

    const handleBuyNow = () => {
        if (!product) return;
        if (availableStock !== null && remainingStock <= 0) {
            if (inCartQty > 0) {
                router.push("/checkout");
                return;
            }
            setStockLimitMsg("This product is currently out of stock.");
            return;
        }
        setStockLimitMsg(null);
        clearStockError?.();
        const success = addToCart(
            {
                ...product,
                image: selectedImage || images[0]?.image_path || null,
            },
            safeQuantity,
            {
                selected_size: selectedSize,
                selected_variant: selectedVariant,
            }
        );
        if (success) {
            router.push("/checkout");
        }
    };

    if (loading) {
        return (
            <div className="py-5 text-center" style={{ minHeight: "60vh" }}>
                <div className="spinner-border text-success my-5" role="status" />
                <p className="text-muted small">Loading product details...</p>
            </div>
        );
    }

    if (error || !product) {
        return (
            <div className="container py-5 text-center" style={{ minHeight: "60vh" }}>
                <div className="bg-white p-5 rounded-4 shadow-sm border max-w-500 mx-auto">
                    <Package size={52} className="text-muted opacity-50 mb-3" />
                    <h4 className="fw-bold text-dark font-oswald text-uppercase">Product Not Found</h4>
                    <p className="text-muted small mb-4">
                        The requested item may have been moved or is currently unavailable in the store.
                    </p>
                    <Link href="/shop" className="btn btn-dark px-4 rounded-pill">
                        <ArrowLeft size={16} className="me-1" />
                        Return to Store
                    </Link>
                </div>
            </div>
        );
    }

    const regularPrice = Number(product.price || 0);
    const salePrice = product.sale_price !== null && product.sale_price !== undefined ? Number(product.sale_price) : null;
    const effectivePrice = salePrice ?? regularPrice;
    const hasDiscount = salePrice && salePrice < regularPrice;
    const discountPercent = hasDiscount ? Math.round(((regularPrice - salePrice) / regularPrice) * 100) : 0;
    const isOutOfStock = product.total_stock !== undefined && Number(product.total_stock) <= 0;

    const availableSizes = String(product.available_sizes || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    const availableColors = String(product.available_colors || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    return (
        <div className="product-detail-page py-4 py-md-5" style={{ background: "#f8fbfb", minHeight: "85vh" }}>
            <div className="container">
                {/* Breadcrumbs */}
                <nav aria-label="breadcrumb" className="mb-4">
                    <ol className="breadcrumb small">
                        <li className="breadcrumb-item">
                            <Link href="/" className="text-muted text-decoration-none">Home</Link>
                        </li>
                        <li className="breadcrumb-item">
                            <Link href="/shop" className="text-muted text-decoration-none">Store</Link>
                        </li>
                        {product.category_name && (
                            <li className="breadcrumb-item">
                                <Link
                                    href={`/shop?category=${product.category_id}`}
                                    className="text-muted text-decoration-none"
                                >
                                    {product.category_name}
                                </Link>
                            </li>
                        )}
                        <li className="breadcrumb-item active text-dark fw-semibold" aria-current="page">
                            {product.product_name}
                        </li>
                    </ol>
                </nav>

                {/* Main Product Section */}
                <div className="bg-white rounded-4 shadow-sm border p-4 p-md-5 mb-5">
                    <div className="row g-4 g-lg-5">
                        {/* Image Gallery Column */}
                        <div className="col-lg-6">
                            <div className="position-sticky" style={{ top: "100px" }}>
                                {/* Main Image Preview */}
                                <div
                                    className="rounded-4 bg-light border p-3 d-flex align-items-center justify-content-center overflow-hidden position-relative mb-3"
                                    style={{ height: "420px" }}
                                >
                                    {hasDiscount && (
                                        <span
                                            className="position-absolute top-0 start-0 m-3 badge rounded-pill fw-bold shadow-sm"
                                            style={{ background: "#e53935", color: "#fff", zIndex: 2 }}
                                        >
                                            Save {discountPercent}%
                                        </span>
                                    )}

                                    {isOutOfStock && (
                                        <span
                                            className="position-absolute top-0 end-0 m-3 badge bg-danger rounded-pill fw-bold shadow-sm px-3 py-1.5"
                                            style={{ zIndex: 2 }}
                                        >
                                            Out of Stock
                                        </span>
                                    )}

                                    {selectedImage ? (
                                        <img
                                            src={selectedImage.trim()}
                                            alt={product.product_name}
                                            className="w-100 h-100 object-fit-contain transition-zoom"
                                        />
                                    ) : (
                                        <div className="text-center text-muted">
                                            <Package size={64} className="opacity-30 mb-2" />
                                            <div className="small opacity-50">Pro Gear Image</div>
                                        </div>
                                    )}
                                </div>

                                {/* Thumbnails */}
                                {images.length > 1 && (
                                    <div className="d-flex align-items-center gap-2 overflow-x-auto pb-2">
                                        {images.map((img) => (
                                            <button
                                                key={img.id}
                                                type="button"
                                                className={`btn p-1 rounded-3 border flex-shrink-0 ${
                                                    selectedImage === img.image_path ? "border-success border-2 shadow-sm" : "opacity-75"
                                                }`}
                                                style={{ width: "70px", height: "70px" }}
                                                onClick={() => setSelectedImage(img.image_path)}
                                            >
                                                <img
                                                    src={img.image_path.trim()}
                                                    alt="Thumbnail"
                                                    className="w-100 h-100 object-fit-cover rounded"
                                                />
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Product Info Column */}
                        <div className="col-lg-6 d-flex flex-column">
                            {/* Category & Code */}
                            <div className="d-flex align-items-center gap-2 mb-2 flex-wrap">
                                <span
                                    className="badge position-static px-3 py-1 rounded-pill small fw-semibold"
                                    style={{ background: "#e0f2f1", color: "#004d40" }}
                                >
                                    {product.category_name || "Official Pro Store"}
                                </span>
                                {product.product_code && (
                                    <span className="text-muted small">
                                        SKU: <code className="text-secondary">{product.product_code}</code>
                                    </span>
                                )}
                                {isOutOfStock ? (
                                    <span className="badge bg-danger-subtle text-danger border border-danger-subtle px-2.5 py-1 small ms-auto fw-semibold">
                                        Out of Stock
                                    </span>
                                ) : product.total_stock !== undefined ? (
                                    <span className="badge bg-success-subtle text-success border border-success-subtle px-2.5 py-1 small ms-auto fw-semibold d-inline-flex align-items-center gap-1">
                                        <CheckCircle2 size={13} />
                                        In Stock ({product.total_stock} units)
                                    </span>
                                ) : null}
                            </div>

                            {/* Title */}
                            <h2 className="fw-bold mb-3 text-dark font-oswald text-uppercase" style={{ letterSpacing: "0.5px" }}>
                                {product.product_name}
                            </h2>

                            {/* Ratings Placeholder */}
                            <div className="d-flex align-items-center gap-2 mb-3">
                                <div className="d-flex text-warning">
                                    <Star size={16} fill="currentColor" />
                                    <Star size={16} fill="currentColor" />
                                    <Star size={16} fill="currentColor" />
                                    <Star size={16} fill="currentColor" />
                                    <Star size={16} fill="currentColor" />
                                </div>
                                <span className="small text-muted fw-semibold">4.9 / 5 (Academy Verified)</span>
                            </div>

                            {/* Price Display */}
                            <div className="p-3 rounded-3 bg-light border mb-4">
                                <div className="d-flex align-items-baseline gap-3">
                                    <span className="fs-2 fw-bold text-dark font-oswald">
                                        ₹{effectivePrice.toLocaleString("en-IN")}
                                    </span>
                                    {hasDiscount && (
                                        <span className="fs-5 text-muted text-decoration-line-through">
                                            ₹{regularPrice.toLocaleString("en-IN")}
                                        </span>
                                    )}
                                    {hasDiscount && (
                                        <span className="badge bg-success-subtle text-success border border-success px-2 py-1 small">
                                            Save ₹{(regularPrice - salePrice).toLocaleString("en-IN")}
                                        </span>
                                    )}
                                </div>
                                <div className="text-muted small mt-1 d-flex align-items-center gap-1.5">
                                    <CheckCircle2 size={14} className="text-success" />
                                    <span>Inclusive of all taxes ({product.tax_percent || 0}% GST included in MRP) • Free Academy Pickup</span>
                                </div>
                            </div>

                            {/* Description */}
                            <div className="mb-4">
                                <h6 className="fw-bold text-dark mb-2">Product Overview</h6>
                                <p className="text-secondary" style={{ lineHeight: "1.6" }}>
                                    {product.description ||
                                        "Professional standard cricket equipment engineered for optimal performance, durability, and comfort during rigorous training sessions and match conditions."}
                                </p>
                            </div>

                            {/* Optional Size & Color/Variant Selectors */}
                            {(availableSizes.length > 0 || availableColors.length > 0) && (
                                <div className="card border-0 rounded-4 p-3 mb-4 bg-light border">
                                    {availableSizes.length > 0 && (
                                        <div className={availableColors.length > 0 ? "mb-3" : ""}>
                                            <div className="small fw-bold text-navy mb-1.5">Select Size</div>
                                            <div className="d-flex flex-wrap gap-2">
                                                {availableSizes.map((sz) => (
                                                    <button
                                                        key={sz}
                                                        type="button"
                                                        onClick={() => setSelectedSize(sz)}
                                                        className={`btn btn-sm rounded-pill px-3 fw-semibold ${
                                                            selectedSize === sz ? "btn-navy" : "btn-outline-secondary bg-white"
                                                        }`}
                                                    >
                                                        {sz}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    {availableColors.length > 0 && (
                                        <div>
                                            <div className="small fw-bold text-navy mb-1.5">Select Color / Variant</div>
                                            <div className="d-flex flex-wrap gap-2">
                                                {availableColors.map((col) => (
                                                    <button
                                                        key={col}
                                                        type="button"
                                                        onClick={() => setSelectedVariant(col)}
                                                        className={`btn btn-sm rounded-pill px-3 fw-semibold ${
                                                            selectedVariant === col ? "btn-navy" : "btn-outline-secondary bg-white"
                                                        }`}
                                                    >
                                                        {col}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Delivery & Collection Estimate Card */}
                            <div className="card border-0 rounded-4 p-3.5 mb-4 shadow-sm" style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                                <div className="d-flex align-items-center gap-2.5">
                                    <div
                                        className="rounded-circle bg-navy text-lime d-flex align-items-center justify-content-center flex-shrink-0"
                                        style={{ width: "36px", height: "36px" }}
                                    >
                                        <Truck size={17} />
                                    </div>
                                    <div className="flex-grow-1">
                                        <div className="fw-bold text-navy small">
                                            Estimated Delivery / Collection: 3–5 Working Days
                                        </div>
                                        <div className="extra-small text-muted">
                                            Excludes Sundays &amp; configured academy holidays • Free pickup at your academy branch
                                        </div>
                                    </div>
                                    {!isOutOfStock && product.total_stock !== undefined && (
                                        <span className="badge bg-success-subtle text-success border border-success-subtle px-2.5 py-1 rounded-pill small fw-semibold flex-shrink-0">
                                            {product.total_stock} in stock
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Quantity and Actions */}
                            <div className="mt-auto pt-4 border-top">
                                {(stockLimitMsg || stockError) && (
                                    <div className="alert alert-warning py-2 px-3 small mb-3">
                                        {stockLimitMsg || stockError}
                                    </div>
                                )}
                                {inCartQty > 0 && availableStock !== null && (
                                    <div className="small fw-semibold mb-2" style={{ color: remainingStock === 0 ? "#dc2626" : "#065f46" }}>
                                        {remainingStock === 0
                                            ? `All ${availableStock} available unit(s) are already in your cart.`
                                            : `${inCartQty} already in cart • You can add up to ${remainingStock} more.`}
                                    </div>
                                )}
                                <div className="shop-detail-actions">
                                    {/* Quantity Stepper */}
                                    <div className="shop-qty-stepper" aria-label="Product quantity">
                                        <button
                                            type="button"
                                            className="shop-qty-btn"
                                            disabled={isOutOfStock || safeQuantity <= 1}
                                            onClick={() => {
                                                setStockLimitMsg(null);
                                                setQuantity((q) => Math.max(1, (maxSelectable !== null ? Math.min(q, maxSelectable) : q) - 1));
                                            }}
                                            aria-label="Decrease"
                                        >
                                            <Minus size={15} />
                                        </button>
                                        <span className="px-2 fw-bold fs-6 text-navy text-center" style={{ minWidth: "32px" }}>
                                            {safeQuantity}
                                        </span>
                                        <button
                                            type="button"
                                            className="shop-qty-btn"
                                            disabled={
                                                isOutOfStock ||
                                                (remainingStock !== null && (remainingStock <= 0 || safeQuantity >= remainingStock))
                                            }
                                            onClick={() => {
                                                if (remainingStock !== null && safeQuantity >= remainingStock) {
                                                    setStockLimitMsg(`Only ${availableStock} unit(s) available in stock.`);
                                                    return;
                                                }
                                                setStockLimitMsg(null);
                                                setQuantity((q) =>
                                                    remainingStock !== null ? Math.min(remainingStock, q + 1) : q + 1
                                                );
                                            }}
                                            aria-label="Increase"
                                        >
                                            <Plus size={15} />
                                        </button>
                                    </div>

                                    {/* Add to Cart Button */}
                                    <button
                                        type="button"
                                        className={`btn shop-detail-action-btn transition ${
                                            isOutOfStock
                                                ? "btn-secondary opacity-50"
                                                : addedNotice
                                                ? "btn-success"
                                                : "btn-outline-navy"
                                        }`}
                                        onClick={handleAddToCart}
                                        disabled={isOutOfStock || (availableStock !== null && remainingStock <= 0)}
                                    >
                                        {isOutOfStock ? (
                                            <span>Out of Stock</span>
                                        ) : addedNotice ? (
                                            <>
                                                <Check size={18} />
                                                <span>Added to Cart!</span>
                                            </>
                                        ) : (
                                            <>
                                                <ShoppingCart size={18} />
                                                <span>Add to Cart</span>
                                            </>
                                        )}
                                    </button>

                                    {/* Buy Now Button */}
                                    {!isOutOfStock && (
                                        <button
                                            type="button"
                                            className="btn shop-detail-action-btn shop-buy-now-btn"
                                            onClick={handleBuyNow}
                                        >
                                            <Zap size={17} />
                                            <span>Buy Now</span>
                                        </button>
                                    )}
                                </div>

                                {/* Trust Highlights */}
                                <div className="pt-3 mt-4 border-top">
                                    <div className="row g-2 text-muted small">
                                        <div className="col-6 d-flex align-items-center gap-2">
                                            <ShieldCheck size={18} className="text-success flex-shrink-0" />
                                            <span>100% Genuine Gear</span>
                                        </div>
                                        <div className="col-6 d-flex align-items-center gap-2">
                                            <Building2 size={18} className="text-primary flex-shrink-0" />
                                            <span>Free Academy Branch Pickup</span>
                                        </div>
                                        <div className="col-6 d-flex align-items-center gap-2">
                                            <CheckCircle2 size={18} className="text-teal flex-shrink-0" />
                                            <span>Coaches Recommended</span>
                                        </div>
                                        <div className="col-6 d-flex align-items-center gap-2">
                                            <CreditCard size={18} className="text-info flex-shrink-0" />
                                            <span>Pay at Branch or UPI / QR</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
