const StoreAPI = (() => {
    const cfg = window.STORE_CONFIG, seed = window.FRESH_SEED, clone = o => JSON.parse(JSON.stringify(o));
    const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } };
    const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
    const db = () => read("freshcart_db_v1", { products: clone(seed.products), coupons: clone(seed.coupons), slots: clone(seed.slots), orders: [] });
    const session = () => sessionStorage.getItem("freshcart_admin") || "";
    async function request(action, payload = {}) {
        if (cfg.mode !== "demo") {
           const currentPage = document.body.dataset.page;

const isLocalhost = [
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]"
].includes(window.location.hostname);

const useFastCatalog =
  action === "catalog" &&
  ["index", "shop", "product"].includes(currentPage) &&
  !isLocalhost &&
  window.location.protocol === "https:";

const res = useFastCatalog
  ? await fetch("/api/catalog", {
      method: "GET",
      headers: {
        Accept: "application/json"
      }
    })
  : await fetch(cfg.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        action,
        payload,
        token: session()
      })
    });
            const data = await res.json().catch(() => ({ error: "Unable to connect to the store." }));
            if (!res.ok || !data.ok) throw Error(data.error || "Request failed.");
            if (action === "catalog" && (data.data?.storage !== "google-sheets" || data.data?.backendVersion !== 3)) throw Error("Deploy FreshCart v3 Apps Script before ordering.");
            if (["order", "createPayment", "verifyPayment", "recoverOrder", "resumePayment"].includes(action) && data.data?.storage !== "google-sheets") throw Error("Order was not confirmed by Google Sheets."); return data.data;
        }
        const s = db();
        if (action === "catalog") return { products: s.products.filter(p => p.active), coupons: s.coupons.filter(c => c.active), slots: s.slots.filter(x => x.active), availability: availability(s), storage: "demo", razorpayEnabled: false, emailEnabled: false, deliveryDates: StoreCore.dates() };
        if (action === "order") {
            const existing = s.orders.find(o => o.requestId === payload.requestId); if (existing) return { id: existing.id, total: existing.total, date: existing.date, slot: existing.slot, status: existing.status, payment: existing.payment, storage: "demo", emailStatus: "Not sent (demo)" };
            StoreCore.validateCustomer(payload.customer);
            const coupon = payload.coupon ? s.coupons.find(c => c.code === payload.coupon && c.active) : null;
            if (payload.coupon && !coupon) throw Error("Invalid coupon.");
            const totals = StoreCore.calculate(s.products, payload.cart, coupon, cfg);
            if (!totals.items.length) throw Error("Cart is empty.");
            const slot = s.slots.find(x => x.id === payload.slot && x.active);
            if (!slot || !StoreCore.dates().includes(payload.date) || (availability(s)[payload.date + "|" + slot.id] || 0) >= slot.capacity) throw Error("Delivery slot is unavailable.");
            const order = { ...totals, id: "FC-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(), requestId: payload.requestId, customer: payload.customer, date: payload.date, slot: slot.id, slotLabel: slot.label, coupon: payload.coupon || "", status: "Confirmed", created: new Date().toISOString(), payment: "Cash on delivery" };
            totals.items.forEach(i => s.products.find(p => p.id === i.id).stock -= i.qty); s.orders.unshift(order); save("freshcart_db_v1", s); return { id: order.id, total: order.total, date: order.date, slot: order.slot, status: order.status, payment: order.payment, storage: "demo", emailStatus: "Not sent (demo)" };
        }
        if (action === "recoverOrder") { const o = s.orders.find(x => x.requestId === payload.requestId && x.customer.phone === payload.phone); if (!o) throw Error("No demo order with this reference was found."); return { id: o.id, total: o.total, date: o.date, slot: o.slot, status: o.status, payment: o.payment, storage: "demo", emailStatus: "Not sent (demo)" }; }
        if (action === "track") { const o = s.orders.find(x => x.id === payload.id && x.customer.phone === payload.phone); if (!o) throw Error("Order not found. Check the order ID and phone number."); return o; }
        if (action === "login") { if (payload.password !== "freshcart123") throw Error("Incorrect demo password."); return { token: "demo-session" }; }
        if (session() !== "demo-session") throw Error("Please sign in.");
        if (action === "adminData") return s;
        if (action === "saveProduct") { const p = payload.product; if (!p.name || !p.unit || !p.category || !Number.isFinite(p.price) || p.price <= 0 || p.mrp < p.price || !Number.isInteger(p.stock) || p.stock < 0) throw Error("Invalid product data."); p.id = p.id || "p" + Date.now(); const i = s.products.findIndex(x => x.id === p.id); if (i < 0) s.products.push(p); else s.products[i] = p; }
        else if (action === "saveCoupon") { const c = payload.coupon; if (!/^[A-Z0-9_-]{3,24}$/.test(c.code) || c.percent <= 0 || c.percent > 100 || c.min < 0 || c.max < 0) throw Error("Invalid coupon."); const i = s.coupons.findIndex(x => x.code === c.code); if (i < 0) s.coupons.push(c); else s.coupons[i] = c; }
        else if (action === "saveSlot") { const x = s.slots.find(a => a.id === payload.slot.id); if (!x || !Number.isInteger(payload.slot.capacity) || payload.slot.capacity < 0) throw Error("Invalid delivery slot."); Object.assign(x, payload.slot); }
        else if (action === "status") { const o = s.orders.find(x => x.id === payload.id); if (!o || !["Confirmed", "Packed", "Out for delivery", "Delivered", "Cancelled"].includes(payload.status)) throw Error("Invalid order status."); if (o.status === "Cancelled" && payload.status !== "Cancelled") throw Error("Cancelled orders cannot be reopened."); if (o.status === "Delivered" && payload.status !== "Delivered") throw Error("Delivered orders cannot be changed."); if (payload.status === "Cancelled" && o.status !== "Cancelled") o.items.forEach(i => { let p = s.products.find(p => p.id === i.id); if (p) p.stock += i.qty; }); o.status = payload.status; }
        else throw Error("Unknown action.");
        save("freshcart_db_v1", s); return { saved: true };
    }
    function availability(s) { const a = {}; s.orders.filter(o => o.status !== "Cancelled").forEach(o => { const k = o.date + "|" + o.slot; a[k] = (a[k] || 0) + 1 }); return a; }
    return { request, session, setSession: t => sessionStorage.setItem("freshcart_admin", t), logout: () => sessionStorage.removeItem("freshcart_admin") };
})();
