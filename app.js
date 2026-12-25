let cart = {};
let selectedCat = "All";
let searchQuery = "";
let tableNo = new URLSearchParams(window.location.search).get("table") || "1";
let activeOrderId = localStorage.getItem("royal_active_order") || "";
let lastStatusSig = "";

// Firebase DB check (firebase-config.js se)
const liveDB = (typeof firebase !== "undefined" && firebase.apps.length) ? firebase.firestore() : null;

$("#welcomeTableBadge").text(`Table #${tableNo}`);
$("#headerTableBadge").text(`Table #${tableNo}`);
$("#tableInput").val(tableNo);

$("#enterMenuBtn").on("click", () => {
    const entered = $("#tableInput").val().trim();
    if (entered) tableNo = entered;
    $("#headerTableBadge").text(`Table #${tableNo}`);
    $("#welcomeoverlay").addClass("d-none");
});

function renderCategories() {
    const cats = ["All", "Tea & Coffee", "Snacks", "Fast Food"];
    $("#categoryButtonsContainer").html(cats.map(c => `
        <button class="cat-pill-btn ${selectedCat === c ? 'active' : ''}" onclick="setCategory('${c}')">${c}</button>
    `).join(""));
}

function setCategory(cat) {
    selectedCat = cat;
    renderCategories();
    renderMenuGrid();
}

$("#menuSearchInput").on("input", function () {
    searchQuery = this.value.toLowerCase();
    renderMenuGrid();
});

function renderMenuGrid() {
    const filtered = RoyalDB.menuItems.filter(item => {
        const matchCat = selectedCat === "All" || item.category === selectedCat;
        const matchSearch = item.name.toLowerCase().includes(searchQuery);
        return matchCat && matchSearch;
    });

    $("#menuCardsGrid").html(filtered.map(item => `
        <div class="col-6 col-md-4">
            <div class="menu-item-card">
                <img src="${item.img}" alt="${item.name}">
                <div class="menu-card-body">
                    <div>
                        <span class="badge bg-dark text-warning mb-1" style="font-size:0.7rem;">${item.category}</span>
                        <h4 class="mb-1">${item.name}</h4>
                        <div class="text-warning fw-semibold">₹${item.price}</div>
                    </div>
                    <div class="qty-control">
                        <button onclick="changeQty('${item.id}', -1)">-</button>
                        <span>${cart[item.id] ? cart[item.id].qty : 0}</span>
                        <button onclick="changeQty('${item.id}', 1)">+</button>
                    </div>
                </div>
            </div>
        </div>
    `).join(""));
}

function changeQty(id, delta) {
    const item = RoyalDB.menuItems.find(i => String(i.id) === String(id));
    if (!item) return;
    if (!cart[id]) cart[id] = { ...item, qty: 0 };
    cart[id].qty += delta;
    if (cart[id].qty <= 0) delete cart[id];
    renderMenuGrid();
    updateBottomCart();
}

function updateBottomCart() {
    const items = Object.values(cart);
    const count = items.reduce((s, i) => s + i.qty, 0);
    const total = items.reduce((s, i) => s + i.price * i.qty, 0);

    if (count > 0) {
        $("#fixedCartBar").removeClass("d-none");
        $("#cartCountBadge").text(`${count} Items`);
        $("#cartTotalAmount").text(total);
    } else {
        $("#fixedCartBar").addClass("d-none");
    }
}

document.querySelectorAll("[data-open-modal]").forEach(btn => {
    btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-open-modal");
        if (target === "customerBillModal") populateDigitalBillModal();
        $(`#${target}`).removeClass("d-none");
    });
});

document.querySelectorAll("[data-close-modal]").forEach(btn => {
    btn.addEventListener("click", () => {
        $(`#${btn.getAttribute("data-close-modal")}`).addClass("d-none");
    });
});

