"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useUser } from "@/app/next_panel/components/UserContext";
import CartLoginModal from "./CartLoginModal";

const CartContext = createContext(null);

const LEGACY_STORAGE_KEY = "cst_store_cart_v1";

function getUserStorageKey(user) {
    if (!user?.id) return null;
    const isPublic = Boolean(user.is_public || user.user_type === "Public User");
    return `cst_store_cart_v2_${isPublic ? "pub" : "usr"}_${user.id}`;
}

export function makeCartItemKey(item) {
    if (!item) return "";
    return `${item.product_id}::${item.selected_size || ""}::${item.selected_variant || ""}`;
}

export function CartProvider({ children }) {
    const { user, isLoggedIn } = useUser();
    const [items, setItems] = useState([]);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [cartId, setCartId] = useState(null);
    const [loadedOwnerKey, setLoadedOwnerKey] = useState(null);

    // Modal & stock notice state
    const [loginModalOpen, setLoginModalOpen] = useState(false);
    const [attemptedProduct, setAttemptedProduct] = useState(null);
    const [stockError, setStockError] = useState(null);

    const userStorageKey = useMemo(
        () => (isLoggedIn && user?.id ? getUserStorageKey(user) : null),
        [isLoggedIn, user]
    );

    // Remove legacy global shared cart key once so previous user's items never leak
    useEffect(() => {
        try {
            localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch {
            // ignore
        }
    }, []);

    // Synchronize strictly per-user cart when user session changes
    const refreshBackendCart = useCallback(async () => {
        if (!isLoggedIn || !user?.id || !userStorageKey) {
            setItems([]);
            setCartId(null);
            setLoadedOwnerKey(null);
            return;
        }

        try {
            const res = await fetch("/api/cart?mine=1", { cache: "no-store" });
            const json = await res.json();
            const activeCartId = json?.cart?.id || json?.data?.[0]?.id || null;
            if (!activeCartId) {
                setItems([]);
                setCartId(null);
                setLoadedOwnerKey(userStorageKey);
                return;
            }
            setCartId(activeCartId);

            const itemsRes = await fetch(
                `/api/cart-items?mine=1&cart_id=${activeCartId}`,
                { cache: "no-store" }
            );
            const itemsJson = await itemsRes.json();

            if (itemsJson.success && Array.isArray(itemsJson.data)) {
                const validBackendItems = [];

                for (const bi of itemsJson.data) {
                    const pPrice = Number(bi.price);
                    const pSalePrice = Number(bi.sale_price);
                    const validPrice =
                        !isNaN(pSalePrice) && pSalePrice > 0
                            ? pSalePrice
                            : !isNaN(pPrice) && pPrice > 0
                            ? pPrice
                            : 0;

                    if (validPrice <= 0 || isNaN(validPrice)) {
                        fetch(`/api/cart-items?id=${bi.id}`, { method: "DELETE" }).catch(() => {});
                        continue;
                    }

                    validBackendItems.push({
                        cart_item_id: bi.id,
                        product_id: bi.product_id,
                        product_name: bi.product_name,
                        slug: bi.product_slug || `product-${bi.product_id}`,
                        product_code: bi.product_code || null,
                        price: !isNaN(pPrice) && pPrice > 0 ? pPrice : validPrice,
                        sale_price: !isNaN(pSalePrice) && pSalePrice > 0 ? pSalePrice : null,
                        tax_percent: Number(bi.tax_percent || 0),
                        image: bi.image_path || null,
                        selected_size: bi.selected_size || null,
                        selected_variant: bi.selected_variant || null,
                        available_sizes: bi.available_sizes || null,
                        available_colors: bi.available_colors || null,
                        total_stock:
                            bi.total_stock !== undefined && bi.total_stock !== null
                                ? Math.max(0, Number(bi.total_stock))
                                : null,
                        quantity: Number(bi.quantity || 1),
                    });
                }

                // Authoritative DB cart replaces state for the current user
                setItems(validBackendItems);
                setLoadedOwnerKey(userStorageKey);
            }
        } catch {
            // Fallback only to THIS user's scoped cache if offline
            try {
                const raw = localStorage.getItem(userStorageKey);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) {
                        setItems(parsed);
                    }
                } else {
                    setItems([]);
                }
            } catch {
                setItems([]);
            }
            setLoadedOwnerKey(userStorageKey);
        }
    }, [isLoggedIn, user?.id, userStorageKey]);

    // When active user changes (login / logout / account switch), reset immediately then load this user's DB cart
    useEffect(() => {
        if (!isLoggedIn || !user?.id || !userStorageKey) {
            setItems([]);
            setCartId(null);
            setDrawerOpen(false);
            setLoadedOwnerKey(null);
            return;
        }

        // Load only this user's cached snapshot initially (or empty []) while DB sync runs
        try {
            const raw = localStorage.getItem(userStorageKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                setItems(
                    Array.isArray(parsed)
                        ? parsed.filter((i) => Number(i.sale_price ?? i.price ?? 0) > 0 && i.product_id)
                        : []
                );
            } else {
                setItems([]);
            }
        } catch {
            setItems([]);
        }
        setCartId(null);
        setLoadedOwnerKey(userStorageKey);

        refreshBackendCart();
    }, [isLoggedIn, user?.id, userStorageKey, refreshBackendCart]);

    // Persist strictly to THIS user's scoped key only after owner matches
    useEffect(() => {
        if (!userStorageKey || loadedOwnerKey !== userStorageKey) return;
        try {
            localStorage.setItem(userStorageKey, JSON.stringify(items));
        } catch {
            // ignore
        }
    }, [items, userStorageKey, loadedOwnerKey]);

    // Add to cart (requires login & stock check)
    const addToCart = (product, quantity = 1, variantOptions = {}) => {
        if (!product || !product.id) return false;

        if (!isLoggedIn || !user) {
            setAttemptedProduct(product);
            setLoginModalOpen(true);
            return false;
        }

        const requestedQty = Math.max(1, Number(quantity || 1));
        const rawStock = product.total_stock;
        const availableStock =
            rawStock !== undefined && rawStock !== null && rawStock !== ""
                ? Math.max(0, Number(rawStock))
                : null;
        const currentProductQtyInCart = items
            .filter((i) => Number(i.product_id) === Number(product.id))
            .reduce((sum, i) => sum + Math.max(0, Number(i.quantity || 0)), 0);

        if (availableStock !== null) {
            if (availableStock <= 0) {
                setStockError(`"${product.product_name || "This product"}" is currently out of stock.`);
                return false;
            }
            if (currentProductQtyInCart + requestedQty > availableStock) {
                const remaining = Math.max(0, availableStock - currentProductQtyInCart);
                setStockError(
                    remaining > 0
                        ? `Only ${availableStock} unit(s) in stock (${currentProductQtyInCart} already in cart). You can add up to ${remaining} more.`
                        : `Maximum available stock (${availableStock} unit(s)) is already in your cart.`
                );
                return false;
            }
        }
        setStockError(null);

        const effectivePrice = Number(product.sale_price ?? product.price ?? 0);
        const effectiveTax = Number(product.tax_percent ?? 0);
        const selectedSize = variantOptions.selected_size ?? product.selected_size ?? null;
        const selectedVariant = variantOptions.selected_variant ?? product.selected_variant ?? null;
        const targetKey = `${product.id}::${selectedSize || ""}::${selectedVariant || ""}`;

        setItems((prev) => {
            const existingIndex = prev.findIndex((i) => makeCartItemKey(i) === targetKey);
            if (existingIndex > -1) {
                const next = [...prev];
                next[existingIndex] = {
                    ...next[existingIndex],
                    total_stock: availableStock !== null ? availableStock : next[existingIndex].total_stock ?? null,
                    quantity: next[existingIndex].quantity + requestedQty,
                };
                return next;
            }
            return [
                ...prev,
                {
                    product_id: product.id,
                    product_name: product.product_name || product.name || "Product",
                    slug: product.slug || `product-${product.id}`,
                    product_code: product.product_code || null,
                    price: Number(product.price ?? effectivePrice),
                    sale_price: product.sale_price !== null && product.sale_price !== undefined ? Number(product.sale_price) : null,
                    tax_percent: effectiveTax,
                    image: product.image || product.primary_image || product.category_image || null,
                    selected_size: selectedSize,
                    selected_variant: selectedVariant,
                    available_sizes: product.available_sizes || null,
                    available_colors: product.available_colors || null,
                    total_stock: availableStock,
                    quantity: requestedQty,
                },
            ];
        });

        fetch("/api/cart-items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ...(cartId ? { cart_id: cartId } : {}),
                product_id: product.id,
                quantity: requestedQty,
                selected_size: selectedSize,
                selected_variant: selectedVariant,
            }),
        })
            .then(async (r) => ({ ok: r.ok, data: await r.json() }))
            .then(({ ok, data: res }) => {
                if (!ok || !res?.success) {
                    setStockError(res?.message || "Unable to add item due to stock limit.");
                    refreshBackendCart();
                    return;
                }
                if (res?.data?.id) {
                    setItems((prev) =>
                        prev.map((it) =>
                            makeCartItemKey(it) === targetKey
                                ? {
                                      ...it,
                                      cart_item_id: res.data.id,
                                      total_stock:
                                          res.data.total_stock !== undefined && res.data.total_stock !== null
                                              ? Math.max(0, Number(res.data.total_stock))
                                              : it.total_stock,
                                  }
                                : it
                        )
                    );
                }
            })
            .catch(() => {});

        setDrawerOpen(true);
        return true;
    };

    const matchesTarget = (item, targetKeyOrProductId) => {
        if (typeof targetKeyOrProductId === "string" && targetKeyOrProductId.includes("::")) {
            return makeCartItemKey(item) === targetKeyOrProductId;
        }
        return Number(item.product_id) === Number(targetKeyOrProductId);
    };

    const updateQuantity = (targetKeyOrProductId, quantity) => {
        if (quantity <= 0) {
            removeFromCart(targetKeyOrProductId);
            return;
        }

        let matchedItem = null;
        setItems((prev) =>
            prev.map((item) => {
                if (matchesTarget(item, targetKeyOrProductId)) {
                    matchedItem = item;
                    return { ...item, quantity };
                }
                return item;
            })
        );

        if (isLoggedIn && user?.id && matchedItem) {
            fetch("/api/cart-items", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...(matchedItem.cart_item_id ? { id: matchedItem.cart_item_id } : { product_id: matchedItem.product_id, cart_id: cartId }),
                    quantity,
                }),
            }).catch(() => {});
        }
    };

    const saveQuantities = async (updatesByKey = {}) => {
        const entries = Object.entries(updatesByKey || {});
        if (entries.length === 0) return true;

        const targetItems = [...items];

        // Client-side aggregate stock guard before committing
        const prospectiveTotals = new Map();
        const stockLimits = new Map();
        for (const item of targetItems) {
            const k = makeCartItemKey(item);
            const nextQty = Object.prototype.hasOwnProperty.call(updatesByKey, k)
                ? Math.max(0, Number(updatesByKey[k] || 0))
                : Math.max(0, Number(item.quantity || 0));
            const pid = Number(item.product_id);
            prospectiveTotals.set(pid, (prospectiveTotals.get(pid) || 0) + nextQty);
            if (item.total_stock !== undefined && item.total_stock !== null) {
                stockLimits.set(pid, Math.max(0, Number(item.total_stock)));
            }
        }
        for (const [pid, totQty] of prospectiveTotals.entries()) {
            if (stockLimits.has(pid) && totQty > stockLimits.get(pid)) {
                setStockError(`Only ${stockLimits.get(pid)} unit(s) available in stock.`);
                return false;
            }
        }
        setStockError(null);

        const requests = [];

        setItems((prev) =>
            prev.flatMap((item) => {
                const k = makeCartItemKey(item);
                if (!Object.prototype.hasOwnProperty.call(updatesByKey, k)) {
                    return [item];
                }
                const nextQty = Math.max(0, Number(updatesByKey[k] || 0));
                if (nextQty <= 0) return [];
                return [{ ...item, quantity: nextQty }];
            })
        );

        let allOk = true;
        let firstError = null;
        if (isLoggedIn && user?.id) {
            for (const [key, rawQty] of entries) {
                const matchedItem = targetItems.find((it) => makeCartItemKey(it) === key);
                if (!matchedItem) continue;
                const nextQty = Math.max(0, Number(rawQty || 0));
                if (nextQty <= 0) {
                    if (matchedItem.cart_item_id) {
                        requests.push(
                            fetch(`/api/cart-items?id=${matchedItem.cart_item_id}`, {
                                method: "DELETE",
                            })
                                .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
                                .catch(() => ({ ok: false, data: {} }))
                        );
                    } else {
                        const ownerParam = user.is_public
                            ? `public_user_id=${user.id}`
                            : `customer_user_id=${user.id}`;
                        requests.push(
                            fetch(`/api/cart-items?${ownerParam}&product_id=${matchedItem.product_id}`, {
                                method: "DELETE",
                            })
                                .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
                                .catch(() => ({ ok: false, data: {} }))
                        );
                    }
                } else {
                    requests.push(
                        fetch("/api/cart-items", {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                ...(matchedItem.cart_item_id
                                    ? { id: matchedItem.cart_item_id }
                                    : { product_id: matchedItem.product_id, cart_id: cartId }),
                                quantity: nextQty,
                            }),
                        })
                            .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
                            .catch(() => ({ ok: false, data: {} }))
                    );
                }
            }
            if (requests.length > 0) {
                const results = await Promise.all(requests);
                for (const res of results) {
                    if (!res?.ok || res?.data?.success === false) {
                        allOk = false;
                        if (!firstError && res?.data?.message) firstError = res.data.message;
                    }
                }
                if (!allOk) {
                    setStockError(firstError || "Requested quantity exceeds available stock.");
                    await refreshBackendCart();
                }
            }
        }
        return allOk;
    };

    const updateVariant = (targetKeyOrProductId, { selected_size, selected_variant }) => {
        let matchedItem = null;
        setItems((prev) =>
            prev.map((item) => {
                if (matchesTarget(item, targetKeyOrProductId)) {
                    matchedItem = {
                        ...item,
                        selected_size: selected_size !== undefined ? selected_size : item.selected_size,
                        selected_variant: selected_variant !== undefined ? selected_variant : item.selected_variant,
                    };
                    return matchedItem;
                }
                return item;
            })
        );

        if (isLoggedIn && user?.id && matchedItem) {
            fetch("/api/cart-items", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...(matchedItem.cart_item_id ? { id: matchedItem.cart_item_id } : { product_id: matchedItem.product_id, cart_id: cartId }),
                    selected_size: matchedItem.selected_size || null,
                    selected_variant: matchedItem.selected_variant || null,
                }),
            }).catch(() => {});
        }
    };

    const removeFromCart = (targetKeyOrProductId) => {
        let removedItem = null;
        setItems((prev) =>
            prev.filter((item) => {
                if (matchesTarget(item, targetKeyOrProductId)) {
                    removedItem = item;
                    return false;
                }
                return true;
            })
        );

        if (isLoggedIn && user?.id) {
            if (removedItem?.cart_item_id) {
                fetch(`/api/cart-items?id=${removedItem.cart_item_id}`, {
                    method: "DELETE",
                }).catch(() => {});
            } else {
                const pid = removedItem?.product_id || Number(String(targetKeyOrProductId).split("::")[0]);
                const ownerParam = user.is_public
                    ? `public_user_id=${user.id}`
                    : `customer_user_id=${user.id}`;
                fetch(`/api/cart-items?${ownerParam}&product_id=${pid}`, {
                    method: "DELETE",
                }).catch(() => {});
            }
        }
    };

    const clearCart = () => {
        setItems([]);
        try {
            if (userStorageKey) localStorage.removeItem(userStorageKey);
            localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch {
            // ignore
        }

        if (isLoggedIn && user?.id) {
            const ownerParam = user.is_public
                ? `public_user_id=${user.id}`
                : `customer_user_id=${user.id}`;
            fetch(`/api/cart-items?${ownerParam}&clear_all=true`, {
                method: "DELETE",
            }).catch(() => {});
        }
    };

    const itemCount = useMemo(
        () => items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
        [items]
    );

    const itemsTotal = useMemo(
        () =>
            items.reduce((sum, item) => {
                const raw = Number(item.sale_price ?? item.price ?? 0);
                const unit = !isNaN(raw) ? Math.max(0, raw) : 0;
                return sum + unit * (Number(item.quantity) || 1);
            }, 0),
        [items]
    );

    const subtotal = useMemo(
        () =>
            items.reduce((sum, item) => {
                const raw = Number(item.sale_price ?? item.price ?? 0);
                const unit = !isNaN(raw) ? Math.max(0, raw) : 0;
                const qty = Number(item.quantity) || 1;
                const lineTotal = unit * qty;
                const taxRate = Number(item.tax_percent ?? 0);
                const base = taxRate > 0 ? lineTotal / (1 + taxRate / 100) : lineTotal;
                return sum + base;
            }, 0),
        [items]
    );

    const taxTotal = useMemo(
        () =>
            items.reduce((sum, item) => {
                const raw = Number(item.sale_price ?? item.price ?? 0);
                const unit = !isNaN(raw) ? Math.max(0, raw) : 0;
                const qty = Number(item.quantity) || 1;
                const lineTotal = unit * qty;
                const taxRate = Number(item.tax_percent ?? 0);
                const base = taxRate > 0 ? lineTotal / (1 + taxRate / 100) : lineTotal;
                return sum + (lineTotal - base);
            }, 0),
        [items]
    );

    const grandTotal = useMemo(() => itemsTotal, [itemsTotal]);

    return (
        <CartContext.Provider
            value={{
                items,
                itemCount,
                itemsTotal,
                subtotal,
                taxTotal,
                grandTotal,
                drawerOpen,
                setDrawerOpen,
                addToCart,
                updateQuantity,
                saveQuantities,
                updateVariant,
                removeFromCart,
                clearCart,
                refreshBackendCart,
                stockError,
                clearStockError: () => setStockError(null),
                loginModalOpen,
                setLoginModalOpen,
                openLoginModal: (prod) => {
                    if (prod) setAttemptedProduct(prod);
                    setLoginModalOpen(true);
                },
            }}
        >
            {children}
            <CartLoginModal
                isOpen={loginModalOpen}
                onClose={() => setLoginModalOpen(false)}
                product={attemptedProduct}
            />
        </CartContext.Provider>
    );
}

export function useCart() {
    const context = useContext(CartContext);
    if (!context) {
        return {
            items: [],
            itemCount: 0,
            subtotal: 0,
            taxTotal: 0,
            grandTotal: 0,
            drawerOpen: false,
            setDrawerOpen: () => {},
            addToCart: () => {},
            updateQuantity: () => {},
            saveQuantities: async () => true,
            updateVariant: () => {},
            removeFromCart: () => {},
            clearCart: () => {},
            refreshBackendCart: () => {},
            stockError: null,
            clearStockError: () => {},
        };
    }
    return context;
}
