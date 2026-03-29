/**
 * fit.eleven — storefront logic
 * Cart (localStorage), coupons, GST (India), SPA-style navigation
 */

(function () {
  "use strict";

  const STORAGE_KEY = "fit11_cart";
  const COUPON_KEY = "fit11_coupon";
  const GST_RATE = 0.12;

  /** @type {{ code: string, type: 'percent' | 'flat', value: number } | null} */
  let appliedCoupon = null;

  /**
   * Product catalog — swap for API later
   */
  const PRODUCTS = [
    {
      id: "fe-j1",
      name: "Velocity Pro Jersey",
      category: "Jerseys",
      price: 3499,
      images: [
        "https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=800&q=80",
        "https://images.unsplash.com/photo-1517466787929-bc90951d0974?w=800&q=80",
      ],
      description:
        "Breathable performance mesh, moisture-wicking finish, and a tailored athletic cut. Built for the pitch and the street.",
      sizes: ["S", "M", "L", "XL"],
    },
    {
      id: "fe-j2",
      name: "Midnight Street Kit",
      category: "Jerseys",
      price: 2999,
      images: [
        "https://images.unsplash.com/photo-1521412644186-c9fa492b5c68?w=800&q=80",
        "https://images.unsplash.com/photo-1556906781-9a412961c28c?w=800&q=80",
      ],
      description:
        "Minimal branding, oversized drop shoulders, and premium stitch detail. Your everyday statement piece.",
      sizes: ["S", "M", "L", "XL"],
    },
    {
      id: "fe-s1",
      name: "Apex Runner",
      category: "Shoes",
      price: 8999,
      images: [
        "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80",
        "https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?w=800&q=80",
      ],
      description:
        "Responsive cushioning, breathable upper, and a silhouette that works from gym floors to city blocks.",
      sizes: ["UK 7", "UK 8", "UK 9", "UK 10", "UK 11"],
    },
    {
      id: "fe-s2",
      name: "Urban Court Low",
      category: "Shoes",
      price: 6499,
      images: [
        "https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=800&q=80",
        "https://images.unsplash.com/photo-1460353581641-37baddab0fa2?w=800&q=80",
      ],
      description:
        "Clean leather panels, gum sole, and all-day comfort. Dress it up or down — it owns the room either way.",
      sizes: ["UK 7", "UK 8", "UK 9", "UK 10", "UK 11"],
    },
    {
      id: "fe-l1",
      name: "Noir Archive Leather",
      category: "Jackets",
      price: 14999,
      images: [
        "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&q=80",
        "https://images.unsplash.com/photo-1520975954732-35dd22fcc7fe?w=800&q=80",
      ],
      description:
        "Full-grain leather, satin lining, and precision hardware. A jacket that ages with you — never against you.",
      sizes: ["S", "M", "L", "XL"],
    },
    {
      id: "fe-l2",
      name: "Gold Line Biker",
      category: "Jackets",
      price: 17999,
      images: [
        "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=800&q=80",
        "https://images.unsplash.com/photo-1544022613-e87ca75a784a?w=800&q=80",
      ],
      description:
        "Asymmetric zip, quilted panels, and a slim modern fit. Statement hardware with restraint.",
      sizes: ["S", "M", "L", "XL"],
    },
  ];

  // --- Cart persistence ---

  function loadCart() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveCart(cart) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  }

  function loadCouponState() {
    try {
      const raw = localStorage.getItem(COUPON_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.code === "string") return parsed;
    } catch {
      /* ignore */
    }
    return null;
  }

  function saveCouponState() {
    if (appliedCoupon) {
      localStorage.setItem(COUPON_KEY, JSON.stringify(appliedCoupon));
    } else {
      localStorage.removeItem(COUPON_KEY);
    }
  }

  /** @returns {Array<{ lineId: string, productId: string, name: string, price: number, image: string, size: string, qty: number }>} */
  function getCart() {
    return loadCart();
  }

  function cartLineId(productId, size) {
    return `${productId}::${size}`;
  }

  function addToCart(productId, size, qty) {
    const p = PRODUCTS.find((x) => x.id === productId);
    if (!p || !size) return;
    const cart = loadCart();
    const lid = cartLineId(productId, size);
    const existing = cart.find((l) => l.lineId === lid);
    const n = Math.max(1, qty | 0);
    if (existing) {
      existing.qty += n;
    } else {
      cart.push({
        lineId: lid,
        productId,
        name: p.name,
        price: p.price,
        image: p.images[0],
        size,
        qty: n,
      });
    }
    saveCart(cart);
    updateHeaderCount();
  }

  function setLineQty(lineId, qty) {
    let cart = loadCart();
    const q = Math.max(1, parseInt(qty, 10) || 1);
    const line = cart.find((l) => l.lineId === lineId);
    if (line) line.qty = q;
    saveCart(cart);
    updateHeaderCount();
    renderCartPage();
  }

  function removeLine(lineId) {
    const cart = loadCart().filter((l) => l.lineId !== lineId);
    saveCart(cart);
    updateHeaderCount();
    renderCartPage();
  }

  function clearCart() {
    saveCart([]);
    appliedCoupon = null;
    saveCouponState();
    updateHeaderCount();
    renderCartPage();
  }

  // --- Money & billing ---

  function formatRupee(n) {
    const v = Math.round(n);
    return "₹" + v.toLocaleString("en-IN");
  }

  function computeSubtotal(cart) {
    return cart.reduce((sum, l) => sum + l.price * l.qty, 0);
  }

  /**
   * Returns discount amount in rupees (not negative)
   */
  function computeDiscount(subtotal, coupon) {
    if (!coupon || subtotal <= 0) return 0;
    if (coupon.type === "percent") {
      return Math.min(subtotal, Math.round((subtotal * coupon.value) / 100));
    }
    if (coupon.type === "flat") {
      return Math.min(subtotal, coupon.value);
    }
    return 0;
  }

  function computeBill(cart, coupon) {
    const subtotal = computeSubtotal(cart);
    const discount = computeDiscount(subtotal, coupon);
    const taxable = Math.max(0, subtotal - discount);
    const gst = Math.round(taxable * GST_RATE);
    const finalTotal = taxable + gst;
    return { subtotal, discount, taxable, gst, finalTotal };
  }

  // --- Coupon validation ---

  const COUPON_DEFS = {
    SAVE10: { code: "SAVE10", type: "percent", value: 10 },
    FLAT200: { code: "FLAT200", type: "flat", value: 200 },
  };

  function tryApplyCoupon(raw) {
    const key = String(raw || "")
      .trim()
      .toUpperCase();
    if (!key) {
      return { ok: false, message: "Enter a coupon code." };
    }
    const def = COUPON_DEFS[key];
    if (!def) {
      return { ok: false, message: "Invalid coupon code." };
    }
    appliedCoupon = { code: def.code, type: def.type, value: def.value };
    saveCouponState();
    return { ok: true, message: `${def.code} applied.` };
  }

  function removeCoupon() {
    appliedCoupon = null;
    saveCouponState();
  }

  // --- DOM: navigation ---

  const pages = {
    home: document.getElementById("page-home"),
    shop: document.getElementById("page-shop"),
    detail: document.getElementById("page-detail"),
    cart: document.getElementById("page-cart"),
    tracking: document.getElementById("page-tracking"),
  };

  function showPage(name) {
    Object.keys(pages).forEach((key) => {
      const el = pages[key];
      if (!el) return;
      const active = key === name;
      el.hidden = !active;
      el.classList.toggle("hidden", !active);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function navigateTo(view, opts) {
    opts = opts || {};
    if (view === "home") {
      showPage("home");
      return;
    }
    if (view === "shop") {
      showPage("shop");
      if (opts.category) {
        setShopFilter(opts.category);
      }
      renderProductGrid();
      return;
    }
    if (view === "detail" && opts.productId) {
      showPage("detail");
      renderProductDetail(opts.productId);
      return;
    }
    if (view === "cart") {
      showPage("cart");
      renderCartPage();
      return;
    }
    if (view === "tracking") {
      showPage("tracking");
    }
  }

  let shopFilter = "all";

  function setShopFilter(cat) {
    shopFilter = cat === "all" || !cat ? "all" : cat;
    document.querySelectorAll(".filter-bar .chip").forEach((btn) => {
      const c = btn.getAttribute("data-cat");
      btn.classList.toggle("chip--active", c === shopFilter);
    });
  }

  // --- Render: home trending ---

  function renderTrending() {
    const el = document.getElementById("trending-products");
    if (!el) return;
    const trending = PRODUCTS.slice(0, 4);
    el.innerHTML = trending
      .map(
        (p) => `
      <article class="product-card" data-product-id="${p.id}">
        <div class="product-card__img" style="--img: url('${p.images[0]}')"></div>
        <div class="product-card__body">
          <p class="product-card__cat">${escapeHtml(p.category)}</p>
          <h3 class="product-card__name">${escapeHtml(p.name)}</h3>
          <p class="product-card__price">${formatRupee(p.price)}</p>
          <button type="button" class="btn btn--secondary btn--sm" data-action="view-product" data-id="${p.id}">View</button>
        </div>
      </article>
    `
      )
      .join("");
  }

  function renderProductGrid() {
    const el = document.getElementById("product-grid");
    if (!el) return;
    const list =
      shopFilter === "all"
        ? PRODUCTS
        : PRODUCTS.filter((p) => p.category === shopFilter);
    el.innerHTML = list
      .map(
        (p) => `
      <article class="product-card">
        <div class="product-card__img" style="--img: url('${p.images[0]}')"></div>
        <div class="product-card__body">
          <p class="product-card__cat">${escapeHtml(p.category)}</p>
          <h3 class="product-card__name">${escapeHtml(p.name)}</h3>
          <p class="product-card__price">${formatRupee(p.price)}</p>
          <button type="button" class="btn btn--primary btn--sm" data-action="view-product" data-id="${p.id}">View product</button>
        </div>
      </article>
    `
      )
      .join("");
  }

  function escapeHtml(s) {
    const d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  // --- Product detail ---

  let detailSelectedSize = "";

  function renderProductDetail(productId) {
    const root = document.getElementById("product-detail-root");
    const p = PRODUCTS.find((x) => x.id === productId);
    if (!root || !p) {
      navigateTo("shop");
      return;
    }
    detailSelectedSize = p.sizes[0] || "";
    const thumbs = p.images
      .map(
        (url, i) =>
          `<button type="button" class="gallery__thumb ${i === 0 ? "is-active" : ""}" style="--img: url('${url}')" data-gallery-index="${i}" aria-label="Thumbnail ${i + 1}"></button>`
      )
      .join("");
    const sizes = p.sizes
      .map(
        (sz) =>
          `<button type="button" class="size-btn ${sz === detailSelectedSize ? "is-selected" : ""}" data-size="${escapeHtml(sz)}">${escapeHtml(sz)}</button>`
      )
      .join("");

    root.innerHTML = `
      <div class="gallery">
        <div class="gallery__main" id="gallery-main" style="--img: url('${p.images[0]}')"></div>
        <div class="gallery__thumbs">${thumbs}</div>
      </div>
      <div class="detail-info">
        <p class="product-card__cat">${escapeHtml(p.category)}</p>
        <h1>${escapeHtml(p.name)}</h1>
        <p class="detail-meta">SKU · ${escapeHtml(p.id.toUpperCase())}</p>
        <p class="detail-price">${formatRupee(p.price)}</p>
        <p class="detail-desc">${escapeHtml(p.description)}</p>
        <span class="size-label">Select size</span>
        <div class="size-options" id="size-options">${sizes}</div>
        <div class="detail-actions">
          <button type="button" class="btn btn--secondary" id="btn-add-cart">Add to Cart</button>
          <button type="button" class="btn btn--primary" id="btn-buy-now">Buy Now</button>
        </div>
      </div>
    `;

    const mainEl = document.getElementById("gallery-main");
    root.querySelectorAll(".gallery__thumb").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = parseInt(btn.getAttribute("data-gallery-index"), 10);
        const url = p.images[i];
        if (mainEl && url) mainEl.style.setProperty("--img", `url('${url}')`);
        root.querySelectorAll(".gallery__thumb").forEach((t) => t.classList.remove("is-active"));
        btn.classList.add("is-active");
      });
    });

    root.querySelectorAll(".size-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        detailSelectedSize = btn.getAttribute("data-size") || "";
        root.querySelectorAll(".size-btn").forEach((b) => b.classList.remove("is-selected"));
        btn.classList.add("is-selected");
      });
    });

    document.getElementById("btn-add-cart")?.addEventListener("click", () => {
      addToCart(p.id, detailSelectedSize, 1);
      renderCartPage();
      navigateTo("cart");
    });

    document.getElementById("btn-buy-now")?.addEventListener("click", () => {
      addToCart(p.id, detailSelectedSize, 1);
      renderCartPage();
      navigateTo("cart");
    });
  }

  // --- Cart UI ---

  function updateHeaderCount() {
    const cart = getCart();
    const n = cart.reduce((s, l) => s + l.qty, 0);
    const badge = document.getElementById("header-cart-count");
    if (badge) badge.textContent = String(n);
  }

  function renderCartPage() {
    const cart = getCart();
    const listEl = document.getElementById("cart-items-list");
    const emptyEl = document.getElementById("cart-empty-msg");
    const payBtn = document.getElementById("pay-now-btn");
    const couponInput = document.getElementById("coupon-input");

    if (appliedCoupon && couponInput) {
      couponInput.value = appliedCoupon.code;
    }

    if (!listEl) return;

    if (cart.length === 0) {
      listEl.innerHTML = "";
      emptyEl?.classList.remove("hidden");
      if (payBtn) payBtn.disabled = true;
    } else {
      emptyEl?.classList.add("hidden");
      if (payBtn) payBtn.disabled = false;
      listEl.innerHTML = cart
        .map(
          (l) => `
        <li class="cart-item" data-line-id="${escapeHtml(l.lineId)}">
          <div class="cart-item__img" style="--img: url('${l.image}')"></div>
          <div>
            <p class="cart-item__title">${escapeHtml(l.name)}</p>
            <p class="cart-item__meta">Size ${escapeHtml(l.size)} · ${formatRupee(l.price)} each</p>
            <div class="qty-row">
              <button type="button" class="qty-btn" data-qty-delta="-1" aria-label="Decrease quantity">−</button>
              <span class="qty-val">${l.qty}</span>
              <button type="button" class="qty-btn" data-qty-delta="1" aria-label="Increase quantity">+</button>
            </div>
          </div>
          <div class="cart-item__controls">
            <p class="cart-item__price">${formatRupee(l.price * l.qty)}</p>
            <button type="button" class="remove-btn" data-remove>Remove</button>
          </div>
        </li>
      `
        )
        .join("");

      listEl.querySelectorAll(".cart-item").forEach((row) => {
        const lineId = row.getAttribute("data-line-id");
        row.querySelector("[data-remove]")?.addEventListener("click", () => removeLine(lineId));
        row.querySelector('[data-qty-delta="-1"]')?.addEventListener("click", () => {
          const line = getCart().find((x) => x.lineId === lineId);
          if (line && line.qty > 1) setLineQty(lineId, line.qty - 1);
        });
        row.querySelector('[data-qty-delta="1"]')?.addEventListener("click", () => {
          const line = getCart().find((x) => x.lineId === lineId);
          if (line) setLineQty(lineId, line.qty + 1);
        });
      });
    }

    const bill = computeBill(cart, appliedCoupon);
    const subEl = document.getElementById("bill-subtotal");
    const discEl = document.getElementById("bill-discount");
    const gstEl = document.getElementById("bill-gst");
    const totEl = document.getElementById("bill-total");
    if (subEl) subEl.textContent = formatRupee(bill.subtotal);
    if (discEl) discEl.textContent = "−" + formatRupee(bill.discount);
    if (gstEl) gstEl.textContent = formatRupee(bill.gst);
    if (totEl) totEl.textContent = formatRupee(bill.finalTotal);
  }

  // --- Payment modal (UI only) ---

  function openPaymentModal(amountText) {
    const modal = document.getElementById("payment-modal");
    const amt = document.getElementById("modal-paid-amount");
    if (amt) amt.textContent = "Paid " + amountText;
    modal?.removeAttribute("hidden");
    modal?.classList.add("is-visible");
    document.getElementById("modal-close")?.focus();
  }

  function closePaymentModal() {
    const modal = document.getElementById("payment-modal");
    modal?.classList.remove("is-visible");
    modal?.setAttribute("hidden", "");
  }

  /** Completes simulated checkout: clears cart and returns home */
  function completeSimulatedCheckout() {
    closePaymentModal();
    clearCart();
    const cMsg = document.getElementById("coupon-message");
    if (cMsg) {
      cMsg.textContent = "";
      cMsg.className = "coupon-hint";
    }
    const couponInput = document.getElementById("coupon-input");
    if (couponInput) couponInput.value = "";
    navigateTo("home");
  }

  // --- Event delegation ---

  document.addEventListener("click", (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;

    const nav = t.closest("[data-nav]");
    if (nav) {
      e.preventDefault();
      const view = nav.getAttribute("data-nav");
      const cat = nav.getAttribute("data-category");
      if (view === "shop") navigateTo("shop", { category: cat || undefined });
      else if (view === "home") navigateTo("home");
      else if (view === "cart") navigateTo("cart");
      else if (view === "tracking") navigateTo("tracking");
      const menu = document.querySelector(".nav-main");
      const toggle = document.getElementById("menu-toggle");
      menu?.classList.remove("is-open");
      if (toggle) toggle.setAttribute("aria-expanded", "false");
      return;
    }

    const viewBtn = t.closest("[data-action='view-product']");
    if (viewBtn) {
      const id = viewBtn.getAttribute("data-id");
      if (id) navigateTo("detail", { productId: id });
      return;
    }
  });

  document.querySelector("[data-scroll]")?.addEventListener("click", function (e) {
    e.preventDefault();
    const sel = this.getAttribute("data-scroll");
    if (sel) document.querySelector(sel)?.scrollIntoView({ behavior: "smooth" });
  });

  // Filter chips
  document.querySelectorAll(".filter-bar .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const cat = chip.getAttribute("data-cat") || "all";
      setShopFilter(cat);
      renderProductGrid();
    });
  });

  // Coupon apply
  document.getElementById("apply-coupon")?.addEventListener("click", () => {
    const input = document.getElementById("coupon-input");
    const msg = document.getElementById("coupon-message");
    const raw = input?.value || "";
    const result = tryApplyCoupon(raw);
    if (msg) {
      msg.textContent = result.message;
      msg.className = "coupon-hint " + (result.ok ? "coupon-hint--ok" : "coupon-hint--err");
    }
    renderCartPage();
  });

  // Pay now
  document.getElementById("pay-now-btn")?.addEventListener("click", () => {
    const cart = getCart();
    if (cart.length === 0) return;
    const bill = computeBill(cart, appliedCoupon);
    openPaymentModal(formatRupee(bill.finalTotal));
  });

  document.getElementById("modal-close")?.addEventListener("click", () => {
    completeSimulatedCheckout();
  });

  // Close modal on overlay click
  document.getElementById("payment-modal")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) {
      closePaymentModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePaymentModal();
  });

  // Mobile menu
  document.getElementById("menu-toggle")?.addEventListener("click", function () {
    const nav = document.querySelector(".nav-main");
    const open = nav?.classList.toggle("is-open");
    this.setAttribute("aria-expanded", open ? "true" : "false");
  });

  // Init
  appliedCoupon = loadCouponState();
  renderTrending();
  renderProductGrid();
  updateHeaderCount();
  renderCartPage();

  // Expose minimal API for future backend hooks
  window.fitEleven = {
    getCart,
    PRODUCTS,
    formatRupee,
    computeBill,
  };
})();