$("#addExtraItemBtn").on("click", () => {
    const name = $("#extraItemName").val().trim();
    const price = parseInt($("#extraItemPrice").val());
    if (!name || !price) return alert("Naam aur Price dono dalein!");
    const id = "EXTRA-" + Date.now();
    cart[id] = { id, name, price, qty: 1 };
    $("#extraItemName").val("");
    $("#extraItemPrice").val("");
    $("#customItemModal").addClass("d-none");
    updateBottomCart();
});

function populateDigitalBillModal(confirmedOrder = null) {
    const orders = RoyalDB.getOrders();
    const activeOrder = confirmedOrder || (Object.keys(cart).length > 0 ? {
        id: "PREVIEW",
        table: tableNo,
        items: Object.values(cart),
        total: $("#cartTotalAmount").text(),
        date: new Date().toLocaleDateString('en-IN'),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } : orders.find(o => o.id === activeOrderId));

    if (!activeOrder) return;

    $("#billOrderId").text(`#${activeOrder.id}`);
    $("#billTableNo").text(`#${activeOrder.table}`);
    $("#billDate").text(activeOrder.date || new Date().toLocaleDateString('en-IN'));
    $("#billTime").text(activeOrder.time);
    $("#billSubTotal").text(`₹${activeOrder.total}`);
    $("#billGrandTotal").text(`₹${activeOrder.total}`);

    $("#billItemsTableBody").html(activeOrder.items.map(i => `
        <tr>
            <td>${i.name}</td>
            <td style="text-align:center;">${i.qty}</td>
            <td style="text-align:right;">₹${i.price}</td>
            <td style="text-align:right;"><strong>₹${i.price * i.qty}</strong></td>
        </tr>
    `).join(""));
}

$("#placeOrderBtn").on("click", async () => {
    const items = Object.values(cart);
    if (!items.length) return;

    const order = {
        id: "ORD-" + Math.floor(1000 + Math.random() * 9000),
        table: tableNo,
        items: items,
        total: $("#cartTotalAmount").text(),
        date: new Date().toLocaleDateString('en-IN'),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: "Pending",
        timestamp: Date.now()
    };

    // 1. Local save
    const orders = RoyalDB.getOrders();
    orders.unshift(order);
    RoyalDB.saveOrders(orders);

    // 2. Firebase Live Send (Phone se Laptop par bhejne ke liye)
    if (liveDB) {
        try {
            await liveDB.collection("orders").doc(order.id).set(order);
        } catch (err) {
            console.error("Firebase Order Error:", err);
        }
    }

    activeOrderId = order.id;
    localStorage.setItem("royal_active_order", order.id);

    populateDigitalBillModal(order);
    $("#customerBillModal").removeClass("d-none");

    cart = {};
    renderMenuGrid();
    updateBottomCart();
    updateTrackerUI(order);
});

function updateTrackerUI(myOrder) {
    if (!myOrder) return;
    $("#liveorderTracker").removeClass("d-none");
    $("#activeBillAmount").text(`₹${myOrder.total}`);
    
    if (myOrder.status === "Ready") {
        $("#orderStatusBadge").text("✅ Ready");
        $("#orderStatusMessage").text(`Table #${myOrder.table}: Aapka order bilkul taiyar hai!`);
    } else if (myOrder.status === "Preparing") {
        $("#orderStatusBadge").text("👨‍🍳 Preparing");
        $("#orderStatusMessage").text(`Table #${myOrder.table}: Aapka order ban raha hai.`);
    } else {
        $("#orderStatusBadge").text("⌛ Pending");
        $("#orderStatusMessage").text(`Table #${myOrder.table}: Aapka order counter par pahunch gaya hai.`);
    }
    $("#orderPrepTimeBadge").addClass("d-none");

    if (myOrder.status !== lastStatusSig) {
        lastStatusSig = myOrder.status;
        RoyalDB.playBell();
    }
}

// Live status sunna (Jab laptop se manager status badlega toh phone par turant badlega)
if (liveDB && activeOrderId) {
    liveDB.collection("orders").doc(activeOrderId).onSnapshot(doc => {
        if (doc.exists) updateTrackerUI(doc.data());
    });
}

renderCategories();
renderMenuGrid();
